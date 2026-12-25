// One trip, minute by minute: walk, wait, ride, perhaps get stuck, walk again.
const CARDS = 200

export default {
  id: 'leave-by',
  title: 'When should I leave to arrive on time?',
  pitch: 'For a train, an exam or an early shift: how early is early enough.',
  domain: 'Everyday life',
  author: 'thatditsyboy',
  piece: 'card',
  goal: 'goal',
  lever: { param: 'ahead', direction: 1, say: (v) => `leave ${v} minutes before you must be there` },
  outcome: { label: 'Minutes to spare when you arrive', unit: 'minutes', better: 'higher', digits: 0 },
  params: [
    { id: 'ahead', label: 'Leave this long before you must be there', min: 1, max: 480, step: 1, value: 58, unit: 'minutes' },
    { id: 'walk', label: 'Getting to the stop', min: 0, max: 120, step: 1, value: 8, unit: 'minutes' },
    { id: 'every', label: 'A bus or train comes every', min: 0, max: 120, step: 1, value: 12, unit: 'minutes', help: 'Use 0 if you drive, cycle or walk all the way.' },
    { id: 'skip', label: 'Buses that never come or are too full', min: 0, max: 80, step: 1, value: 8, unit: '%' },
    { id: 'ride', label: 'The ride, on an average day', min: 0, max: 300, step: 1, value: 30, unit: 'minutes' },
    { id: 'vary', label: 'How much the ride differs from day to day', min: 0, max: 100, step: 5, value: 15, unit: '%', help: '0% means it always takes the same time. Busy roads are often 20% or more.' },
    { id: 'jam', label: 'Chance of something going badly wrong', min: 0, max: 90, step: 1, value: 10, unit: '%', help: 'An accident, a breakdown, a flooded road.' },
    { id: 'stuck', label: 'Time that usually costs', min: 0, max: 180, step: 1, value: 20, unit: 'minutes' },
    { id: 'last', label: 'From getting off to being in place', min: 0, max: 120, step: 1, value: 5, unit: 'minutes', help: 'The last walk, security, stairs, finding the room.' },
    { id: 'goal', label: 'Goal: minutes to spare', min: 0, max: 120, step: 1, value: 0, unit: 'minutes' },
  ],
  stations: [
    { id: 'have', label: 'Minutes you have' },
    { id: 'move', label: 'On the move' },
    { id: 'wait', label: 'Waiting or stuck', tone: 'wait' },
    { id: 'late', label: 'Minutes late', tone: 'lost' },
    { id: 'spare', label: 'To spare', tone: 'good' },
  ],
  clock: (t) => `${Math.floor(t)} min after leaving`,
  assumptions: [
    'You reach the stop at a random moment, without looking at a timetable.',
    'Each bus runs or fails on its own, whatever happened to the one before.',
    'The ride and the last walk do not depend on when you leave.',
  ],
  missing: ['Rush hour, which can make leaving earlier slower or faster', 'A missed connection between two buses or trains', 'Live updates that let you change route', 'Weather'],
  verdict: (s) => {
    const m = Math.abs(s.p50)
    const typical = s.p50 === 0 ? 'On a typical day you arrive just in time.' : `On a typical day you arrive ${m} minute${m === 1 ? '' : 's'} ${s.p50 > 0 ? 'early' : 'late'}.`
    return `${typical} ${s.p10 < 0 ? `On the worst day in ten you are at least ${-s.p10} minute${s.p10 === -1 ? '' : 's'} late.` : 'Even the worst day in ten gets you there on time.'}`
  },
  simulate(p, rng, { trace }) {
    let wait = p.every * rng.next()
    for (let k = 0; k < 50 && rng.chance(p.skip / 100); k++) wait += p.every
    const spread = p.vary / 100
    const swing = spread > 0 ? rng.gamma(1 / spread ** 2) * spread ** 2 : 1
    const ride = p.ride * swing
    const stuck = rng.chance(p.jam / 100) ? rng.exponential(p.stuck) : 0
    const total = p.walk + wait + ride + stuck + p.last
    const outcome = Math.floor(p.ahead - total + 1e-9)
    if (!trace) return { outcome, wait, total }

    // Each card is a minute. It moves when that minute is used up.
    const spent = p.ahead - outcome
    const each = Math.max(1, Math.max(p.ahead, spent) / CARDS)
    const have = Math.round(p.ahead / each)
    const used = Math.round(spent / each)
    const legs = [[p.walk, 'move'], [wait, 'wait'], [ride, 'move'], [stuck, 'wait'], [Infinity, 'move']]
    const where = (t) => legs.find(([length]) => (t -= length) < 0)[1]
    const events = Array.from({ length: have }, (_, id) => ({ t: 0, id, at: 'have' }))
    for (let k = 0; k < used; k++) {
      const t = (k + 0.5) * each
      events.push({ t, id: k, at: k < have ? where(t) : 'late' })
    }
    for (let id = used; id < have; id++) events.push({ t: spent, id, at: 'spare' })
    return { outcome, wait, total, each, events, end: spent + 1 }
  },
  checks: [
    { name: 'A bus every 10 minutes with 1 in 5 missing: 10 / 2 + 10 x 0.2 / 0.8 = 7.5 minutes of waiting on average', params: { every: 10, skip: 20 }, runs: 8000, measure: (r) => r.wait, expected: 7.5, tolerance: 0.2 },
    { name: '15 minutes of slack and a bus every 20: on time in 15 / 20 = 75% of trips', params: { ahead: 40, walk: 5, every: 20, skip: 0, ride: 15, vary: 0, jam: 0, last: 5 }, runs: 8000, measure: (r) => (r.outcome >= 0 ? 100 : 0), expected: 75, tolerance: 1.5 },
    { name: 'Averages add up: 10 + 6 + 30 + 0.5 x 20 + 4 = 60 minutes', params: { walk: 10, every: 12, skip: 0, ride: 30, vary: 40, jam: 50, stuck: 20, last: 4 }, runs: 8000, measure: (r) => r.total, expected: 60, tolerance: 0.8 },
  ],
}
