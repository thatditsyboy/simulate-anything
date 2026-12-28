import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { build, languages, loadWorld, loadWorlds, pagesOf } from '../skills/simulate-anything/scripts/build.mjs'
import { HOME } from '../skills/simulate-anything/scripts/home.mjs'
import { checkWorld, worldIds } from '../skills/simulate-anything/scripts/check.mjs'
import { Rng, defaults, findLever, parseSetting, quantile, runOne, simulateMany, summarise, verdictOf } from '../skills/simulate-anything/runtime/sim.js'

const spread = (draw, n = 40000) => {
  const rng = new Rng(7)
  let [a, b] = [0, 0]
  for (let i = 0; i < n; i++) { const x = draw(rng); a += x; b += x * x }
  return { mean: a / n, sd: Math.sqrt(b / n - (a / n) ** 2) }
}
const near = (got, want, by) => assert.ok(Math.abs(got - want) <= by, `${got} is not within ${by} of ${want}`)

test('distributions have the right mean and spread', () => {
  for (const [draw, mean, sd] of [
    [(r) => r.next(), 0.5, Math.sqrt(1 / 12)],
    [(r) => r.exponential(4), 4, 4],
    [(r) => r.poisson(9), 9, 3],
    [(r) => r.poisson(400), 400, 20],
    [(r) => r.binomial(50, 0.3), 15, Math.sqrt(10.5)],
    [(r) => r.binomial(1000, 0.4), 400, Math.sqrt(240)],
    [(r) => r.gamma(5), 5, Math.sqrt(5)],
    [(r) => r.rate(0.2, 100), 0.2, Math.sqrt(0.16 / 101)],
  ]) {
    const s = spread(draw)
    near(s.mean, mean, mean * 0.02)
    near(s.sd, sd, sd * 0.03)
  }
})

test('the same seed gives the same run, and nearby seeds do not', () => {
  const take = (seed) => { const r = new Rng(seed); return [r.next(), r.next(), r.next()] }
  assert.deepEqual(take(3), take(3))
  assert.notDeepEqual(take(3), take(4))
})

test('quantile uses the nearest rank', () => {
  assert.equal(quantile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0.85), 9)
  assert.equal(quantile([5], 0.1), 5)
})

for (const id of worldIds()) {
  test(`world: ${id}`, async () => assert.deepEqual((await checkWorld(id)).problems, []))
  test(`page is up to date: ${id}`, async () => {
    const w = (await loadWorlds()).find((x) => x.world.id === id)
    const pages = pagesOf(w)
    for (const { lang, href } of pages) {
      const page = await build(w.file, {}, { lang, pages })
      assert.equal(readFileSync(new URL(`../docs/${href}`, import.meta.url), 'utf8'), page, 'run: npm run build')
      assert.ok(!/https?:\/\/(?!www\.w3\.org\/2000\/svg)/.test(page), 'a page must not point at the network')
    }
  })
}

test('build refuses unknown settings', async () => {
  await assert.rejects(build('skills/simulate-anything/worlds/ship-date/world.js', { nope: '1' }), /unknown setting/)
})

const skill = fileURLToPath(new URL('../skills/simulate-anything/', import.meta.url))
const ship = (await import('../skills/simulate-anything/worlds/ship-date/world.js')).default
const temp = () => mkdtempSync(join(tmpdir(), 'simulate-'))
const node = (...args) => spawnSync(process.execPath, args, { encoding: 'utf8' })

test('build refuses values it cannot use, and says why', async () => {
  const file = join(skill, 'worlds/ship-date/world.js')
  for (const bad of [{ backlog: '99999' }, { history: 'abc' }, { deadline: 'soon' }, { deadline: '' }]) await assert.rejects(build(file, bad), /does not work for/)
})

test('scripts work through a symlink and report unset numbers', () => {
  const dir = temp()
  symlinkSync(skill, join(dir, 'link'))
  const r = node(join(dir, 'link/scripts/build.mjs'), join(skill, 'worlds/ship-date/world.js'), '-o', join(dir, 'x.html'), '--set', 'backlog=62')
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /Chance of the goal: \d+%/)
  assert.match(r.stdout, /NOT SET[\s\S]*growth=15/)
  assert.doesNotMatch(r.stdout, /^ {2}backlog=/m)
})

