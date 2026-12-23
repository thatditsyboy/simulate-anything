// The words and numbers an agent reports, for any world and settings.
import { existsSync, readFileSync } from 'node:fs'
import { defaults, findLever, parseSetting, simulateMany, summarise, verdictOf } from '../runtime/sim.js'

const folder = new URL('../runtime/lang/', import.meta.url)
const phrases = (lang) => JSON.parse(readFileSync(new URL(`${lang}.json`, folder), 'utf8'))
/** The page's own words. A language nobody has translated yet falls back to English. */
export const pageWords = (lang = 'en') => ({ ...phrases('en'), ...(/^[a-z]{2,3}$/.test(lang) && existsSync(new URL(`${lang}.json`, folder)) && phrases(lang)) })

/** Turns raw settings into usable ones, or explains what is wrong with them. */
export function readSettings(world, raw) {
  const chosen = {}
  for (const [key, value] of Object.entries(raw)) {
    const p = world.params.find((x) => x.id === key)
    if (!p) throw new Error(`unknown setting "${key}". This world has: ${world.params.map((x) => x.id).join(', ')}`)
    chosen[key] = parseSetting(p, value)
    if (chosen[key] === null) throw new Error(`"${value}" does not work for ${key}. Use ${p.type === 'list' ? 'numbers like 5,3,6' : p.type === 'date' ? 'a date like 2027-01-15' : `a number from ${p.min} to ${p.max}`}`)
  }
  return chosen
}

export async function report(world, chosen) {
  const params = { ...defaults(world), ...chosen }
  const run = (p, n = 1000) => summarise(world, p, simulateMany(world, p, n))
  const s = run(params)
  const say = (x) => (x > (world.outcome.cap ?? Infinity) ? `more than ${world.outcome.cap}` : +x.toFixed(world.outcome.digits ?? 0))
  const pct = (x) => `${Math.round(100 * x)}%`
  const snap = (p, v) => +(p.min + Math.round((Math.min(p.max, Math.max(p.min, v)) - p.min) / p.step) * p.step).toFixed(6)
  const moves = world.params.filter((p) => (!p.type || p.type === 'amount') && p.id !== world.goal).map((p) => {
    const at = [0.8, 1.2].map((k) => run({ ...params, [p.id]: snap(p, params[p.id] * k) }, 400).chance)
    return { label: p.label, lower: at[0], higher: at[1] }
  }).sort((a, b) => Math.abs(b.lower - b.higher) - Math.abs(a.lower - a.higher)).slice(0, 3)
  const guesses = world.params.filter((p) => !(p.id in chosen) && p.type !== 'date')
  const lines = [
    `${verdictOf(world, s, params)} ${await findLever(world, params, undefined, pageWords(world.lang))}`.trimEnd(),
    `Chance of the goal: ${pct(s.chance)}. ${world.outcome.label}: ${say(s.p10)} to ${say(s.p90)} in 8 of 10 runs, typically ${say(s.p50)}.`,
    'Matters most (chance if 20% lower / 20% higher):',
    ...moves.map((m) => `  ${m.label}: ${pct(m.lower)} / ${pct(m.higher)}`),
    ...(guesses.length ? ['NOT SET, still example numbers. Ask the user or say so:', ...guesses.map((p) => `  ${p.id}=${params[p.id]}  (${p.label})`)] : []),
    `Left out of the model: ${world.missing.join('; ').toLowerCase()}.`,
  ]
  return { text: lines.join('\n'), data: { world: world.id, settings: chosen, examples: guesses.map((p) => p.id), chance: s.chance, p10: s.p10, p50: s.p50, p85: s.p85, p90: s.p90 } }
}
