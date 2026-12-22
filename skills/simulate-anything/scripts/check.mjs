// Checks every world: shape, repeatability, replay honesty, speed and known answers.
import { readdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { defaults, runOne, simulateMany, summarise } from '../runtime/sim.js'

const root = new URL('../worlds/', import.meta.url)

export async function checkWorld(id, base = root) {
  const problems = []
  const need = (ok, message) => ok || problems.push(message)
  const world = (await import(new URL(`${id}/world.js`, base))).default
  need(world.id === id, `id must match the folder name "${id}"`)
  for (const key of ['title', 'pitch', 'domain', 'author']) need(typeof world[key] === 'string' && world[key], `missing ${key}`)
  need(['card', 'person'].includes(world.piece), 'piece must be "card" or "person"')
  need(['lower', 'higher'].includes(world.outcome?.better), 'outcome.better must be "lower" or "higher"')
  need(world.assumptions?.length >= 2, 'list at least two assumptions')
  need(world.missing?.length >= 2, 'list at least two things the model leaves out')
  need(world.checks?.length >= 1, 'add at least one check with a known answer')
  need(world.params.some((p) => p.id === world.goal), 'goal must name a param')
  for (const p of world.params) if (p.type !== 'list') need(p.value >= p.min && p.value <= p.max, `${p.id}: default is outside its range`)

  const params = defaults(world)
  const began = performance.now()
  const outcomes = simulateMany(world, params, 1000)
  const ms = performance.now() - began
  need(outcomes.every(Number.isFinite), 'outcome must always be a finite number')
  need(ms < 1500, `1,000 runs took ${Math.round(ms)} ms, over the 1,500 ms limit`)
  const s = summarise(world, params, outcomes)
  need(s.p10 !== s.p90, 'defaults give the same outcome almost every time, so there is nothing to explore')
  need(s.chance > 0.05 && s.chance < 0.95, `default goal is met in ${Math.round(100 * s.chance)}% of runs; pick one that is in doubt`)
  need(typeof world.verdict(s, params) === 'string', 'verdict must return text')

  const places = new Set(world.stations.map((x) => x.id))
  for (const i of [0, 1, s.replay.typical]) {
    const traced = runOne(world, params, i, true)
    need(traced.outcome === outcomes[i], `run ${i}: the animation shows a different result from the forecast`)
    need(traced.events?.length > 0, 'trace must return events')
    need(traced.events.every((e) => places.has(e.at) && e.t >= 0), 'an event has an unknown station or a negative time')
  }
  // The ends of every slider must not crash or hang.
  for (const p of world.params) {
    if (p.type === 'list') continue
    for (const value of [p.min, p.max]) {
      const r = runOne(world, { ...params, [p.id]: value }, 0, true)
      need(Number.isFinite(r.outcome), `${p.id}=${value} gives ${r.outcome}`)
    }
  }
  const results = []
  for (const c of world.checks ?? []) {
    const runs = c.runs ?? 400
    let sum = 0
    for (let i = 0; i < runs; i++) sum += c.measure(runOne(world, { ...params, ...c.params }, i))
    const got = sum / runs
    results.push({ name: c.name, got, expected: c.expected })
    need(Math.abs(got - c.expected) <= c.tolerance, `known answer missed: ${c.name}. Got ${got.toFixed(2)}`)
  }
  return { id, problems, ms, summary: s, results }
}

export const worldIds = () => readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let failed = false
  for (const id of process.argv[2] ? [process.argv[2]] : worldIds()) {
    const r = await checkWorld(id)
    console.log(`${r.problems.length ? 'FAIL' : 'ok  '} ${id}  ${Math.round(r.ms)} ms  goal met ${Math.round(100 * r.summary.chance)}%  p10-p50-p90 ${[r.summary.p10, r.summary.p50, r.summary.p90].map((x) => +x.toFixed(1)).join(' / ')}`)
    for (const c of r.results) console.log(`       ${c.name} -> ${c.got.toFixed(2)}`)
    for (const p of r.problems) console.log(`     ! ${p}`)
    failed ||= r.problems.length > 0
  }
  process.exitCode = failed ? 1 : 0
}
