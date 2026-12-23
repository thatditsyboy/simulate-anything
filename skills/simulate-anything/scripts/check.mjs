// Checks every world: shape, repeatability, replay honesty, speed and known answers.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { basename, dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Rng, defaults, localise, runOne, simulateMany, summarise, verdictOf } from '../runtime/sim.js'

const isNumber = (p) => !p.type || p.type === 'amount'

const root = new URL('../worlds/', import.meta.url)

/** `target` is the id of a bundled world, or a path to any world.js. */
export async function checkWorld(target) {
  const file = existsSync(target) && target.endsWith('.js') ? resolve(target) : fileURLToPath(new URL(`${target}/world.js`, root))
  const id = basename(dirname(file))
  const problems = []
  const need = (ok, message) => ok || problems.push(message)
  const world = (await import(pathToFileURL(file))).default
  const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '')
  const banned = code.match(/Math\.random|\bimport\b|\b(?:fetch|document|window|globalThis|process|eval|Function|Date|localStorage|XMLHttpRequest|WebSocket)\s*[.(]/)
  need(!banned, `a world may not use ${banned?.[0]}`)
  need(world.id === id, `id must match the folder name "${id}"`)
  for (const key of ['title', 'pitch', 'domain', 'author']) need(typeof world[key] === 'string' && world[key], `missing ${key}`)
  need(['card', 'person'].includes(world.piece), 'piece must be "card" or "person"')
  need(['lower', 'higher'].includes(world.outcome?.better), 'outcome.better must be "lower" or "higher"')
  need(world.assumptions?.length >= 2, 'list at least two assumptions')
  need(world.missing?.length >= 2, 'list at least two things the model leaves out')
  need(world.checks?.length >= 1, 'add at least one check with a known answer')
  need(world.params.some((p) => p.id === world.goal), 'goal must name a param')
  for (const p of world.params) if (isNumber(p)) need(p.value >= p.min && p.value <= p.max, `${p.id}: default is outside its range`)

  const params = defaults(world)
  // Processor time, so a busy computer does not fail a fast world.
  const began = process.cpuUsage()
  const outcomes = simulateMany(world, params, 1000)
  const ms = process.cpuUsage(began).user / 1000
  need(outcomes.every(Number.isFinite), 'outcome must always be a finite number')
  need(ms < 1500, `1,000 runs took ${Math.round(ms)} ms, over the 1,500 ms limit`)
  const s = summarise(world, params, outcomes)
  need(s.p10 !== s.p90, 'defaults give the same outcome almost every time, so there is nothing to explore')
  need(s.chance > 0.05 && s.chance < 0.95, `default goal is met in ${Math.round(100 * s.chance)}% of runs; pick one that is in doubt`)
  need(typeof verdictOf(world, s, params) === 'string', 'verdict must return text')

  need(typeof world.clock === 'function', 'missing clock(t)')
  const places = new Set(world.stations.map((x) => x.id))
  for (const i of [0, 1, s.replay.typical]) {
    const traced = runOne(world, params, i, true)
    need(traced.outcome === outcomes[i], `run ${i}: the animation shows a different result from the forecast`)
    need(traced.events?.length > 0, 'trace must return events')
    need(traced.events.every((e) => places.has(e.at) && e.t >= 0), 'an event has an unknown station or a negative time')
    need(JSON.stringify(traced) === JSON.stringify(runOne(world, params, i, true)), `run ${i}: replaying it gives a different picture`)
    for (const t of [0, traced.end / 2, traced.end]) need(typeof world.clock?.(t) === 'string', `clock(${t}) must return text`)
  }
  // The ends of every slider must not crash or hang.
  for (const p of world.params) {
    if (!isNumber(p)) continue
    for (const value of [p.min, p.max]) {
      const r = runOne(world, { ...params, [p.id]: value }, 0, true)
      need(Number.isFinite(r.outcome), `${p.id}=${value} gives ${r.outcome}`)
    }
  }
  // Random corners: several sliders at their ends together.
  const rng = new Rng(99)
  for (let k = 0; k < 40; k++) {
    const mix = Object.fromEntries(world.params.map((p) => [p.id, !isNumber(p) ? p.value : k === 0 ? p.min : k === 1 ? p.max : rng.pick([p.min, p.value, p.max])]))
    const r = runOne(world, mix, k)
    need(Number.isFinite(r.outcome), `outcome is ${r.outcome} with ${JSON.stringify(mix)}`)
  }
  const results = []
  for (const c of world.checks ?? []) {
    const runs = c.runs ?? 400
    let sum = 0
    for (let i = 0; i < runs; i++) sum += c.measure(runOne(world, { ...params, ...c.params }, i))
    const got = sum / runs
    results.push({ name: c.name, got, expected: c.expected })
    need(c.tolerance <= Math.max(0.6, 0.1 * Math.abs(c.expected)), `tolerance is too loose to prove anything: ${c.name}`)
    let blind
    try { blind = c.measure({}) } catch { /* it reads the run, good */ }
    need(blind !== got, `measure ignores the run: ${c.name}`)
    need(Math.abs(got - c.expected) <= c.tolerance, `known answer missed: ${c.name}. Got ${got.toFixed(2)}`)
  }
  // Translations must cover every word and may not touch the model.
  for (const name of readdirSync(dirname(file)).filter((f) => /^[a-z]{2,3}\.js$/.test(f))) {
    const say = (ok, message) => need(ok, `${name}: ${message}`)
    const text = (await import(pathToFileURL(resolve(dirname(file), name)))).default
    say(text.lang === name.slice(0, -3), 'lang must match the file name')
    const allowed = ['lang', 'title', 'pitch', 'domain', 'lever', 'baseline', 'outcome', 'params', 'stations', 'clock', 'assumptions', 'missing', 'verdict', 'checks']
    for (const key of Object.keys(text)) say(allowed.includes(key), `may not change ${key}`)
    for (const key of ['title', 'pitch', 'domain']) say(typeof text[key] === 'string' && text[key], `missing ${key}`)
    for (const key of ['assumptions', 'missing', 'checks']) say(text[key]?.length === world[key].length, `${key} needs ${world[key].length} lines`)
    const only = (from, to, keys, where) => {
      for (const key of keys) if (from?.[key]) say(to?.[key], `missing ${where} ${key}`)
      for (const key of Object.keys(to ?? {})) say(keys.includes(key), `may not change ${where} ${key}`)
    }
    only(world.outcome, text.outcome, ['label', 'unit'], 'outcome')
    only(world.lever, text.lever, ['say'], 'lever')
    only(world.baseline, text.baseline, ['label'], 'baseline')
    for (const p of world.params) only(p, text.params?.[p.id], ['label', 'unit', 'help', 'of'], p.id)
    for (const x of world.stations) say(text.stations?.[x.id], `missing station ${x.id}`)
    if (problems.length) continue
    const there = localise(world, text)
    for (const chance of [0, 0.5, 1]) say(!/undefined|NaN/.test(verdictOf(there, { ...s, chance }, params)) && verdictOf(there, { ...s, chance }, params), 'verdict must return text')
    if (world.lever) say(!/undefined|NaN/.test(there.lever.say(1, params)), 'lever.say must return text')
  }
  return { id, problems, ms, summary: s, results }
}