test('a project that never finishes is not shown as finished', () => {
  const p = { ...defaults(ship), backlog: 1000, history: [0, 0, 0, 0, 0, 0, 0, 1], growth: 0 }
  assert.ok(runOne(ship, p, 0).outcome > ship.outcome.cap)
})

test('a short history never earns a date you can defend', () => {
  const p = { ...defaults(ship), history: [5], deadline: 30 }
  const s = summarise(ship, p, simulateMany(ship, p))
  assert.ok(s.chance > 0.85)
  assert.match(verdictOf(ship, s, p), /only 1 past week, so treat it as a rough guess/)
})

test('the suggested change reaches 85%, and one step less does not', async () => {
  const p = defaults(ship)
  const cut = Number((await findLever(ship, p)).match(/cut (\d+) item/)[1])
  const chance = (backlog) => { const q = { ...p, backlog }; return summarise(ship, q, simulateMany(ship, q)).chance }
  assert.ok(chance(p.backlog - cut) >= 0.85)
  assert.ok(chance(p.backlog - cut + 1) < 0.85)
})

test('the checker catches worlds that cheat', async () => {
  const good = readFileSync(join(skill, 'worlds/price-rise/world.js'), 'utf8')
  const cases = [
    [/may not use Math\.random/, (s) => s.replace('look.next()', 'Math.random()')],
    [/missing clock/, (s) => s.replace(/clock: .*\n/, '')],
    [/measure ignores the run/, (s) => s.replace('measure: (r) => r.outcome, expected: 0', 'measure: () => 7, expected: 7')],
    [/tolerance is too loose/, (s) => s.replace('tolerance: 3 ', 'tolerance: 1e9 ')],
    [/different result from the forecast/, (s) => s.replace('const result = { outcome,', 'const result = { outcome: outcome + (trace ? 1 : 0),')],
  ]
  for (const [want, spoil] of cases) {
    const dir = join(temp(), 'price-rise')
    mkdirSync(dir)
    const bad = spoil(good)
    assert.notEqual(bad, good, `${want} did not change the file`)
    writeFileSync(join(dir, 'world.js'), bad)
    assert.match((await checkWorld(join(dir, 'world.js'))).problems.join('\n'), want)
  }
})

test('every language has every phrase, with the same blanks to fill', () => {
  const dir = join(skill, 'runtime/lang')
  const read = (f) => JSON.parse(readFileSync(join(dir, f), 'utf8'))
  const blanks = (s) => (s.match(/\{\w+\}/g) ?? []).sort()
  const en = read('en.json')
  for (const f of readdirSync(dir)) {
    const other = read(f)
    assert.deepEqual(Object.keys(other).sort(), Object.keys(en).sort(), f)
    for (const key of Object.keys(en)) assert.deepEqual(blanks(other[key]), blanks(en[key]), `${f}: ${key}`)
  }
})

test('a translation changes the words and never the numbers', async () => {
  for (const { file, world } of await loadWorlds()) for (const lang of languages(file)) {
    const there = await loadWorld(file, lang)
    assert.notEqual(there.title, world.title)
    assert.deepEqual(simulateMany(there, defaults(there), 200), simulateMany(world, defaults(world), 200))
  }
  await assert.rejects(loadWorld(join(skill, 'worlds/savings/world.js'), 'xx'), /not available in "xx"/)
})

