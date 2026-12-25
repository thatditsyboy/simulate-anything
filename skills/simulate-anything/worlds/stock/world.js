// The gap between ordering and delivery, using days replayed from the shop's own past.
const CARDS = 200

export default {
  id: 'stock',
  title: 'How much stock should I keep?',
  pitch: 'For small shops, clinics and food banks: when to order so you do not run out.',
  domain: 'Everyday life',
  author: 'thatditsyboy',
  piece: 'card',
  goal: 'goal',
  lever: { param: 'shelf', direction: 1, say: (v) => `order when ${v} are left` },
  outcome: { label: 'Left when the delivery comes', unit: 'units', better: 'higher', digits: 0 },
  params: [
    { id: 'sold', label: 'Used or sold on each past day', type: 'list', of: 'days', value: [5, 3, 7, 4, 6, 2, 8, 5, 4, 6], help: 'One product. Real counts, zeros included. Two weeks or more is better.' },
    { id: 'shelf', label: 'Units left when you order more', type: 'amount', min: 0, max: 1e6, step: 1, value: 24 },
    { id: 'days', label: 'Days until the delivery comes', min: 1, max: 120, step: 1, value: 4 },
    { id: 'late', label: 'Deliveries that come late', min: 0, max: 100, step: 5, value: 25, unit: '%' },
    { id: 'delay', label: 'Most days it can be late', min: 1, max: 60, step: 1, value: 3 },
    { id: 'change', label: 'Busier or quieter than usual', min: -80, max: 200, step: 5, value: 0, unit: '%', help: 'A festival might be 50. A quiet month might be -20.' },
    { id: 'goal', label: 'Goal: units still left', min: 0, max: 200, step: 1, value: 0 },
  ],
  stations: [
    { id: 'shelf', label: 'On the shelf' },
    { id: 'sold', label: 'Used or sold' },
    { id: 'missed', label: 'Asked for, sold out', tone: 'lost' },
    { id: 'spare', label: 'Still there at delivery', tone: 'good' },
  ],
  clock: (t) => `Day ${Math.max(1, Math.ceil(t))}`,
  assumptions: [
    'Each coming day looks like one of your past days, picked at random.',
    'A late delivery is equally likely to be late by any number of days up to the most you set.',
    'The delivery comes before opening, after the full wait.',
  ],
  missing: ['Things that spoil or expire', 'Weekdays that are always busier', 'What it costs to hold extra stock', 'Past days when you had already sold out, which look quieter than they were'],
  verdict: (s, p) => {
    const rough = p.sold.length < 10 ? ` That rests on only ${p.sold.length} past day${p.sold.length === 1 ? '' : 's'}, so treat it as a rough guess.` : ''
    const typical = s.p50 > 0 ? `A typical delivery finds ${s.p50} still on the shelf.` : s.p50 === 0 ? 'A typical delivery comes just as the shelf is empty.' : `In a typical wait you run out, and turn away requests for ${-s.p50}.`
    return `${typical} ${s.chance >= 0.98 ? 'You could order later and hold less.' : s.chance >= 0.8 ? 'You will rarely run out.' : s.chance >= 0.4 ? 'One busy day or a late van is enough to empty the shelf.' : 'Order earlier, or find a faster supplier.'}${rough}`
  },
  simulate(p, rng, { trace }) {
    const wait = p.days + (rng.chance(p.late / 100) ? 1 + Math.floor(rng.next() * p.delay) : 0)
    const each = []
    let total = 0
    for (let day = 0; day < wait; day++) {
      const want = rng.pick(p.sold) * (1 + p.change / 100)
      const units = Math.floor(want + 1e-9) + (rng.chance(want % 1) ? 1 : 0)
      total += units
      each.push(total)
    }
    const outcome = p.shelf - total
    if (!trace) return { outcome }

    const size = Math.max(1, Math.max(p.shelf, total) / CARDS)
    const had = Math.round(p.shelf / size)
    const events = Array.from({ length: had }, (_, id) => ({ t: 0, id, at: 'shelf' }))
    let id = 0
    each.forEach((sum, day) => {
      const until = Math.round(sum / size)
      const from = id
      for (; id < until; id++) events.push({ t: day + (0.9 * (id - from + 1)) / (until - from), id, at: id < had ? 'sold' : 'missed' })
    })
    for (; id < had; id++) events.push({ t: wait, id, at: 'spare' })
    // Nothing on the shelf and nobody asking still needs something on the stage.
    if (!events.length) events.push({ t: 0, id: 0, at: 'shelf' })
    return { outcome, each: size, events, end: wait + 0.5 }
  },
  checks: [
    { name: '5 a day for 4 days uses exactly 20', params: { sold: [5], shelf: 20, days: 4, late: 0, change: 0 }, measure: (r) => r.outcome, expected: 0, tolerance: 0 },
    { name: 'Exact binomial: days of 0 or 10, 4 days, 20 in stock. Enough in 11 of 16 cases, 68.75%', params: { sold: [0, 10], shelf: 20, days: 4, late: 0, change: 0 }, runs: 8000, measure: (r) => (r.outcome >= 0 ? 100 : 0), expected: 68.75, tolerance: 1.5 },
    { name: 'Half of deliveries late by 1 to 3 days, 2 on average, at 5.5 a day: 30 - 5.5 x (4 + 0.5 x 2) = 2.5', params: { sold: [5], shelf: 30, days: 4, late: 50, delay: 3, change: 10 }, runs: 8000, measure: (r) => r.outcome, expected: 2.5, tolerance: 0.25 },
  ],
}
