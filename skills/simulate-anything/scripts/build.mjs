#!/usr/bin/env node
// Turns a world into one HTML file with nothing to download.
//   node scripts/build.mjs                         every world, into ./examples/
//   node scripts/build.mjs path/to/world.js -o out.html [--set backlog=60 --set history=3,5,4]
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const home = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const text = (path) => readFileSync(resolve(home, path), 'utf8')
const html = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

export async function build(file, preset = {}) {
  const source = readFileSync(file, 'utf8')
  const world = (await import(pathToFileURL(resolve(file)))).default
  if (/^\s*import\s/m.test(source)) throw new Error(`${file}: a world must not import anything`)
  if ((source.match(/^export default /gm) ?? []).length !== 1) throw new Error(`${file}: use exactly one "export default"`)
  for (const key of Object.keys(preset)) if (!world.params.some((p) => p.id === key)) throw new Error(`unknown setting "${key}"`)
  const script = [
    '"use strict"',
    text('runtime/sim.js').replace(/^export /gm, ''),
    `const WORLD = (() => {\n${source.replace(/^export default /m, 'return ')}\n})()`,
    `const PRESET = ${JSON.stringify(preset)}`,
    text('runtime/app.js'),
  ].join('\n').replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<title>${html(world.title)}</title>
<meta name="description" content="${html(world.pitch)}">
<style>
${text('runtime/app.css')}</style>
</head>
<body>
<script>
${script}
</script>
</body>
</html>
`
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2)
  const preset = {}
  let out
  let file
  while (args.length) {
    const a = args.shift()
    if (a === '-o') out = args.shift()
    else if (a === '--set') { const [k, ...v] = (args.shift() ?? '').split('='); preset[k] = v.join('=') }
    else file = a
  }
  const jobs = file ? [[file, out ?? 'simulation.html']] : readdirSync(resolve(home, 'worlds')).filter((d) => !d.startsWith('.')).map((d) => [resolve(home, 'worlds', d, 'world.js'), resolve('examples', `${d}.html`)])
  for (const [from, to] of jobs) {
    const page = await build(from, preset)
    mkdirSync(dirname(resolve(to)), { recursive: true })
    writeFileSync(to, page)
    console.log(`${to}  ${Math.round(page.length / 1024)} KB`)
  }
}
