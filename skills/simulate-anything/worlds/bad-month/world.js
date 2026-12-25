// Uneven pay against steady bills: how many months in a row can be paid in full.
const LONGEST = 24

export default {
  id: 'bad-month',
  title: 'Can I cover rent when my pay goes up and down?',
  pitch: 'For freelancers, drivers and seasonal workers: how big a cushion you need.',
  domain: 'Everyday life',
  author: 'thatditsyboy',
  piece: 'card',
  goal: 'goal',
  lever: { param: 'saved', direction: 1, say: (v) => `start with ${v.toLocaleString('en-US')} set aside` },
  outcome: { label: 'Months paid in full before one falls short', unit: 'months', better: 'higher', digits: 0, floor: 0, cap: LONGEST },
  params: [
    { id: 'pay', label: 'What you earned in each past month', type: 'list', of: 'months', value: [2600, 1900, 3100, 1400, 2800, 2200], help: 'After tax and work costs, zeros included. Any currency. Put a space between months.' },
    { id: 'bills', label: 'Rent, food and bills each month', type: 'amount', min: 0, max: 1e9, step: 1, value: 2250 },
    { id: 'cut', label: 'Cut those by', min: 0, max: 70, step: 1, value: 0, unit: '%' },
    { id: 'saved', label: 'Money set aside now', type: 'amount', min: 0, max: 1e10, step: 1, value: 1500 },
    { id: 'shock', label: 'Chance of a surprise bill each month', min: 0, max: 90, step: 5, value: 20, unit: '%' },
    { id: 'bill', label: 'A typical surprise bill', type: 'amount', min: 0, max: 1e9, step: 1, value: 300 },
    { id: 'goal', label: 'Goal: months in a row', min: 1, max: LONGEST, step: 1, value: 12, unit: 'months' },
  ],
  stations: [
    { id: 'ahead', label: 'Months ahead' },
    { id: 'paid', label: 'Paid from earnings', tone: 'good' },
    { id: 'dipped', label: 'Paid from savings', tone: 'wait' },
    { id: 'short', label: 'Could not be paid', tone: 'lost' },
  ],
  clock: (t) => `Month ${Math.min(LONGEST, Math.floor(t) + 1)}`,
  assumptions: [
    'Each coming month looks like one of your past months, picked at random.',
    'Pay arrives before that month’s bills are due, and whatever is left over is saved.',
    'Surprise bills come at random, some small and some large.',
  ],
  missing: ['Bad months that come in a row, such as a slow season', 'Borrowing, benefits or help from family', 'Late payers and tax bills', 'Prices going up'],
  verdict: (s, p) => {
    const rough = p.pay.length < 6 ? ` That rests on only ${p.pay.length} past month${p.pay.length === 1 ? '' : 's'}, so treat it as a rough guess.` : ''
    const typical = s.p50 > LONGEST ? 'In a typical run every bill is paid for two years.' : s.p50 === 0 ? 'In a typical run the very first month falls short.' : `In a typical run you pay ${s.p50} month${s.p50 === 1 ? '' : 's'} in full, and the next one falls short.`
    const [earn, need] = [p.pay.reduce((a, b) => a + b, 0) / p.pay.length, p.bills * (1 - p.cut / 100) + (p.shock / 100) * p.bill]
    return `${typical} ${earn < need ? 'Your average month does not cover your average bills, so a cushion only buys time.' : s.chance >= 0.85 ? 'Your cushion can take a bad month.' : 'You earn enough on average. It is the timing that hurts, and a bigger cushion helps with that.'}${rough}`
  },
  simulate(p, rng, { trace }) {
    const bills = p.bills * (1 - p.cut / 100)
    let money = p.saved
    let months = 0
    let short = false
    const events = trace ? Array.from({ length: LONGEST }, (_, id) => ({ t: 0, id, at: 'ahead' })) : null
    while (months < LONGEST && !short) {
      const pay = rng.pick(p.pay)
      const hit = rng.chance(p.shock / 100)
      const cost = bills + (hit ? rng.exponential(p.bill) : 0)
      money += pay - cost
      short = money < -1e-6
      if (trace) events.push({ t: months + 0.6, id: months, at: short ? 'short' : pay >= cost ? 'paid' : 'dipped' })
      if (!short) months++
    }
    return { outcome: short ? months : LONGEST + 1, events, end: months + 1 }
  },
  checks: [
    { name: 'Earning 100 a month against bills of 200, with 1,000 saved, pays exactly 10 months', params: { pay: [100], bills: 200, cut: 0, saved: 1000, shock: 0 }, measure: (r) => r.outcome, expected: 10, tolerance: 0 },
    { name: 'Gambler’s ruin: up or down 100 a month from 500. Still paying after 24 months in 77.0% of runs', params: { pay: [0, 200], bills: 100, cut: 0, saved: 500, shock: 0 }, runs: 8000, measure: (r) => (r.outcome > LONGEST ? 100 : 0), expected: 77.05, tolerance: 1.5 },
  ],
}
