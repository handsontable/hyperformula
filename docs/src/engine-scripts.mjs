/**
 * Where the live examples load the engine from.
 *
 * A build of the production branch loads the published engine from jsDelivr, pinned to the version the docs are built
 * from, once that version is on npm. An unpinned URL serves whatever jsDelivr last cached as `latest`, for up to 12 hours on the CDN and 7 days in a
 * browser, so after a release the pages would run on the previous engine. The version comes from
 * `hyperformula/package.json`, which `npm run release -- code-freeze` bumps, so the pin moves with every release.
 *
 * Every other build (a preview, staging, a local build, the dev server) serves the engine it was built with, from
 * `hyperformula/dist`. During a code freeze the release branch carries a version that is not on npm yet, so jsDelivr
 * has nothing to serve for it, and these builds are where the new examples are tested against the new engine.
 *
 * A production build whose version is not on npm serves its own engine too. `npm run release -- publish` pushes
 * `master` before it publishes to npm, so the build that push starts would otherwise point every example at a version
 * jsDelivr cannot serve, for as long as the publish takes, or for good if it never happens.
 */
import { copyFileSync, createReadStream, existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRODUCTION_BRANCH } from './preview-license-key.mjs';

const ENGINE_DIST = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../hyperformula/dist');

/**
 * The files the live examples load, relative to `hyperformula/dist` and to the package root on jsDelivr's `dist/`.
 */
const ENGINE_FILES = ['hyperformula.full.min.js', 'languages/enUS.js', 'languages/frFR.js'];

/**
 * The directory, under the docs base, that a non-production build serves the engine from.
 */
const ENGINE_DIR = 'engine/';

/**
 * Whether `hyperformula@<version>` is on npm. Anything but a clear yes, a network error included, is a no: serving the
 * engine from the build always works, and pointing at a version jsDelivr lacks never does.
 *
 * @param {string} version The engine version.
 * @returns {Promise<boolean>}
 */
async function isPublished(version) {
  try {
    const response = await fetch(`https://registry.npmjs.org/hyperformula/${encodeURIComponent(version)}`, {
      signal: AbortSignal.timeout(10_000),
    });

    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Whether this build loads the published engine from jsDelivr: a build of the production branch, of a version on npm.
 *
 * @param {NodeJS.ProcessEnv} env The environment. Workers Builds sets `WORKERS_CI_BRANCH`.
 * @param {string} version The engine version the docs are built from.
 * @returns {Promise<boolean>}
 */
export async function resolveUsesCdn(env, version) {
  if (env.WORKERS_CI_BRANCH !== PRODUCTION_BRANCH) {
    return false;
  }

  const published = await isPublished(version);

  if (!published) {
    console.warn(`hyperformula@${version} is not on npm, so the live examples serve the engine from hyperformula/dist instead of jsDelivr.`);
  }

  return published;
}

/**
 * The `<script>` tags that load the engine and its languages, in the order the examples need them.
 *
 * @param {boolean} usesCdn What {@link resolveUsesCdn} returned.
 * @param {string} base The docs base path, with a leading and a trailing slash.
 * @param {string} version The engine version the docs are built from.
 * @returns {{ tag: 'script', attrs: { src: string } }[]}
 */
export function engineScripts(usesCdn, base, version) {
  const root = usesCdn
    ? `https://cdn.jsdelivr.net/npm/hyperformula@${version}/dist/`
    : `${base}${ENGINE_DIR}`;

  return ENGINE_FILES.map((file) => ({ tag: 'script', attrs: { src: `${root}${file}` } }));
}

/**
 * Astro integration that serves the engine from `hyperformula/dist` in every build that does not load it from
 * jsDelivr: the dev server serves the files, and a build copies them into its output.
 *
 * @param {boolean} usesCdn What {@link resolveUsesCdn} returned.
 * @param {string} base The docs base path, with a leading and a trailing slash.
 * @returns {import('astro').AstroIntegration}
 */
export function engineAssets(usesCdn, base) {
  const missing = () => ENGINE_FILES.filter((file) => !existsSync(join(ENGINE_DIST, file)));

  return {
    name: 'engine-assets',
    hooks: {
      'astro:server:setup': ({ server, logger }) => {
        if (usesCdn) {
          return;
        }

        if (missing().length) {
          logger.warn(`The live examples need ${missing().join(', ')} in ${ENGINE_DIST}. Run \`npm run bundle-all\` from the repository root.`);
        }

        const prefix = `${base}${ENGINE_DIR}`;

        server.middlewares.use((req, res, next) => {
          const path = (req.url ?? '').split('?')[0];
          const file = path.startsWith(prefix) ? path.slice(prefix.length) : null;

          if (file === null || !ENGINE_FILES.includes(file) || !existsSync(join(ENGINE_DIST, file))) {
            next();

            return;
          }

          res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
          createReadStream(join(ENGINE_DIST, file)).pipe(res);
        });
      },
      'astro:build:done': ({ dir, logger }) => {
        if (usesCdn) {
          return;
        }

        if (missing().length) {
          throw new Error(`The live examples need ${missing().join(', ')} in ${ENGINE_DIST}. Run \`npm run bundle-all\` from the repository root before the docs build.`);
        }

        const target = join(fileURLToPath(dir), ENGINE_DIR);

        ENGINE_FILES.forEach((file) => {
          mkdirSync(dirname(join(target, file)), { recursive: true });
          copyFileSync(join(ENGINE_DIST, file), join(target, file));
        });
        logger.info(`Copied the engine from ${ENGINE_DIST} into ${target}.`);
      },
    },
  };
}