test('the checker catches a translation that is incomplete or touches the model', async () => {
  const hi = readFileSync(join(skill, 'worlds/savings/hi.js'), 'utf8')
  for (const [want, spoil] of [[/missing station spare/, (s) => s.replace(/, spare: '[^']+'/, '')], [/may not change simulate/, (s) => s.replace("lang: 'hi',", "lang: 'hi', simulate: () => ({ outcome: 1 }),")], [/may not change savings value/, (s) => s.replace('savings: { ', 'savings: { value: 1, ')]]) {
    const dir = join(temp(), 'savings')
    mkdirSync(dir)
    writeFileSync(join(dir, 'world.js'), readFileSync(join(skill, 'worlds/savings/world.js')))
    assert.notEqual(spoil(hi), hi)
    writeFileSync(join(dir, 'hi.js'), spoil(hi))
    assert.match((await checkWorld(join(dir, 'world.js'))).problems.join('\n'), want)
  }
})

test('numbers typed on Hindi, Arabic and Persian keyboards are read', () => {
  const list = { type: 'list' }
  assert.deepEqual(parseSetting(list, '५, ३, १०'), [5, 3, 10])
  assert.deepEqual(parseSetting(list, '٥، ٣، ١٠'), [5, 3, 10])
  assert.equal(parseSetting({ min: 0, max: 99, step: 1 }, '۴۲'), 42)
})

test('commas inside numbers do not split them when the numbers have gaps between them', () => {
  const read = (s) => parseSetting({ type: 'list' }, s)
  assert.deepEqual(read('2,600, 1,900, 800'), [2600, 1900, 800])
  assert.deepEqual(read('2,600 1,900'), [2600, 1900])
  assert.deepEqual(read('1,50,000, 90,000'), [150000, 90000])
  assert.deepEqual(read('١٬٠٠٠'.replace('٬', '،') + ' ٢،٠٠٠'), [1000, 2000])
  for (const s of ['4,6,3,7', '4, 6, 3, 7', '4 6 3 7', '4,6,3, 7', '4, 6, 3, 7, ']) assert.deepEqual(read(s), [4, 6, 3, 7])
  assert.equal(read('2,600, abc'), null)
})

test('front pages are up to date and every link on them exists', async () => {
  const docs = (f) => new URL(`../docs/${f}`, import.meta.url)
  const worlds = (await loadWorlds()).map((w) => ({ ...w, pages: pagesOf(w) }))
  for (const lang of Object.keys(HOME)) {
    const page = readFileSync(docs(lang === 'en' ? 'index.html' : `index.${lang}.html`), 'utf8')
    for (const w of worlds) {
      const mine = w.pages.find((x) => x.lang === lang)
      if (mine) assert.ok(page.includes(`href="${mine.href}"`), `${mine.href} is missing: npm run build`)
    }
    for (const [, to] of page.matchAll(/(?:href|src)="([^":]+)"/g)) assert.ok(existsSync(docs(to)), to)
  }
})

test('the terminal answers in one language', () => {
  const r = node(join(skill, 'scripts/cli.mjs'), 'savings', '--lang', 'es', '--no-open', '-o', join(temp(), 'x.html'))
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout.split('\n')[0], /Para que el objetivo sea probable al 85%, reduce el gasto un \d+%\.$/)
})

test('the signup break-even compares unrounded rates', async () => {
  const signup = (await import('../skills/simulate-anything/worlds/signup-funnel/world.js')).default
  const example = { ...defaults(signup), visitors: 500, start: 50, steps: 2, pass: 80, cut: 1, activate: 50, intent: 50 }
  const say = (change) => { const p = { ...example, ...change }; return verdictOf(signup, summarise(signup, p, simulateMany(signup, p, 50)), p) }
  assert.match(say({ lost: 5 }), /lose up to 5 points of activation and still match today\. You chose 5\.$/)
  assert.match(say({ lost: 6 }), /up to 5 points .* You chose 6, which is too many\.$/)
  assert.match(say({ lost: 10, intent: 100 }), /up to 10 points .* You chose 10\.$/)
  assert.doesNotMatch(say({ cut: 0, lost: 10 }), /match today/)
  assert.match(say({ intent: 0 }), /cannot lose even 1 point .* You chose 0\.$/)
  // The number shown is the last whole point that still matches today, and one more is too many.
  for (const activate of [1, 45, 100]) for (const intent of [0, 50, 100, 120]) for (const cut of [1, 6]) {
    const p = { ...example, activate, intent, cut }
    const most = Number(say({ activate, intent, cut }).match(/up to (\d+) point/)?.[1] ?? 0)
    const active = (change) => runOne(signup, { ...p, ...change }, 0).asEntered.active
    assert.ok(active({ lost: most }) >= active({ cut: 0 }) - 1e-9 && active({ lost: most + 1 }) < active({ cut: 0 }), JSON.stringify({ activate, intent, cut, most }))
  }
  // At the break-even rate the expected users match today's, even when the extra signups hit 100%.
  for (const activate of [1, 45, 95, 100]) for (const intent of [0, 50, 100, 120]) for (const cut of [1, 2, 6]) {
    const p = { ...example, activate, intent, cut }
    const { need } = runOne(signup, p, 0).asEntered
    const today = runOne(signup, { ...p, cut: 0 }, 0).asEntered.active
    const even = runOne(signup, { ...p, lost: activate - 100 * need }, 0).asEntered.active
    assert.ok(Math.abs(even - today) < 1e-9, JSON.stringify({ activate, intent, cut, even, today }))
  }
})