export const worldIds = () => readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()

const report = (r) => {
  console.log(`${r.problems.length ? 'FAIL' : 'ok  '} ${r.id}  ${Math.round(r.ms)} ms  goal met ${Math.round(100 * r.summary.chance)}%  p10-p50-p90 ${[r.summary.p10, r.summary.p50, r.summary.p90].map((x) => +x.toFixed(1)).join(' / ')}`)
  for (const c of r.results) console.log(`       ${c.name} -> ${c.got.toFixed(2)}`)
  for (const p of new Set(r.problems)) console.log(`     ! ${p}`)
}

const self = fileURLToPath(import.meta.url)
if (process.argv[1] && self === realpathSync(process.argv[1])) {
  if (process.argv[2] === '--one') {
    try {
      const r = await checkWorld(process.argv[3])
      report(r)
      process.exitCode = r.problems.length ? 1 : 0
    } catch (e) {
      console.log(`FAIL ${process.argv[3]}\n     ! ${e.message}`)
      process.exitCode = 1
    }
  } else {
    for (const target of process.argv[2] ? process.argv.slice(2) : worldIds()) {
      try {
        execFileSync(process.execPath, [self, '--one', target], { stdio: 'inherit', timeout: 30000 })
      } catch (e) {
        if (e.code === 'ETIMEDOUT') console.log(`FAIL ${target}\n     ! still running after 30 seconds: some settings make it hang`)
        process.exitCode = 1
      }
    }
  }
}
