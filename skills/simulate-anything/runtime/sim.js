// Seeded randomness and Monte Carlo. No DOM, no dependencies.

export class Rng {
  constructor(seed) {
    this.seed = seed >>> 0
    this.s = Math.imul(this.seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0
    for (let i = 0; i < 4; i++) this.next()
  }
  /** Uniform in [0, 1). mulberry32. */
  next() {
    this.s = (this.s + 0x6d2b79f5) >>> 0
    let t = this.s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  /** A separate stream, for choices that only affect the picture. */
  fork() { return new Rng(this.seed ^ 0x5bd1e995) }
  pick(list) { return list[Math.floor(this.next() * list.length)] }
  chance(p) { return this.next() < p }
  normal(mean = 0, sd = 1) {
    return mean + sd * Math.sqrt(-2 * Math.log(1 - this.next())) * Math.cos(2 * Math.PI * this.next())
  }
  exponential(mean) { return -mean * Math.log(1 - this.next()) }
  /** Exact for small counts; a rounded normal once the variance passes 25. */
  binomial(n, p) {
    if (n <= 0 || p <= 0) return 0
    if (p >= 1) return n
    const v = n * p * (1 - p)
    if (n > 200 && v > 25) return Math.min(n, Math.max(0, Math.round(this.normal(n * p, Math.sqrt(v)))))
    let k = 0
    for (let i = 0; i < n; i++) if (this.next() < p) k++
    return k
  }
  /** Exact below a mean of 50; a rounded normal above it. */
  poisson(mean) {
    if (mean <= 0) return 0
    if (mean > 50) return Math.max(0, Math.round(this.normal(mean, Math.sqrt(mean))))
    const limit = Math.exp(-mean)
    let k = 0
    for (let p = this.next(); p > limit; p *= this.next()) k++
    return k
  }
  gamma(shape) {
    if (shape < 1) return this.gamma(shape + 1) * Math.pow(1 - this.next(), 1 / shape)
    const d = shape - 1 / 3
    const c = 1 / Math.sqrt(9 * d)
    for (;;) {
      const x = this.normal()
      const v = (1 + c * x) ** 3
      if (v > 0 && Math.log(1 - this.next()) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v
    }
  }
  /** A rate that was measured on `n` people, so the true value is uncertain. */
  rate(p, n) {
    if (p <= 0 || p >= 1) return p
    const a = this.gamma(p * n)
    return a / (a + this.gamma((1 - p) * n))
  }
}

export const defaults = (world) => Object.fromEntries(world.params.map((p) => [p.id, p.value]))

/** Run number `i` always sees the same luck, whatever the settings. */
export const runOne = (world, params, i, trace = false) => world.simulate(params, new Rng(i + 1), { trace })

export const quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))]

export function summarise(world, params, outcomes) {
  const sorted = Float64Array.from(outcomes).sort()
  const goal = params[world.goal]
  const hits = outcomes.filter((x) => (world.outcome.better === 'lower' ? x <= goal : x >= goal)).length
  const q = (p) => quantile(sorted, p)
  const near = (target) => outcomes.reduce((best, x, i) => (Math.abs(x - target) < Math.abs(outcomes[best] - target) ? i : best), 0)
  const [low, high] = [near(q(0.1)), near(q(0.9))]
  return {
    n: outcomes.length,
    goal,
    chance: hits / outcomes.length,
    mean: outcomes.reduce((a, b) => a + b, 0) / outcomes.length,
    p10: q(0.1), p50: q(0.5), p85: q(0.85), p90: q(0.9),
    /** Run numbers to replay. */
    replay: { typical: near(q(0.5)), unlucky: world.outcome.better === 'lower' ? high : low, lucky: world.outcome.better === 'lower' ? low : high },
  }
}

export function simulateMany(world, params, n = 1000) {
  const outcomes = []
  for (let i = 0; i < n; i++) outcomes.push(runOne(world, params, i).outcome)
  return outcomes
}

