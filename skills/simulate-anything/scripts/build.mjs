#!/usr/bin/env node
// Turns a world into one HTML file with nothing to download.
//   node scripts/build.mjs path/to/world.js -o out.html [--set backlog=60 --set history=3,5,4] [--open]
//   node scripts/build.mjs                         every bundled world and a gallery, into ./docs/
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { defaults, findLever, parseSetting, simulateMany, summarise } from '../runtime/sim.js'

const home = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const text = (path) => readFileSync(resolve(home, path), 'utf8')
const html = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

export async function build(file, preset = {}) {
  const source = readFileSync(file, 'utf8')
  const world = (await import(pathToFileURL(resolve(file)))).default
  if (/^\s*import\s/m.test(source)) throw new Error(`${file}: a world must not import anything`)
  if ((source.match(/^export default /gm) ?? []).length !== 1) throw new Error(`${file}: use exactly one "export default"`)
  const chosen = {}
  for (const [key, raw] of Object.entries(preset)) {
    const p = world.params.find((x) => x.id === key)
    if (!p) throw new Error(`unknown setting "${key}". This world has: ${world.params.map((x) => x.id).join(', ')}`)
    chosen[key] = parseSetting(p, raw)
    if (chosen[key] === null) throw new Error(`"${raw}" does not work for ${key}. Use ${p.type === 'list' ? 'numbers like 5,3,6' : `a number from ${p.min} to ${p.max}`}`)
  }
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
<p class="lead">Each of these runs a plan 1,000 times and shows how it could go. Pick one, then change the numbers to yours.</p>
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

/** What an agent needs to report, for the settings that were chosen. */
async function report(file, preset) {
  const world = (await import(pathToFileURL(resolve(file)))).default
  const params = defaults(world)
  for (const [k, raw] of Object.entries(preset)) params[k] = parseSetting(world.params.find((p) => p.id === k), raw)
  const chance = (p, n = 1000) => summarise(world, p, simulateMany(world, p, n))
  const s = chance(params)
  const say = (x) => (x > (world.outcome.cap ?? Infinity) ? `more than ${world.outcome.cap}` : +x.toFixed(world.outcome.digits ?? 0))
  const pct = (x) => `${Math.round(100 * x)}%`
  console.log(`\n${world.verdict(s, params)} ${await findLever(world, params)}`.trimEnd())
  console.log(`Chance of the goal: ${pct(s.chance)}. ${world.outcome.label}: ${say(s.p10)} to ${say(s.p90)} in 8 of 10 runs, typically ${say(s.p50)}.`)
  const moves = world.params.filter((p) => p.type !== 'list' && p.id !== world.goal).map((p) => {
    const at = [0.8, 1.2].map((k) => chance({ ...params, [p.id]: Math.min(p.max, Math.max(p.min, params[p.id] * k === 0 ? p.step : p.min + Math.round((params[p.id] * k - p.min) / p.step) * p.step)) }, 400).chance)
    return { p, at, size: Math.abs(at[0] - at[1]) }
  }).sort((a, b) => b.size - a.size).slice(0, 3)
  console.log('Matters most (chance if 20% lower / 20% higher):')
  for (const m of moves) console.log(`  ${m.p.label}: ${pct(m.at[0])} / ${pct(m.at[1])}`)
  const guesses = world.params.filter((p) => !(p.id in preset))
  if (guesses.length) console.log(`NOT SET, still example numbers. Ask the user or say so:\n${guesses.map((p) => `  ${p.id}=${params[p.id]}  (${p.label})`).join('\n')}`)
}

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
    const jobs = file ? [[file, out ?? 'simulation.html']] : readdirSync(resolve(home, 'worlds')).filter((d) => !d.startsWith('.')).map((d) => [resolve(home, 'worlds', d, 'world.js'), resolve('docs', `${d}.html`)])
    for (const [from, to] of jobs) {
      const page = await build(from, preset)
      mkdirSync(dirname(resolve(to)), { recursive: true })
      writeFileSync(to, page)
      console.log(`${resolve(to)}  ${Math.round(page.length / 1024)} KB`)
      if (file) await report(from, preset)
      if (open) {
        const [cmd, ...rest] = process.platform === 'darwin' ? ['open'] : process.platform === 'win32' ? ['cmd', '/c', 'start', ''] : ['xdg-open']
        spawn(cmd, [...rest, resolve(to)], { detached: true, stdio: 'ignore' }).on('error', () => console.log('Could not open a browser. Open the file yourself.')).unref()
      }
    }
    if (!file) {
      const worlds = await Promise.all(jobs.map(async ([from]) => (await import(pathToFileURL(from))).default))
      writeFileSync(resolve('docs', 'index.html'), gallery(worlds))
    }
  } catch (e) {
    console.error(`Not built: ${e.message}`)
    process.exitCode = 1
  }
}
