// Turnout for an event: who says yes, who comes, and a swing that moves the whole crowd together.
const FIGURES = 200

export default {
  id: 'invites',
  title: 'How many people should I invite?',
  pitch: 'For weddings, meetups and free events: fill the room without running out of seats.',
  domain: 'Everyday life',
  author: 'thatditsyboy',
  piece: 'person',
  goal: 'seats',
  lever: { param: 'invited', direction: -1, say: (v) => `invite ${v}` },
  outcome: { label: 'People who come', unit: 'people', better: 'lower', digits: 0, floor: 0 },
  params: [
    { id: 'invited', label: 'People invited', min: 1, max: 2000, step: 1, value: 120 },
    { id: 'yes', label: 'Say yes', min: 1, max: 100, step: 1, value: 70, unit: '%' },
    { id: 'show', label: 'Of those, really come', min: 1, max: 100, step: 1, value: 72, unit: '%', help: 'Free events often lose 25% to 50% of people who said yes. Use your own past events if you can.' },
    { id: 'extra', label: 'Bring one more person', min: 0, max: 100, step: 1, value: 10, unit: '%' },
    { id: 'swing', label: 'How much turnout swings', min: 0, max: 30, step: 1, value: 8, unit: '% points', help: 'Rain, traffic or a big match moves everyone together. Use 0 for none.' },
    { id: 'seats', label: 'Seats or meals you have', min: 1, max: 3000, step: 1, value: 72 },
  ],
  stations: [
    { id: 'invited', label: 'Invited' },
    { id: 'yes', label: 'Said yes' },
    { id: 'came', label: 'Has a seat', tone: 'good' },
    { id: 'over', label: 'No seat left', tone: 'wait' },
    { id: 'home', label: 'Not coming', tone: 'lost' },
  ],
  clock: (t) => ['Invites out', 'Replies come in', 'The day itself', 'Everyone is here'][Math.min(3, Math.floor(t))],
  assumptions: [
    'Each person decides on their own, except for the swing, which moves everyone together.',
    'Nobody comes without saying yes, unless a guest brings them.',
    'A guest brings one more person at most.',
  ],
  missing: ['Families who come or stay away as a group', 'Reminders, which can lift turnout', 'People who arrive late or leave early'],
  verdict: (s, p) => {
    const empty = p.seats - s.p10
    return `Expect ${s.p10} to ${s.p90} people. ${s.chance >= 0.85 ? `Everyone should fit${empty > p.seats * 0.3 ? `, but up to ${empty} places could stay empty` : ''}.` : s.chance >= 0.5 ? 'You will probably fit everyone. Have a plan for a few extra.' : 'You will probably run out of places.'}`
  },
  simulate(p, rng, { trace }) {
    const mean = p.show / 100
    // The Beta distribution with this mean and spread. A spread too wide for the mean is held at the widest one.
    const show = p.swing > 0 ? rng.rate(mean, Math.max(0.5, (mean * (1 - mean)) / (p.swing / 100) ** 2 - 1)) : mean
    const yes = rng.binomial(p.invited, p.yes / 100)
    const came = rng.binomial(yes, show)
    const extra = rng.binomial(came, p.extra / 100)
    const outcome = came + extra
    const result = { outcome, end: 3.5 }
    if (trace) {
      const look = rng.fork()
      const each = Math.max(1, p.invited / FIGURES)
      const share = (x) => Math.round(x / each)
      const [n, nYes, nCame, nSeats] = [p.invited, yes, came, p.seats].map(share)
      result.each = each
      result.events = []
      const go = (t, id, at, flag) => result.events.push({ t, id, at, ...(flag && { flag }) })
      for (let id = 0; id < n; id++) {
        go(0, id, 'invited')
        go(1 + 0.8 * look.next(), id, id < nYes ? 'yes' : 'home')
        if (id < nYes) go(2 + 0.8 * (id < nCame ? id / nCame : look.next()), id, id >= nCame ? 'home' : id < nSeats ? 'came' : 'over')
      }
      for (let k = 0; k < share(extra); k++) go(2.85 + 0.3 * look.next(), n + k, nCame + k < nSeats ? 'came' : 'over', true)
    }
    return result
  },
  checks: [
    { name: '1,000 invited, half say yes, 80% come, 1 in 4 brings someone: 1,000 x 0.5 x 0.8 x 1.25 = 500', params: { invited: 1000, yes: 50, show: 80, extra: 25, swing: 0 }, runs: 2000, measure: (r) => r.outcome, expected: 500, tolerance: 2 },
    { name: 'Exact binomial: 100 yeses at 90% fit into 92 seats 79.4% of the time', params: { invited: 100, yes: 100, show: 90, extra: 0, swing: 0, seats: 92 }, runs: 8000, measure: (r) => (r.outcome <= 92 ? 100 : 0), expected: 79.4, tolerance: 1.5 },
  ],
}