/** Digits from Hindi, Arabic, Bengali and other keyboards, as the ones Number() reads. */
const ZEROS = [0x660, 0x6f0, 0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xff10]
const latin = (s) => s.replace(/\p{Nd}/gu, (c) => { const z = ZEROS.find((x) => c.codePointAt(0) >= x && c.codePointAt(0) < x + 10); return z ? c.codePointAt(0) - z : c })

/** A world in another language: the same model with its words replaced. */
export function localise(world, text) {
  if (!text) return world
  return {
    ...world, ...text,
    outcome: { ...world.outcome, ...text.outcome },
    params: world.params.map((p) => ({ ...p, ...text.params[p.id] })),
    stations: world.stations.map((s) => ({ ...s, label: text.stations[s.id] })),
    checks: world.checks.map((c, i) => ({ ...c, name: text.checks[i] })),
    ...(world.lever && { lever: { ...world.lever, ...text.lever } }),
    ...(world.baseline && { baseline: { ...world.baseline, ...text.baseline } }),
  }
}

/** "2,600, 1,900" is two numbers and "2,6,5" is three: with gaps between numbers, commas inside them group digits. */
const splitList = (s) => {
  const words = s.trim().split(/[,،、]?\s+/)
  const grouped = words.some((x) => /[,،]/.test(x)) && words.length > 1 && words.every((x) => /^(\d{1,3}([,،]\d{2,3})*[,،]\d{3}|\d+)(\.\d+)?$/.test(x))
  return grouped ? words.map((x) => x.replace(/[,،]/g, '')) : s.split(/[\s,،、]+/).filter(Boolean)
}

/** Reads a setting. Returns null when it is not usable, so callers can refuse it. */
export function parseSetting(p, raw) {
  if (p.type === 'list') {
    const list = (Array.isArray(raw) ? raw : splitList(latin(String(raw)))).map(Number)
    return list.length && list.length <= 200 && list.every((x) => Number.isFinite(x) && x >= 0) && list.some((x) => x > 0) ? list : null
  }
  if (p.type === 'date') {
    if (raw === '') return ''
    return /^\d{4}-\d{2}-\d{2}$/.test(raw) && !Number.isNaN(Date.parse(raw)) ? raw : null
  }
  const v = raw === '' || raw === null || raw === undefined ? NaN : Number(typeof raw === 'string' ? latin(raw) : raw)
  if (!Number.isFinite(v) || v < p.min || v > p.max) return null
  return +(p.min + Math.round((v - p.min) / p.step) * p.step).toFixed(6)
}

/** Helpers a verdict may use. Dates are UTC, so a forecast reads the same everywhere. */
export const words = {
  dateAfter: (start, weeks, locale = 'en-GB') => new Date(Date.parse(start) + weeks * 7 * 864e5).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
}
export const verdictOf = (world, s, params) => world.verdict(s, params, { dateAfter: (start, weeks) => words.dateAfter(start, weeks, world.lang) })

const LEVER = { cannot: 'Changing "{label}" alone cannot make this goal 85% likely.', reach: 'To make the goal about 85% likely, {change}.' }
/** The smallest move of the world's lever that makes the goal about 85% likely. */
export async function findLever(world, params, pause = async () => true, text = LEVER) {
  if (!world.lever) return ''
  const { param, direction, say } = world.lever
  const q = world.params.find((x) => x.id === param)
  const start = params[param]
  const most = Math.floor(Math.abs((direction > 0 ? q.max : q.min) - start) / q.step + 1e-9)
  const value = (k) => +(start + direction * k * q.step).toFixed(6)
  const good = async (k) => {
    if (!(await pause())) return false
    const p = { ...params, [param]: value(k) }
    return summarise(world, p, simulateMany(world, p, 1000)).chance >= 0.85
  }
  if (await good(0)) return ''
  if (most < 1 || !(await good(most))) return text.cannot.replace('{label}', () => q.label.toLocaleLowerCase(world.lang))
  let [no, yes] = [0, most]
  while (yes - no > 1) {
    const mid = (no + yes) >> 1
    if (await good(mid)) yes = mid
    else no = mid
  }
  return text.reach.replace('{change}', () => say(value(yes), params))
}
