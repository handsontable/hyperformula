import { createRequire } from 'node:module';
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import sitemap from '@astrojs/sitemap';
import { pluginCollapsibleSections } from '@expressive-code/plugin-collapsible-sections';
import { pluginLineNumbers } from '@expressive-code/plugin-line-numbers';
import starlightThemeRapide from 'starlight-theme-rapide';
import { satteri } from '@astrojs/markdown-satteri';
import { DOCS_DATA } from './src/docs-data.mjs';
import { docsMarkdownPlugin, legacyAnchorsPlugin, tableWrapperPlugin } from './src/markdown-plugins.mjs';
import { mdCompanions } from './src/md-companions/index.mjs';
import { previewLicenseKey } from './src/preview-license-key.mjs';
import { apiPageGroup } from './src/api-sidebar.mjs';

// CommonJS, because the Worker and `script/prepare-cf-assets.js` read it too.
const buildConfig = createRequire(import.meta.url)('./build.config.js');

/** A base path with exactly one leading and one trailing slash. */
const normalizeBase = (base) => `/${base.replace(/^\/+|\/+$/g, '')}/`.replace(/^\/\/$/, '/');

const base = normalizeBase(process.env.DOCS_BASE || buildConfig.base);
const hostname = process.env.DOCS_HOSTNAME || buildConfig.hostname;

/**
 * The CDN package the live examples load, at the version of the engine the docs are built from. That version comes
 * from `hyperformula/package.json`, which `npm run release -- code-freeze` bumps, so the pin moves with every release.
 */
const ENGINE_CDN = `https://cdn.jsdelivr.net/npm/hyperformula@${DOCS_DATA.version}`;

/**
 * The image that link previews show for every docs page. Starlight emits `og:title`, `og:description`, and
 * `twitter:card=summary_large_image` by itself, but no image. This is the handsontable.com default card, which carries
 * the HyperFormula mark. The URL is absolute because crawlers don't resolve a relative `og:image`, and `width` and
 * `height` must match the file.
 */
const SOCIAL_IMAGE = {
  url: 'https://handsontable.com/og/default.png',
  width: 1200,
  height: 630,
  alt: 'Handsontable DataGrid and HyperFormula',
};

/** The Starlight `head` entries for {@link SOCIAL_IMAGE}. */
const socialImageHead = () => [
  { tag: 'meta', attrs: { property: 'og:image', content: SOCIAL_IMAGE.url } },
  { tag: 'meta', attrs: { property: 'og:image:width', content: String(SOCIAL_IMAGE.width) } },
  { tag: 'meta', attrs: { property: 'og:image:height', content: String(SOCIAL_IMAGE.height) } },
  { tag: 'meta', attrs: { property: 'og:image:alt', content: SOCIAL_IMAGE.alt } },
  { tag: 'meta', attrs: { name: 'twitter:image', content: SOCIAL_IMAGE.url } },
  { tag: 'meta', attrs: { name: 'twitter:image:alt', content: SOCIAL_IMAGE.alt } },
];

