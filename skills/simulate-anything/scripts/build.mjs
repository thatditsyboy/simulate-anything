#!/usr/bin/env node
// Turns a world into one HTML file with nothing to download.
//   node scripts/build.mjs path/to/world.js -o out.html [--set backlog=60 --set history=3,5,4] [--open]
//   node scripts/build.mjs                         every bundled world and a gallery, into ./docs/
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { readSettings, report } from './report.mjs'

const home = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const text = (path) => readFileSync(resolve(home, path), 'utf8')
const html = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

export async function build(file, preset = {}) {
  const source = readFileSync(file, 'utf8')
  const world = (await import(pathToFileURL(resolve(file)))).default
  if (/^\s*import\s/m.test(source)) throw new Error(`${file}: a world must not import anything`)
  if ((source.match(/^export default /gm) ?? []).length !== 1) throw new Error(`${file}: use exactly one "export default"`)
  const chosen = readSettings(world, preset)
  const script = [
    '"use strict"',
    text('runtime/sim.js').replace(/^export /gm, ''),
    `const WORLD = (() => {\n${source.replace(/^export default /m, 'return ')}\n})()`,
    `const PRESET = ${JSON.stringify(chosen)}`,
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
<meta name="claude:search" content="${html(`${world.title} ${world.pitch} A playable what-if simulation with sliders and a chart of 1,000 runs.`)}">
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

/** The page where people bring their own history. The only page that may use the network. */
export const startPage = () => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src https://api.github.com; base-uri 'none'; form-action 'none'">
<title>When will it ship? Use your real data</title>
<meta name="description" content="Paste a GitHub repository or drop an issue export. Get a ship date from your own history.">
<style>
${text('runtime/app.css')}</style>
</head>
<body>
${text('runtime/start.html')}
<script>
"use strict"
${text('runtime/import.js').replace(/^export /gm, '')}
${text('runtime/start.js')}
</script>
</body>
</html>
`

export async function loadWorlds() {
  const dir = resolve(home, 'worlds')
  const ids = readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()
  return Promise.all(ids.map(async (id) => ({ file: resolve(dir, id, 'world.js'), world: (await import(pathToFileURL(resolve(dir, id, 'world.js')))).default })))
}

export function openInBrowser(path) {
  const [cmd, ...rest] = process.platform === 'darwin' ? ['open'] : process.platform === 'win32' ? ['cmd', '/c', 'start', ''] : ['xdg-open']
  spawn(cmd, [...rest, resolve(path)], { detached: true, stdio: 'ignore' }).on('error', () => console.error('Could not open a browser. Open the file yourself.')).unref()
}

export const gallery = (worlds) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Simulate Anything</title>
<meta name="description" content="Ask your AI a what-if question. Get a small world you can play with.">
<meta property="og:title" content="Simulate Anything">
<meta property="og:description" content="Ask your AI a what-if question. Get a small world you can play with.">
<meta property="og:image" content="https://thatditsyboy.github.io/simulate-anything/social.png">
<meta name="twitter:card" content="summary_large_image">
<style>
${text('runtime/app.css')}
.lead{font-size:19px;max-width:38em;margin:10px 0 28px}
.worlds{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,440px),1fr));gap:16px}
.worlds img{width:calc(100% + 32px);height:auto;margin:-16px -16px 6px;border-radius:15px 15px 0 0;display:block}
.worlds a{display:flex;flex-direction:column;gap:8px;color:inherit;text-decoration:none;min-height:190px}
.real{display:grid;gap:6px;color:inherit;text-decoration:none;background:var(--ink);color:var(--page);padding:24px;margin-bottom:28px}.real strong{font-size:28px;line-height:1.1;letter-spacing:-.02em}.go{font-weight:700;margin-top:8px}
.worlds a:hover{border-color:var(--ink)}
.worlds strong{font-size:23px;line-height:1.15;letter-spacing:-.01em}
.worlds span:last-child{margin-top:auto;font-weight:700;color:var(--main)}
pre{background:var(--sky);border-radius:12px;padding:14px 16px;overflow-x:auto;font-size:15px}
.more{margin-top:32px}
.more a{color:var(--main)}
</style>
</head>
<body>
<main>
<h1>Ask a what-if question.<br>Play with the answer.</h1>
<p class="lead">Each of these runs a plan 1,000 times and shows how it could go.</p>
<a class="panel real" href="start.html"><strong>When will your project ship?</strong><span>Paste a GitHub repository or drop in a Jira or Linear export. Get a date from your own history, in seconds.</span><span class="go">Use my data</span></a>
<h2>Or play with an example</h2>
<div class="worlds">
${worlds.map((w) => `<a class="panel" href="${html(w.id)}.html">${existsSync(resolve('docs', `${w.id}.png`)) ? `<img src="${html(w.id)}.png" alt="" width="640" height="290">` : ''}<span class="soft">${html(w.domain)}</span><strong>${html(w.title)}</strong><span>${html(w.pitch)}</span><span>Play</span></a>`).join('\n')}
</div>
<section class="more">
<h2>Make your own from your AI chat</h2>
<pre>npx skills add thatditsyboy/simulate-anything</pre>
<p>Then ask: “What if we launch two weeks later? Simulate it.” <a href="https://github.com/thatditsyboy/simulate-anything">Source and guide on GitHub</a></p>
</section>
</main>
</body>
</html>
`

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  const args = process.argv.slice(2)
  const preset = {}
  let out
  let file
  let open = false
  try {
    while (args.length) {
      const a = args.shift()
      if (a === '-o') out = args.shift()
      else if (a === '--open') open = true
      else if (a === '--set') { const [k, ...v] = (args.shift() ?? '').split('='); preset[k] = v.join('=') }
      else if (a.startsWith('-')) throw new Error(`unknown option ${a}`)
      else file = a
    }
    if (!file && (out || open || Object.keys(preset).length)) throw new Error('name the world.js file to build')
    if (file) {
      const to = out ?? 'simulation.html'
      const page = await build(file, preset)
      mkdirSync(dirname(resolve(to)), { recursive: true })
      writeFileSync(to, page)
      const world = (await import(pathToFileURL(resolve(file)))).default
      console.log(`${resolve(to)}\n\n${(await report(world, readSettings(world, preset))).text}`)
      if (open) openInBrowser(to)
    } else {
      mkdirSync('docs', { recursive: true })
      const worlds = await loadWorlds()
      for (const { file: from, world } of worlds) writeFileSync(resolve('docs', `${world.id}.html`), await build(from))
      writeFileSync(resolve('docs', 'start.html'), startPage())
      writeFileSync(resolve('docs', 'index.html'), gallery(worlds.map((w) => w.world).sort((x, y) => (y.id === 'ship-date') - (x.id === 'ship-date'))))
      console.log(`Built ${worlds.length} worlds into docs/`)
    }
  } catch (e) {
    console.error(`Not built: ${e.message}`)
    process.exitCode = 1
  }
}
