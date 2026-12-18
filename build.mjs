import assert from 'node:assert/strict'
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = dirname(fileURLToPath(import.meta.url))
const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
assert.equal(manifest.name, 'dsh-dev-dashboard')
assert.equal(manifest.version, '1.4.1')
assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')
assert.equal(manifest.exports['.'], './dist/index.js')
assert.equal(manifest.exports['./client'], './dist/client.js')

const patch = JSON.parse(await readFile(join(root, 'cordis.patch.yml'), 'utf8'))
assert.ok(Array.isArray(patch) && patch.length > 0)
const ids = new Set()
for (const operation of patch) {
  assert.deepEqual(Object.keys(operation), ['insert'])
  assert.ok(Array.isArray(operation.insert) && operation.insert.length > 0)
  for (const row of operation.insert) {
    assert.ok(row.id.startsWith(`${manifest.name}:`))
    assert.ok(!ids.has(row.id))
    ids.add(row.id)
    assert.equal(row.name, manifest.name)
    assert.notEqual(row.group, true)
  }
}

await mkdir(join(root, 'dist'), { recursive: true })
const FILES = (await readdir(join(root, 'src'))).filter(file => file.endsWith('.js')).sort()
for (const file of FILES) {
  const relativeDist = `dist/${file}`
  assert.ok(manifest.files.includes(relativeDist), `package.json files missing ${relativeDist}`)
  if (file === 'client.js') continue // assembled below, not a plain copy
  await copyFile(join(root, `src/${file}`), join(root, relativeDist))
  assert.equal(await readFile(join(root, relativeDist), 'utf8'), await readFile(join(root, `src/${file}`), 'utf8'))
}

// The browser bundle is a single-file __ModuleLoader__ script without ESM
// imports, so it is assembled here: src/client.js keeps the factory shell plus
// ordered /* include: ./client/<name>.js */ markers that pull in the fragment
// files under src/client/, and /* __RICH_TEXT_MODULE__ */ inlines the shared
// rich-text module (stripped of `export `). Keep both marker kinds unique and
// the fragments free of import/export and side effects.
const RICH_TEXT_MARKER = '/* __RICH_TEXT_MODULE__ */'
const INTEGRATION_RELATION_MARKER = '/* __INTEGRATION_RELATION_MODULE__ */'
const INCLUDE_RE = /\/\* include: (\.\/client\/[\w-]+\.js) \*\//g
const clientSource = await readFile(join(root, 'src/client.js'), 'utf8')
const richTextSource = await readFile(join(root, 'src/rich-text.js'), 'utf8')
const integrationRelationSource = await readFile(join(root, 'src/integration-relation.js'), 'utf8')
assert.equal(clientSource.split(RICH_TEXT_MARKER).length - 1, 1)
assert.equal(clientSource.split(INTEGRATION_RELATION_MARKER).length - 1, 1)
let clientBundle = clientSource
for (const [, rel] of clientSource.matchAll(INCLUDE_RE)) {
  const fragment = await readFile(join(root, 'src', rel), 'utf8')
  clientBundle = clientBundle.replace(`/* include: ${rel} */`, () => fragment.trimEnd())
}
assert.ok(!INCLUDE_RE.test(clientBundle))
clientBundle = clientBundle.replace(
  RICH_TEXT_MARKER,
  () => richTextSource.replace(/^export /gm, '').trimEnd(),
)
clientBundle = clientBundle.replace(
  INTEGRATION_RELATION_MARKER,
  () => integrationRelationSource.replace(/^export /gm, '').trimEnd(),
)
assert.ok(!clientBundle.includes(RICH_TEXT_MARKER))
assert.ok(!clientBundle.includes(INTEGRATION_RELATION_MARKER))
assert.ok(clientBundle.includes('function normalizeRichDescription'))
assert.ok(clientBundle.includes('function resolveIntegrationRelation'))
await writeFile(join(root, 'dist/client.js'), `${clientBundle}\n`)
console.log(`Built ${manifest.name}@${manifest.version}`)
