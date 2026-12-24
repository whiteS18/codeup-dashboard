import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const scriptsDir = dirname(fileURLToPath(import.meta.url))
const root = resolve(scriptsDir, '..')
const distDir = join(root, 'dist')

await rm(distDir, { recursive: true, force: true })
await mkdir(join(distDir, 'mcp'), { recursive: true })
await mkdir(join(distDir, 'ui'), { recursive: true })

// 1) Panel bundle (MCP Apps client + ext-apps SDK) -> single inline script.
const panelResult = await build({
  entryPoints: [join(root, 'src/panel/main.js')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2022'],
  minify: true,
  legalComments: 'none',
  write: false,
  define: {
    'process.env.NODE_ENV': '"production"',
  },
})

const panelJs = panelResult.outputFiles[0].text
const panelCss = await readFile(join(root, 'src/panel/styles.css'), 'utf8')
const template = await readFile(join(root, 'src/panel/index.html'), 'utf8')
const panelHtml = template
  .replace('/*__PANEL_CSS__*/', () => panelCss)
  .replace('/*__PANEL_JS__*/', () => panelJs)
await writeFile(join(distDir, 'ui/panel.html'), panelHtml, 'utf8')

// 2) MCP stdio server bundle.
await build({
  entryPoints: [join(root, 'src/mcp-server.js')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: ['node20'],
  minify: false,
  legalComments: 'none',
  outfile: join(distDir, 'mcp/server.mjs'),
})

const manifest = JSON.parse(await readFile(join(root, '.zcode-plugin/plugin.json'), 'utf8'))
console.log(`Built ${manifest.name}@${manifest.version}`)
console.log(`  dist/mcp/server.mjs`)
console.log(`  dist/ui/panel.html (${panelHtml.length} bytes)`)
