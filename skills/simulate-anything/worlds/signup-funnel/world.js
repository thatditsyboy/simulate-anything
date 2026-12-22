// Onboarding funnel with uncertain rates, and lower intent among the people a shorter flow saves.
const FIGURES = 160

export default {
  id: 'signup-funnel',
  title: 'What if we cut signup steps?',
  pitch: 'Shows whether a shorter signup brings real users or just more accounts.',
  domain: 'Growth',
  author: 'thatditsyboy',
  piece: 'person',
  goal: 'goal',
  baseline: { label: 'Keep every step', params: { cut: 0 } },
  outcome: { label: 'Activated users a week', unit: 'users', better: 'higher', digits: 0 },
  params: [
    { id: 'cut', label: 'Steps to cut', min: 0, max: 6, step: 1, value: 2 },
    { id: 'intent', label: 'Intent of the extra signups', min: 0, max: 120, step: 5, value: 60, unit: '%', help: '100% means they activate as often as today’s signups. Usually they do not.' },
    { id: 'visitors', label: 'Visitors a week', min: 200, max: 20000, step: 100, value: 2000 },
    { id: 'start', label: 'Visitors who start signup', min: 1, max: 100, step: 1, value: 35, unit: '%' },
    { id: 'steps', label: 'Steps today', min: 1, max: 10, step: 1, value: 5 },
    { id: 'pass', label: 'People who get past each step', min: 40, max: 99, step: 1, value: 82, unit: '%' },
    { id: 'activate', label: 'Signups who activate today', min: 1, max: 100, step: 1, value: 45, unit: '%' },
    { id: 'evidence', label: 'Visitors your rates were measured on', min: 100, max: 100000, step: 100, value: 2000, help: 'Later steps were seen by fewer people, so they are less certain.' },
    { id: 'goal', label: 'Goal', min: 10, max: 5000, step: 5, value: 145, unit: 'activated a week' },
  ],
  stations: [
    { id: 'visit', label: 'Visit' },
    { id: 'signup', label: 'Signing up' },
    { id: 'account', label: 'Has account' },
    { id: 'active', label: 'Activated', tone: 'good' },
    { id: 'left', label: 'Left', tone: 'lost' },
  ],
  clock: (t) => ['Visiting', 'Signing up', 'Signing up', 'Trying it', 'Week over'][Math.min(4, Math.floor(t))],
  assumptions: [
    'Each step loses the same share of people, and a cut step loses nobody.',
    'People saved by the shorter flow activate at the intent rate you set.',
    'Your rates are estimates: the fewer people measured, the wider the range.',
  ],
  missing: ['Which step you cut, and what you no longer learn about the user', 'Novelty: early lifts often fade', 'Retention and revenue after activation'],
  verdict: (s, p) => {
    const cut = Math.min(p.cut, p.steps)
    const plan = cut === 0 ? 'Keeping every step' : `Cutting ${cut} step${cut > 1 ? 's' : ''}`
    const typical = Math.round(s.p50).toLocaleString('en-US')
    return `${plan} typically brings ${typical} activated users a week. ${s.chance >= 0.8 ? 'The goal looks safe.' : s.chance >= 0.4 ? 'The goal is in play. Run the experiment.' : `${cut ? 'This change' : 'Doing nothing'} is unlikely to reach the goal.`}`
  },
  simulate(p, rng, { trace }) {
    const visitors = rng.poisson(p.visitors)
    const start = rng.rate(p.start / 100, p.evidence)
    const pass = rng.rate(p.pass / 100, Math.max(1, (p.evidence * p.start) / 100))
    const activate = rng.rate(p.activate / 100, Math.max(1, ((p.evidence * p.start) / 100) * (p.pass / 100) ** p.steps))
    const cut = Math.min(p.cut, p.steps)
    const started = rng.binomial(visitors, start)
    const before = pass ** p.steps
    const usual = rng.binomial(started, before)
    const extra = before < 1 ? rng.binomial(started - usual, (pass ** (p.steps - cut) - before) / (1 - before)) : 0
    const active = rng.binomial(usual, activate) + rng.binomial(extra, Math.min(1, (activate * p.intent) / 100))
    const result = { outcome: active, visitors, started, accounts: usual + extra, end: 4 }
    if (trace) {
      const look = rng.fork()
      const n = Math.min(FIGURES, visitors)
      const each = visitors / n
      const share = (x) => Math.round(x / each)
      const fate = [share(active), share(result.accounts), share(started)]
      const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => ((a * 7919) % n) - ((b * 7919) % n))
      result.each = each
      result.events = []
      order.forEach((rank, id) => {
        const go = (t, at) => result.events.push({ t: t + 0.7 * look.next(), id, at })
        go(0, 'visit')
        if (rank >= fate[2]) return go(1, 'left')
        go(1, 'signup')
        if (rank >= fate[1]) return go(2, 'left')
        go(2, 'account')
        if (rank < fate[0]) go(3, 'active')
      })
    }
    return result
  },
  checks: [
    { name: 'Three steps at 80%: 10,000 x 50% x 0.8^3 x 50% = 1,280', params: { visitors: 10000, start: 50, steps: 3, pass: 80, cut: 0, activate: 50, evidence: 1e7 }, measure: (r) => r.outcome, expected: 1280, tolerance: 8 },
    { name: 'Cutting one step at full intent: 10,000 x 50% x 0.8^2 x 50% = 1,600', params: { visitors: 10000, start: 50, steps: 3, pass: 80, cut: 1, activate: 50, intent: 100, evidence: 1e7 }, measure: (r) => r.outcome, expected: 1600, tolerance: 8 },
  ],
}
