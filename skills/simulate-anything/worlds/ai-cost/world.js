// Token cost per user against a flat price, with uneven usage and unknown growth.
export default {
  id: 'ai-cost',
  title: 'Will this AI feature eat our margin?',
  pitch: 'Shows what heavy users do to a flat price.',
  domain: 'AI products',
  author: 'thatditsyboy',
  piece: 'person',
  goal: 'goal',
  lever: { param: 'requests', direction: -1, say: (v) => `hold typical use to ${v} requests a month` },
  outcome: { label: 'Margin left after AI cost', unit: '%', better: 'higher', digits: 0 },
  params: [
    { id: 'price', label: 'What a user pays a month', min: 1, max: 500, step: 1, value: 20, unit: 'dollars' },
    { id: 'requests', label: 'Average requests per user a month', min: 1, max: 1000, step: 1, value: 60 },
    { id: 'input', label: 'Tokens sent per request', min: 100, max: 200000, step: 100, value: 20000, help: 'Include history, files and instructions. Agents often send far more than you expect.' },
    { id: 'output', label: 'Tokens written per request', min: 50, max: 32000, step: 50, value: 2000 },
    { id: 'inPrice', label: 'Price per million tokens sent', min: 0.05, max: 50, step: 0.05, value: 3, unit: 'dollars', help: 'An example. Use your provider’s current price.' },
    { id: 'outPrice', label: 'Price per million tokens written', min: 0.1, max: 200, step: 0.1, value: 15, unit: 'dollars', help: 'An example. Use your provider’s current price.' },
    { id: 'uneven', label: 'How uneven usage is', min: 0, max: 2, step: 0.1, value: 1, help: '0: everyone uses it the same. 1: a few heavy users. 2: a few extreme users.' },
    { id: 'growth', label: 'Usage could grow by up to', min: 0, max: 300, step: 10, value: 60, unit: '%' },
    { id: 'users', label: 'Users', min: 20, max: 2000, step: 10, value: 300 },
    { id: 'goal', label: 'Margin you need', min: 0, max: 95, step: 1, value: 65, unit: '%' },
  ],
  stations: [
    { id: 'using', label: 'Using it' },
    { id: 'fine', label: 'Pay for themselves', tone: 'good' },
    { id: 'loss', label: 'Cost more than they pay', tone: 'wait' },
  ],
  clock: (t) => `Day ${Math.min(30, Math.max(1, Math.ceil(t)))}`,
  assumptions: [
    'Usage per user follows a lognormal curve around your average.',
    'Real average usage lands anywhere between today’s number and your growth limit, with equal chance.',
    'Every request costs the same.',
  ],
  missing: ['Prompt caching and volume discounts, which lower the cost', 'Retries, failed requests and background jobs, which raise it', 'Hosting, support and payment fees'],
  verdict: (s, p) => {
    const each = (p.requests * (p.input * p.inPrice + p.output * p.outPrice)) / 1e6
    return `Today an average user costs about $${each.toFixed(2)} of the $${p.price} they pay. ${s.chance >= 0.85 ? `A ${p.goal}% margin looks safe.` : s.chance >= 0.4 ? `Growth in usage decides whether you keep ${p.goal}%.` : `A ${p.goal}% margin is unlikely at this price.`}`
  },
  simulate(p, rng, { trace }) {
    const request = (p.input * p.inPrice + p.output * p.outPrice) / 1e6
    const average = p.requests * (1 + (p.growth / 100) * rng.next())
    const costs = Array.from({ length: p.users }, () => average * request * Math.exp(rng.normal(-(p.uneven ** 2) / 2, p.uneven)))
    const result = { outcome: 100 * (1 - costs.reduce((a, b) => a + b, 0) / (p.users * p.price)), losing: costs.filter((c) => c > p.price).length, end: 30 }
    if (trace) {
      const look = rng.fork()
      const n = Math.min(200, p.users)
      result.each = p.users / n
      result.events = costs.slice(0, n).flatMap((cost, id) => [
        { t: 0, id, at: 'using' },
        cost > p.price ? { t: (30 * p.price) / cost, id, at: 'loss' } : { t: 26 + 3.5 * look.next(), id, at: 'fine' },
      ])
    }
    return result
  },
  checks: [
    { name: 'Equal users, by hand: 60 x (20,000 x $3 + 2,000 x $15) / 1M = $5.40 of $20 is a 73% margin', params: { uneven: 0, growth: 0 }, measure: (r) => r.outcome, expected: 73, tolerance: 0.01 },
    { name: 'Uneven usage changes who costs money, not the average: still 73%', params: { uneven: 1, growth: 0, users: 2000 }, runs: 300, measure: (r) => r.outcome, expected: 73, tolerance: 0.5 },
  ],
}
