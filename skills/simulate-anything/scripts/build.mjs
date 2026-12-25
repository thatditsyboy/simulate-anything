#!/usr/bin/env node
// Turns a world into one HTML file with nothing to download.
//   node scripts/build.mjs path/to/world.js -o out.html [--set backlog=60 --set history=3,5,4] [--open]
//   node scripts/build.mjs                         every bundled world and a gallery, into ./docs/
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { localise } from '../runtime/sim.js'
import { HOME } from './home.mjs'
import { readSettings, report, pageWords } from './report.mjs'

const home = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const text = (path) => readFileSync(resolve(home, path), 'utf8')
const html = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

/** Languages a world has been translated into: the files next to it named hi.js, es.js and so on. */
export const languages = (file) => readdirSync(dirname(resolve(file))).filter((f) => /^[a-z]{2,3}\.js$/.test(f)).map((f) => f.slice(0, -3)).sort()
export async function loadWorld(file, lang) {
  const world = (await import(pathToFileURL(resolve(file)))).default
  if (!lang || lang === (world.lang ?? 'en')) return world
  if (!languages(file).includes(lang)) throw new Error(`${world.id} is not available in "${lang}". It has: ${['en', ...languages(file)].join(', ')}`)
  return localise(world, (await import(pathToFileURL(resolve(dirname(file), `${lang}.js`)))).default)
}