export default defineConfig({
  site: hostname,
  base,
  outDir: `./${process.env.DOCS_DEST || buildConfig.dest}`,
  build: {
    // `guide/basic-usage.html`, as the site has always been served: the Worker resolves extensionless and directory
    // URLs to these files, and every inbound link keeps working.
    format: 'file',
    // `cf/_headers` caches everything under `assets/` as immutable.
    assets: 'assets',
  },
  vite: {
    // Components and `src/route-data.mjs` get the engine's values from here: their code is bundled and moved by the
    // build, so `src/docs-data.mjs`, which finds the engine relative to itself, cannot be imported from them.
    define: {
      'import.meta.env.PUBLIC_HF_VERSION': JSON.stringify(DOCS_DATA.version),
      'import.meta.env.HF_DOCS_DATA': JSON.stringify(DOCS_DATA),
    },
    // The docs assistant (`src/components/DocsAssistant/`) is React, mounted in the browser by
    // `src/scripts/docs-assistant-bootstrap.ts`: its `.tsx` files use the automatic JSX runtime.
    esbuild: {
      jsx: 'automatic',
      jsxImportSource: 'react',
    },
  },
  markdown: {
    processor: satteri({ mdastPlugins: [docsMarkdownPlugin(base)], hastPlugins: [tableWrapperPlugin, legacyAnchorsPlugin] }),
  },
  integrations: [
    starlight({
      title: `HyperFormula (v${DOCS_DATA.version})`,
      description: 'HyperFormula is a high-performance calculation engine for spreadsheets and web applications.',
      // The header, sidebar, footer, code blocks and styles follow the Handsontable docs, so both portals look the same
      // (see `src/styles/custom.css`).
      logo: {
        light: './src/assets/logo.svg',
        dark: './src/assets/logo-dark.svg',
        alt: 'HyperFormula',
        replacesTitle: true,
      },
      favicon: '/favicon/favicon-32x32.png',
      social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/handsontable/hyperformula' }],
      // The pages live in `guide/` and `api/` and the home page at the root (see `src/content.config.mjs`), not in
      // `src/content/docs/`, so Starlight's asides and heading links have to be enabled for them.
      markdown: { processedDirs: ['.'] },
      routeMiddleware: './src/route-data.mjs',
      customCss: ['./src/styles/custom.css'],
      expressiveCode: {
        plugins: [pluginLineNumbers(), pluginCollapsibleSections()],
        themes: ['github-dark', 'github-light'],
        defaultProps: {
          showLineNumbers: true,
        },
      },
      components: {
        Footer: './src/components/Footer.astro',
        Header: './src/components/Header.astro',
        MarkdownContent: './src/components/MarkdownContent.astro',
        PageSidebar: './src/components/PageSidebar.astro',
        PageTitle: './src/components/PageTitle.astro',
        Sidebar: './src/components/Sidebar.astro',
        SiteTitle: './src/components/SiteTitle.astro',
      },
      plugins: [starlightThemeRapide()],
      head: [
        // The live examples use the published engine and these globals. The engine is pinned to the version the
        // pages document: an unpinned URL serves whatever jsDelivr last cached as `latest`, for up to 12 hours on the
        // CDN and 7 days in a browser, so after a release the pages would run on the previous engine.
        { tag: 'script', attrs: { src: `${ENGINE_CDN}/dist/hyperformula.full.min.js` } },
        { tag: 'script', attrs: { src: `${ENGINE_CDN}/dist/languages/enUS.js` } },
        { tag: 'script', attrs: { src: `${ENGINE_CDN}/dist/languages/frFR.js` } },
        { tag: 'script', attrs: { src: 'https://cdn.jsdelivr.net/npm/moment/moment.min.js' } },
        // Builds the "Source code" tabs of the live examples and toggles them (a copy of the Handsontable docs' script).
        { tag: 'script', attrs: { src: `${base}example-tabs.js`, defer: true } },
        // Google Tag Manager
        {
          tag: 'script',
          content: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','GTM-N59TZXR');`,
        },
        // Google Search Console
        { tag: 'meta', attrs: { name: 'google-site-verification', content: 'MZpSOa8SNvFLRRGwUQpYVZ78kIHQoPVdVbafHhJ_d4Q' } },
        // Social preview image for link previews (LinkedIn, Slack, X). See README.md, "Social preview image".
        ...socialImageHead(),
        // Sentry
        {
          tag: 'script',
          content: `window.sentryOnLoad = function () {
  Sentry.init({
    integrations: [
      new Sentry.BrowserTracing(),
      new Sentry.Replay({ maskAllText: false, blockAllMedia: false }),
    ],
  });
};`,
        },
        { tag: 'script', attrs: { id: 'Sentry.io', src: 'https://js.sentry-cdn.com/50617701901516ce348cb7b252564a60.min.js', crossorigin: 'anonymous' } },
        { tag: 'link', attrs: { rel: 'apple-touch-icon', sizes: '180x180', href: `${base}favicon/apple-touch-icon.png` } },
        { tag: 'link', attrs: { rel: 'icon', sizes: '16x16', type: 'image/png', href: `${base}favicon/favicon-16x16.png` } },
        { tag: 'link', attrs: { rel: 'manifest', href: `${base}favicon/site.webmanifest` } },
        { tag: 'link', attrs: { rel: 'mask-icon', color: '#ffffff', href: `${base}favicon/safari-pinned-tab.svg` } },
      ],
      // Collapsed like the Handsontable docs' sidebar; the group with the current page opens on its own.
      sidebar: [
        {
          label: 'Introduction',
          collapsed: true,
          items: [
            { label: 'Welcome', slug: 'index' },
            { label: 'Demo', slug: 'guide/demo' },
          ],
        },
        {
          label: 'Getting started',
          collapsed: true,
          items: [
            { label: 'Client-side installation', slug: 'guide/client-side-installation' },
            { label: 'Server-side installation', slug: 'guide/server-side-installation' },
            { label: 'Basic usage', slug: 'guide/basic-usage' },
            { label: 'Advanced usage', slug: 'guide/advanced-usage' },
            { label: 'Configuration options', slug: 'guide/configuration-options' },
            { label: 'License key', slug: 'guide/license-key' },
            { label: 'Set up your coding agent', slug: 'guide/setup-coding-agent' },
          ],
        },
        {
          label: 'Integrations',
          collapsed: true,
          items: [
            { label: 'Integration with React', slug: 'guide/integration-with-react' },
            { label: 'Integration with Vue', slug: 'guide/integration-with-vue' },
            { label: 'Integration with Angular', slug: 'guide/integration-with-angular' },
            { label: 'Integration with Svelte', slug: 'guide/integration-with-svelte' },
            { label: 'Integration with Vercel AI SDK', slug: 'guide/ai-sdk' },
            { label: 'Integration with LangChain', slug: 'guide/integration-with-langchain' },
            { label: 'HyperFormula MCP Server', slug: 'guide/mcp-server' },
          ],
        },
        {
          label: 'Data operations',
          collapsed: true,
          items: [
            { label: 'Basic operations', slug: 'guide/basic-operations' },
            { label: 'Batch operations', slug: 'guide/batch-operations' },
            { label: 'Clipboard operations', slug: 'guide/clipboard-operations' },
            { label: 'Undo-redo', slug: 'guide/undo-redo' },
            { label: 'Sorting data', slug: 'guide/sorting-data' },
          ],
        },
        {
          label: 'Formulas',
          collapsed: true,
          items: [
            { label: 'Specifications and limits', slug: 'guide/specifications-and-limits' },
            { label: 'Cell references', slug: 'guide/cell-references' },
            { label: 'Types of values', slug: 'guide/types-of-values' },
            { label: 'Types of errors', slug: 'guide/types-of-errors' },
            { label: 'Types of operators', slug: 'guide/types-of-operators' },
            { label: 'Order of precedence', slug: 'guide/order-of-precendece' },
            { label: 'Built-in functions', slug: 'guide/built-in-functions' },
            { label: 'Volatile functions', slug: 'guide/volatile-functions' },
            { label: 'Named expressions', slug: 'guide/named-expressions' },
            { label: 'Array formulas', slug: 'guide/arrays' },
          ],
        },
        {
          label: 'Internationalization',
          collapsed: true,
          items: [
            { label: 'Internationalization features', slug: 'guide/i18n-features' },
            { label: 'Localizing functions', slug: 'guide/localizing-functions' },
            { label: 'Date and time handling', slug: 'guide/date-and-time-handling' },
            { label: 'Currency handling', slug: 'guide/currency-handling' },
          ],
        },
        {
          label: 'Compatibility',
          collapsed: true,
          items: [
            { label: 'Compatibility with Microsoft Excel', slug: 'guide/compatibility-with-microsoft-excel' },
            { label: 'Compatibility with Google Sheets', slug: 'guide/compatibility-with-google-sheets' },
            { label: 'Runtime differences with Microsoft Excel and Google Sheets', slug: 'guide/list-of-differences' },
          ],
        },
        {
          label: 'Advanced topics',
          collapsed: true,
          items: [
            { label: 'Key concepts', slug: 'guide/key-concepts' },
            { label: 'Dependency graph', slug: 'guide/dependency-graph' },
            { label: 'Building & testing', slug: 'guide/building' },
            { label: 'Custom functions', slug: 'guide/custom-functions' },
            { label: 'Performance', slug: 'guide/performance' },
            { label: 'Known limitations', slug: 'guide/known-limitations' },
            { label: 'File import', slug: 'guide/file-import' },
          ],
        },
        {
          label: 'Upgrade and migration',
          collapsed: true,
          items: [
            { label: 'Release notes', slug: 'guide/release-notes' },
            { label: 'Migrating from 0.6 to 1.0', slug: 'guide/migration-from-0.6-to-1.0' },
            { label: 'Migrating from 1.x to 2.0', slug: 'guide/migration-from-1.x-to-2.0' },
            { label: 'Migrating from 2.x to 3.0', slug: 'guide/migration-from-2.x-to-3.0' },
            { label: 'Migrating from 3.x to 4.0', slug: 'guide/migration-from-3.x-to-4.0' },
          ],
        },
        {
          label: 'About',
          collapsed: true,
          items: [
            { label: 'Quality & Security', slug: 'guide/quality' },
            { label: 'Supported browsers', slug: 'guide/supported-browsers' },
            { label: 'Dependencies', slug: 'guide/dependencies' },
            { label: 'Licensing', slug: 'guide/licensing' },
          ],
        },
        {
          label: 'Miscellaneous',
          collapsed: true,
          items: [
            { label: 'Contributing', slug: 'guide/contributing' },
            { label: 'Code of conduct', slug: 'guide/code-of-conduct' },
            { label: 'Branding', slug: 'guide/branding' },
            { label: 'Contact', slug: 'guide/contact' },
          ],
        },
        {
          label: 'API Reference',
          collapsed: true,
          items: [
            { label: 'API Reference Overview', slug: 'api' },
            apiPageGroup('HyperFormula', 'api/classes/hyperformula'),
            apiPageGroup('ConfigParams', 'api/interfaces/configparams'),
            apiPageGroup('Listeners', 'api/interfaces/listeners'),
          ],
        },
      ],
    }),
    // Registered here rather than left to Starlight, which then skips its own. Every page is an `.html` file, but
    // Astro reports a page whose name has a dot without the extension (`guide/migration-from-2.x-to-3.0`), and the
    // Worker answers that address with a 404, so the sitemap gets the file name back.
    sitemap({
      serialize(item) {
        const { pathname } = new URL(item.url);

        return pathname.endsWith('/') || pathname.endsWith('.html') ? item : { ...item, url: `${item.url}.html` };
      },
    }),
    mdCompanions({ base, hostname }),
    // Last, so it reads everything the build wrote.
    previewLicenseKey(process.env),
  ],
});
