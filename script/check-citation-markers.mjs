#!/usr/bin/env node
/**
 * Fails when a citation marker from a draft document appears in the engine's
 * build output or in the documentation.
 *
 * The markers are `[V<n>]`, `[<prefix>_<id>]` with the prefix `vrf`, `dec`,
 * `con`, `que`, `wrg` or `crf` and an id of lower-case letters, digits and
 * underscores (`[vrf_1]`, `[vrf_k1]`, `[vrf_1a]`), and the footer heading
 * `§AuditSources`. Other prefixes, such as `[abc_1]`, are not markers. A source
 * comment survives into `commonjs/`, `es/`, the development bundle in `dist/`
 * and the `sourcesContent` of the source maps in `dist/`, so every file of the
 * output is scanned, not only the minified bundles.
 *
 * The published files outside those folders are scanned as well: `CHANGELOG.md`
 * and `hyperformula/README.md` ship in the npm package, `docs/index.md` is the
 * portal's home page, and the guides embed the code in `docs/examples/`.
 *
 * Run it after `npm run docs:build`, which builds both the engine and the docs.
 * A path that is missing, or a folder that holds no files, fails the check
 * instead of being skipped, so a moved output cannot turn it into a scan of
 * nothing. Any other read error also exits 2, never 1, so a scan that could not
 * run is not reported as a marker.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

/** The engine's build output and the documentation, folders and files, relative to the repository root. */
const SCANNED = [
  'hyperformula/commonjs',
  'hyperformula/dist',
  'hyperformula/es',
  'hyperformula/languages',
  'hyperformula/typings',
  'hyperformula/README.md',
  'CHANGELOG.md',
  'docs/api',
  'docs/guide',
  'docs/examples',
  'docs/index.md',
]

const MARKER = /\[(?:V\d+|(?:vrf|dec|con|que|wrg|crf)_[a-z0-9][a-z0-9_]*)\]|§\s*AuditSources/g

/** Checked before every scan, so a broken pattern fails instead of finding nothing. */
const MUST_MATCH = [
  '[V3]', '[vrf_1]', '[dec_2]', '[con_3]', '[que_4]', '[wrg_5]', '[crf_6]',
  '[vrf_k1]', '[vrf_1a]', '[que_s1]', '[vrf_k05b]', '§AuditSources', '§ AuditSources',
]
const MUST_NOT_MATCH = [
  '[V]', '[v1]', '[vrf_]', '[vrf_K1]', '[VRF_1]', '[abc_1]', '[snake_case]', '[utf_8]', 'AuditSources', 'cells[V1',
]

/**
 * Prints an error and exits with code 2, which means the scan could not run.
 *
 * @param {string} message What went wrong.
 */
function abort(message) {
  console.error(`ERROR: ${message}`)
  process.exit(2)
}

/**
 * Lists every file under a directory.
 *
 * @param {string} dir Absolute path of the directory.
 * @returns {string[]} Absolute paths of the files.
 */
function listFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      return listFiles(full)
    }
    return entry.isFile() ? [full] : []
  })
}

for (const sample of MUST_MATCH) {
  if (!sample.match(MARKER)) {
    abort(`the marker pattern does not match ${sample}`)
  }
}
for (const sample of MUST_NOT_MATCH) {
  if (sample.match(MARKER)) {
    abort(`the marker pattern matches ${sample}, which is not a marker`)
  }
}

const hits = []
let fileCount = 0
for (const relative of SCANNED) {
  const target = path.join(REPO_ROOT, relative)
  let stats
  try {
    stats = statSync(target)
  } catch (error) {
    if (error.code === 'ENOENT') {
      abort(`${relative} does not exist. Build the engine and the docs first: npm run docs:build`)
    }
    abort(`cannot read ${relative}: ${error.message}`)
  }
  if (!stats.isDirectory() && !stats.isFile()) {
    abort(`${relative} is neither a folder nor a file`)
  }
  let files = []
  try {
    files = stats.isDirectory() ? listFiles(target) : [target]
  } catch (error) {
    abort(`cannot list ${relative}: ${error.message}`)
  }
  if (files.length === 0) {
    abort(`${relative} contains no files`)
  }
  console.log(`${relative}: ${files.length} ${files.length === 1 ? 'file' : 'files'}`)
  fileCount += files.length
  for (const file of files) {
    let text = ''
    try {
      text = readFileSync(file, 'utf8')
    } catch (error) {
      abort(`cannot read ${path.relative(REPO_ROOT, file)}: ${error.message}`)
    }
    for (const match of text.matchAll(MARKER)) {
      const line = text.slice(0, match.index).split('\n').length
      hits.push(`${path.relative(REPO_ROOT, file)}:${line}: ${match[0]}`)
    }
  }
}

if (hits.length > 0) {
  console.error(hits.join('\n'))
  console.error(`\nERROR: ${hits.length} citation markers found. Remove them from the source comments or strings they come from.`)
  process.exit(1)
}
console.log(`No citation markers in ${fileCount} files.`)