export async function build(file, preset = {}, { lang, pages = [] } = {}) {
  const source = readFileSync(file, 'utf8')
  const world = await loadWorld(file, lang)
  const words = pageWords(world.lang)
  const translated = lang && lang !== 'en' ? readFileSync(resolve(dirname(file), `${lang}.js`), 'utf8') : ''
  const inline = (code) => `(() => {\n${code.replace(/^export default /m, 'return ')}\n})()`
  if (/^\s*import\s/m.test(source)) throw new Error(`${file}: a world must not import anything`)
  if ((source.match(/^export default /gm) ?? []).length !== 1) throw new Error(`${file}: use exactly one "export default"`)
  const chosen = readSettings(world, preset)
  const script = [
    '"use strict"',
    text('runtime/sim.js').replace(/^export /gm, ''),
    translated ? `const WORLD = localise(${inline(source)}, ${inline(translated)})` : `const WORLD = ${inline(source)}`,
    `const SAY = ${JSON.stringify(words)}`,
    `const PAGES = ${JSON.stringify(pages)}`,
    `const HOME = ${JSON.stringify(pages.length ? homeOf(HOME[world.lang] ? world.lang : 'en') : '')}`,
    `const PRESET = ${JSON.stringify(chosen)}`,
    text('runtime/plans.js').replace(/^export /gm, ''),
    text('runtime/app.js'),
  ].join('\n').replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--')
  return `<!doctype html>
<html lang="${html(world.lang ?? 'en')}" dir="${words.dir}">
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

// The most asked question of each group goes first in the gallery.
const rank = (x) => ({ savings: 2, 'ship-date': 1 })[x.world.id] ?? 0
/** Every language version of a bundled world on the website, English first. */
export const pagesOf = ({ file, world }) => ['en', ...languages(file)].map((lang) => ({ lang, name: pageWords(lang).name, href: `${world.id}${lang === 'en' ? '' : `.${lang}`}.html` }))

export function openInBrowser(path) {
  const [cmd, ...rest] = process.platform === 'darwin' ? ['open'] : process.platform === 'win32' ? ['cmd', '/c', 'start', ''] : ['xdg-open']
  spawn(cmd, [...rest, resolve(path)], { detached: true, stdio: 'ignore' }).on('error', () => console.error('Could not open a browser. Open the file yourself.')).unref()
}

const homeOf = (lang) => `index${lang === 'en' ? '' : `.${lang}`}.html`
const card = (w, href, say, also) => {
  const picture = href.replace(/html$/, 'png')
  return `<div><a class="panel" href="${href}">${existsSync(resolve('docs', picture)) ? `<img src="${picture}" alt="" width="640" height="290">` : ''}<span class="soft">${html(w.domain)}</span><strong>${html(w.title)}</strong><span>${html(w.pitch)}</span><span>${say.play}</span></a>${also.length ? `<p class="also">${also.map((x) => `<a href="${x.href}" lang="${x.lang}" hreflang="${x.lang}">${x.name}</a>`).join('')}</p>` : ''}</div>`
}
/** The front page in one language, showing only the worlds that speak it. */
export async function gallery(worlds, lang = 'en') {
  const say = HOME[lang]
  const page = pageWords(lang)
  const cards = async (list) => (await Promise.all(list.map(async (x) => card(await loadWorld(x.file, lang), x.pages.find((q) => q.lang === lang).href, say, lang === 'en' ? x.pages.slice(1) : [])))).join('\n')
  const here = worlds.filter((x) => x.pages.some((q) => q.lang === lang))
  const [life, work] = [true, false].map((everyday) => here.filter((x) => (x.world.domain === 'Everyday life') === everyday))
  return `<!doctype html>
<html lang="${lang}" dir="${page.dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Simulate Anything</title>
<meta name="description" content="${html(say.description)}">
<meta property="og:title" content="Simulate Anything">
<meta property="og:description" content="${html(say.description)}">
<meta property="og:image" content="https://thatditsyboy.github.io/simulate-anything/social.png">
<meta name="twitter:card" content="summary_large_image">
${Object.keys(HOME).map((x) => `<link rel="alternate" hreflang="${x}" href="https://thatditsyboy.github.io/simulate-anything/${homeOf(x)}">`).join('\n')}
<style>
${text('runtime/app.css')}
.lead{font-size:19px;max-width:38em;margin:10px 0 28px}
.worlds{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:16px}
.worlds img{width:calc(100% + 32px);height:auto;margin:-16px -16px 6px;border-radius:15px 15px 0 0;display:block}
.worlds a{display:flex;flex-direction:column;gap:8px;color:inherit;text-decoration:none;min-height:190px}
.real{display:grid;gap:6px;color:inherit;text-decoration:none;background:var(--ink);color:var(--page);padding:24px;margin-bottom:28px}.real strong{font-size:28px;line-height:1.1;letter-spacing:-.02em}.go{font-weight:700;margin-top:8px}
.worlds a:hover{border-color:var(--ink)}
.worlds strong{font-size:23px;line-height:1.15;letter-spacing:-.01em}
.worlds span:last-child{margin-top:auto;font-weight:700;color:var(--link)}
.worlds .also{margin:6px 16px 0;font-size:14px}.worlds .also a{display:inline;color:var(--link);margin-inline-end:12px;text-decoration:underline}
h2.part{font-size:22px;margin:32px 0 12px}
pre{background:var(--sky);border-radius:12px;padding:14px 16px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:15px}
.tongues{margin-bottom:16px}
.more{margin-top:32px}
.mine{list-style:none;padding:0;display:grid;gap:8px}.mine li{display:flex;flex-wrap:wrap;gap:4px 16px;align-items:center;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:8px 16px;margin:0}.mine a{color:var(--link);font-weight:700;font-size:17px;min-height:32px;display:inline-flex;align-items:center;overflow-wrap:anywhere}.mine span{color:var(--soft)}
.more a{color:var(--link)}
</style>
</head>
<body>
<main>
<nav class="row tongues" aria-label="${html(page.language)}">${Object.keys(HOME).map((x) => `<a href="${homeOf(x)}" lang="${x}" hreflang="${x}"${x === lang ? ' aria-current="page"' : ''}>${pageWords(x).name}</a>`).join('')}</nav>
<h1>${say.title}</h1>
<p class="lead">${say.lead}</p>
${lang === 'en' ? '<a class="panel real" href="start.html"><strong>When will your project ship?</strong><span>Paste a GitHub repository or drop in a Jira or Linear export. Get a date from your own history, in seconds.</span><span class="go">Use my data</span></a>\n' : ''}<section id="mine" hidden><h2 class="part">${html(page.yours)}</h2><ul class="mine"></ul></section>
<h2 class="part">${say.life}</h2>
<div class="worlds">
${await cards(life)}
</div>
${work.length ? `<h2 class="part">${say.work}</h2>\n<div class="worlds">\n${await cards(work)}\n</div>` : `<p class="more"><a href="index.html" hreflang="en">${say.more}</a></p>`}
<section class="more">
<h2>${say.make}</h2>
<pre>npx skills add thatditsyboy/simulate-anything</pre>
<p>${say.then} <a href="https://github.com/thatditsyboy/simulate-anything">${say.source}</a></p>
</section>
</main>
<script>
"use strict"
${text('runtime/plans.js').replace(/^export /gm, '')}
const WORLDS = ${JSON.stringify(Object.fromEntries(await Promise.all(worlds.map(async (x) => { const at = x.pages.find((q) => q.lang === lang) ?? x.pages[0]; return [x.world.id, [at.href, (await loadWorld(x.file, at.lang)).title]] })))).replaceAll('<', '\\u003c')}
const show = () => {
  let plans = []
  try { plans = loadPlans(localStorage).filter((x) => Object.hasOwn(WORLDS, x.world)) } catch { /* storage is blocked */ }
  document.getElementById('mine').hidden = !plans.length
  document.querySelector('.mine').replaceChildren(...plans.map((x) => {
    const [href, title] = WORLDS[x.world]
    const a = Object.assign(document.createElement('a'), { href: href + '#_plan=' + encodeURIComponent(x.id), textContent: x.name })
    const steps = x.log.slice(-4).map((r) => Math.round(100 * r.chance) + '%').join(' → ')
    const day = new Date(x.log.at(-1).day + 'T12:00').toLocaleDateString('${page.locale}', { day: 'numeric', month: 'short' })
    const li = document.createElement('li')
    li.append(a, Object.assign(document.createElement('span'), { textContent: title }), Object.assign(document.createElement('strong'), { textContent: steps }), Object.assign(document.createElement('span'), { textContent: day }))
    return li
  }))
}
show()
addEventListener('pageshow', show)
addEventListener('storage', show)
</script>
</body>
</html>
`
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  const args = process.argv.slice(2)
  const preset = {}
  let out
  let file
  let open = false
  let lang
  try {
    while (args.length) {
      const a = args.shift()
      if (a === '-o') out = args.shift()
      else if (a === '--open') open = true
      else if (a === '--lang') lang = args.shift()
      else if (a === '--set') { const [k, ...v] = (args.shift() ?? '').split('='); preset[k] = v.join('=') }
      else if (a.startsWith('-')) throw new Error(`unknown option ${a}`)
      else file = a
    }
    if (!file && (out || open || Object.keys(preset).length)) throw new Error('name the world.js file to build')
    if (file) {
      const to = out ?? 'simulation.html'
      const page = await build(file, preset, { lang })
      mkdirSync(dirname(resolve(to)), { recursive: true })
      writeFileSync(to, page)
      const world = await loadWorld(file, lang)
      console.log(`${resolve(to)}\n\n${(await report(world, readSettings(world, preset))).text}`)
      if (open) openInBrowser(to)
    } else {
      mkdirSync('docs', { recursive: true })
      const worlds = await loadWorlds()
      for (const w of worlds) {
        w.pages = pagesOf(w)
        for (const { lang: x, href } of w.pages) writeFileSync(resolve('docs', href), await build(w.file, {}, { lang: x, pages: w.pages }))
      }
      writeFileSync(resolve('docs', 'start.html'), startPage())
      worlds.sort((x, y) => rank(y) - rank(x))
      for (const x of Object.keys(HOME)) writeFileSync(resolve('docs', homeOf(x)), await gallery(worlds, x))
      console.log(`Built ${worlds.length} worlds into docs/`)
    }
  } catch (e) {
    console.error(`Not built: ${e.message}`)
    process.exitCode = 1
  }
}
