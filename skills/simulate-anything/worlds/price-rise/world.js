// Break-even for a price rise, with an honest range for how many customers leave.
const FIGURES = 200

export default {
  id: 'price-rise',
  title: 'Can we raise the price?',
  pitch: 'Shows how many customers you can lose before a price rise costs you money.',
  domain: 'Pricing',
  author: 'thatditsyboy',
  piece: 'person',
  goal: 'goal',
  lever: { param: 'high', direction: -1, say: (v) => `keep the worst-case loss to ${v}% of customers` },
  outcome: { label: 'Change in monthly profit', unit: '%', better: 'higher', digits: 1 },
  params: [
    { id: 'rise', label: 'Price rise', min: 1, max: 100, step: 1, value: 15, unit: '%' },
    { id: 'low', label: 'Extra customers lost, best case', min: 0, max: 60, step: 1, value: 4, unit: '%', help: 'On top of the customers you lose anyway.' },
    { id: 'high', label: 'Extra customers lost, worst case', min: 0, max: 80, step: 1, value: 24, unit: '%' },
    { id: 'margin', label: 'Kept from each sale today', min: 5, max: 100, step: 1, value: 80, unit: '%', help: 'Price minus the cost of serving one more customer.' },
    { id: 'customers', label: 'Paying customers', min: 20, max: 20000, step: 10, value: 800 },
    { id: 'goal', label: 'Goal: profit change of at least', min: -20, max: 50, step: 1, value: 0, unit: '%' },
  ],
  stations: [
    { id: 'today', label: 'Customers today' },
    { id: 'told', label: 'See the new price', tone: 'wait' },
    { id: 'stay', label: 'Stay', tone: 'good' },
    { id: 'gone', label: 'Leave', tone: 'lost' },
  ],
  clock: (t) => ['Before the change', 'New price announced', 'Customers decide', 'After the change'][Math.min(3, Math.floor(t))],
  assumptions: [
    'The real loss is equally likely to be anywhere between your best and worst case.',
    'Every customer pays the same price and costs the same to serve.',
    'Costs that do not change with the number of customers are left alone.',
  ],
  missing: ['New customers put off by the higher price', 'Customers who move to a cheaper plan', 'Rivals reacting, and what the change does to trust'],
  verdict: (s, p) => {
    const limit = (100 * p.rise) / (p.rise + p.margin)
    return `Break-even is losing ${limit.toFixed(0)}% of customers. ${s.chance >= 0.8 ? 'Your range mostly stays under what the goal allows.' : s.chance >= 0.4 ? 'Your range covers both sides of the goal, so test on a small group first.' : 'Most of your range misses the goal.'}`
  },
  simulate(p, rng, { trace }) {
    const [low, high] = [Math.min(p.low, p.high), Math.max(p.low, p.high)]
    const loss = (low + (high - low) * rng.next()) / 100
    const lost = rng.binomial(p.customers, loss)
    const stay = p.customers - lost
    const outcome = 100 * ((stay * (p.margin + p.rise)) / (p.customers * p.margin) - 1)
    const result = { outcome, lost, end: 4 }
    if (trace) {
      const look = rng.fork()
      const n = Math.min(FIGURES, p.customers)
      const gone = Math.round((lost * n) / p.customers)
      result.each = p.customers / n
      result.events = []
      for (let id = 0; id < n; id++) {
        result.events.push({ t: 0, id, at: 'today' }, { t: 1 + 0.8 * look.next(), id, at: 'told' }, { t: 2 + 1.4 * look.next(), id, at: id < gone ? 'gone' : 'stay' })
      }
    }
    return result
  },
  checks: [
    { name: 'Break-even formula: +10% price at 80% margin allows 10 / (10 + 80) = 11.1% loss, so profit change is 0', params: { rise: 10, margin: 80, low: 100 / 9, high: 100 / 9, customers: 9000 }, measure: (r) => r.outcome, expected: 0, tolerance: 0.1 },
    { name: 'Loss anywhere from 0% to 22.2%, break-even 11.1%: half of runs gain', params: { rise: 10, margin: 80, low: 0, high: 200 / 9, customers: 20000 }, runs: 3000, measure: (r) => (r.outcome >= 0 ? 100 : 0), expected: 50, tolerance: 3 },
  ],
}
