// A job search race: weekly luck in getting hired against savings that shrink every week.
const LONGEST = 156
const ROOM = 52
const WEEKS_A_MONTH = 52 / 12

export default {
  id: 'savings',
  title: 'Will my savings last until I find work?',
  pitch: 'Races your savings against your job search, using your own replies so far.',
  domain: 'Everyday life',
  author: 'thatditsyboy',
  piece: 'card',
  goal: 'goal',
  lever: { param: 'cut', direction: 1, say: (v) => `cut spending by ${v}%` },
  outcome: { label: 'Weeks of money left when pay starts', unit: 'weeks', better: 'higher', digits: 0, cap: ROOM },
  params: [
    { id: 'savings', label: 'Savings you can use', type: 'amount', min: 0, max: 1e10, step: 1, value: 9000, help: 'Any currency. Use the same one everywhere.' },
    { id: 'spend', label: 'Spending each month', type: 'amount', min: 1, max: 1e9, step: 1, value: 2400, help: 'Rent, food, bills, loans, everything.' },
    { id: 'income', label: 'Money still coming in each month', type: 'amount', min: 0, max: 1e9, step: 1, value: 0, help: 'Benefits, a partner’s pay, side work.' },
    { id: 'cut', label: 'Cut spending by', min: 0, max: 70, step: 1, value: 0, unit: '%' },
    { id: 'apply', label: 'Applications each week', min: 1, max: 60, step: 1, value: 8 },
    { id: 'sent', label: 'Applications sent so far', min: 0, max: 1000, step: 1, value: 40 },
    { id: 'heard', label: 'Interviews those led to', min: 0, max: 200, step: 1, value: 3 },
    { id: 'offer', label: 'Interviews that end in an offer', min: 1, max: 100, step: 1, value: 20, unit: '%' },
    { id: 'wait', label: 'Weeks from applying to first pay', min: 1, max: 40, step: 1, value: 8, help: 'Interviews, notice and the first pay day.' },
    { id: 'shock', label: 'Chance of a surprise bill each month', min: 0, max: 90, step: 5, value: 20, unit: '%' },
    { id: 'bill', label: 'A typical surprise bill', type: 'amount', min: 0, max: 1e9, step: 1, value: 400 },
    { id: 'goal', label: 'Goal: weeks of money to spare', min: 0, max: 26, step: 1, value: 0, unit: 'weeks' },
  ],
  stations: [
    { id: 'left', label: 'Weeks covered' },
    { id: 'lived', label: 'Weeks paid' },
    { id: 'bills', label: 'Lost to surprises', tone: 'lost' },
    { id: 'short', label: 'Not covered', tone: 'wait' },
    { id: 'spare', label: 'Left over', tone: 'good' },
  ],
  clock: (t) => `Week ${Math.max(1, Math.ceil(t))}`,
  assumptions: [
    'Each application has the same chance, based on your replies so far plus a light starting guess of 1 interview in 20.',
    'You keep applying at the same pace and take the first offer.',
    'Surprise bills come at random, some small and some large.',
  ],
  missing: ['Borrowing, selling things or help from family', 'Benefits that start late or run out', 'Tax, interest and prices going up', 'A job market that gets better or worse'],
  verdict: (s) => {
    const weeks = Math.abs(s.p50)
    const w = weeks === 1 ? 'week' : 'weeks'
    const typical = s.p50 > ROOM ? 'In a typical run your money outlasts the search by more than a year.' : s.p50 === 0 ? 'In a typical run, pay starts just as the money runs out.' : s.p50 > 0 ? `In a typical run, pay starts with ${weeks} ${w} of money left.` : `In a typical run, money runs out ${weeks} ${w} before pay starts.`
    return `${typical} ${s.chance >= 0.8 ? 'You have some room to be choosy.' : s.chance >= 0.4 ? 'It could go either way, and small changes made early count the most.' : 'It is worth lining up support or short-term work now, before you need it.'}`
  },
  simulate(p, rng, { trace }) {
    const heard = Math.min(p.heard, p.sent)
    const a = rng.gamma(heard + 1)
    const reply = a / (a + rng.gamma(p.sent - heard + 19))
    const weekly = 1 - (1 - (reply * p.offer) / 100) ** p.apply
    let pay = 1
    while (pay < LONGEST && !rng.chance(weekly)) pay++
    pay += p.wait

    const burn = (p.spend * (1 - p.cut / 100) - p.income) / WEEKS_A_MONTH
    const surprise = 1 - (1 - p.shock / 100) ** (1 / WEEKS_A_MONTH)
    const covers = (money) => (money < 0 ? 0 : burn > 0 ? Math.min(ROOM + 1 + LONGEST, Math.floor(money / burn + 1e-9)) : ROOM + 1)
    let money = p.savings
    let out = 0
    let cards = covers(money)
    const deck = trace ? Array.from({ length: cards }, (_, id) => id) : null
    let nextId = cards
    const events = trace ? deck.map((id) => ({ t: 0, id, at: 'left' })) : null
    for (let week = 1; week <= pay && !out; week++) {
      const hit = rng.chance(surprise)
      const cost = rng.exponential(p.bill)
      money -= burn + (hit ? cost : 0)
      if (money < -1e-6) out = week
      if (!trace) continue
      if (!out || deck.length) events.push({ t: week - 0.5, id: deck.length ? deck.pop() : nextId++, at: 'lived' })
      for (const now = out ? 0 : covers(money); deck.length > now;) events.push({ t: week - 0.2, id: deck.pop(), at: 'bills' })
    }
    // Weeks from the first one that cannot be paid in full until the first pay.
    const short = out ? pay - out + 1 : 0
    if (trace) {
      for (let k = 0; k < short; k++) events.push({ t: out + k - 0.5, id: nextId++, at: 'short' })
      for (const id of deck) events.push({ t: pay, id, at: 'spare' })
    }
    cards = covers(money)
    return { outcome: out ? -short : Math.min(ROOM + 1, cards), pay, events, end: pay }
  },
  checks: [
    { name: 'One application a week with a 5% chance takes 1 / 0.05 = 20 weeks on average. With 8 weeks to first pay, 28', params: { sent: 1e8, heard: 1e7, offer: 50, apply: 1, wait: 8 }, runs: 6000, measure: (r) => r.pay, expected: 28, tolerance: 1 },
    { name: 'Hired in week 1, paid in week 11: 5,200 at 100 a week leaves 41 weeks', params: { savings: 5200, spend: 433.33, income: 0, cut: 0, shock: 0, sent: 1e9, heard: 1e9, offer: 100, apply: 1, wait: 10 }, measure: (r) => r.outcome, expected: 41, tolerance: 0 },
    { name: 'Money for 5 weeks and pay in week 11 leaves weeks 6 to 11 uncovered: 6 short', params: { savings: 500, spend: 433.33, income: 0, cut: 0, shock: 0, sent: 1e9, heard: 1e9, offer: 100, apply: 1, wait: 10 }, measure: (r) => r.outcome, expected: -6, tolerance: 0 },
  ],
}
