// Onboarding funnel with uncertain rates, and lower intent among the people a shorter flow saves.
const FIGURES = 160

/** Activation among people who would have signed up anyway, once the cut steps are gone. */
const keep = (activate, p, cut) => (cut ? Math.max(0, activate - p.lost / 100) : activate)

/** The result if every rate is exactly as entered, never rounded. Runs vary the rates, so they can
 *  land on the other side of a close call. `need` is the activation rate, among people who would
 *  have signed up anyway, at which the shorter flow brings exactly as many activated users as today. */
const asEntered = (p) => {
  const cut = Math.min(p.cut, p.steps)
  const started = (p.visitors * p.start) / 100
  const usual = started * (p.pass / 100) ** p.steps
  const extra = started * (p.pass / 100) ** (p.steps - cut) - usual
  const today = p.activate / 100
  const kept = keep(today, p, cut)
  const intent = p.intent / 100
  const active = usual * kept + extra * Math.min(1, kept * intent)
  let need = (usual * today) / (usual + extra * intent)
  // Above 100% intent the extra signups can reach full activation before the others do.
  if (need * intent > 1) need = (usual * today - extra) / usual
  return { cut, kept, need, active }
}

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
    { id: 'intent', label: 'Intent of the extra signups', min: 0, max: 120, step: 5, value: 60, unit: '%', help: '100% means they activate as often as people who would have signed up anyway. Usually they do not.' },
    { id: 'lost', label: 'Activation lost without those steps', min: 0, max: 100, step: 1, value: 0, unit: 'points', help: 'A step can teach people something. If 45% activate today and 40% would without it, that is 5 points.' },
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
    'People who would have signed up anyway activate as often as today, minus the points you set as lost.',
    'People saved by the shorter flow activate at the intent rate you set, compared with that group.',
    'Your rates are estimates: the fewer people measured, the wider the range.',
  ],
  missing: ['Which step you cut, and what you no longer learn about the user', 'Novelty: early lifts often fade', 'Retention and revenue after activation'],
  verdict: (s, p) => {
    const { cut, kept, need } = asEntered(p)
    const plan = cut === 0 ? 'Keeping every step' : `Cutting ${cut} step${cut > 1 ? 's' : ''}`
    const typical = Math.round(s.p50).toLocaleString('en-US')
    // The rate shown is rounded up, so 44.44% reads 44.5%. The comparison uses the unrounded rates.
    const least = Math.ceil(need * 1000 - 1e-6) / 10
    const gap = kept - need
    const enough = Math.abs(gap) < 1e-9 ? 'just matches' : gap > 0 ? 'is enough' : 'is not enough'
    const even = cut ? ` To match today, at least ${least}% of the people who would have signed up anyway must still activate: your ${Math.round(kept * 100)}% ${enough}, if your rates are exactly right.` : ''
    return `${plan} typically brings ${typical} activated users a week. ${s.chance >= 0.8 ? 'The goal looks safe.' : s.chance >= 0.4 ? 'The goal is in play. Run the experiment.' : `${cut ? 'This change' : 'Doing nothing'} is unlikely to reach the goal.`}${even}`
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
    const kept = keep(activate, p, cut)
    const active = rng.binomial(usual, kept) + rng.binomial(extra, Math.min(1, (kept * p.intent) / 100))
    const result = { outcome: active, visitors, started, accounts: usual + extra, end: 4, asEntered: asEntered(p) }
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
    // From mark-timeless: 250 people start, 160 would sign up anyway, and cutting a step adds 40.
    { name: 'Nothing lost, times 100: 16,000 x 50% + 4,000 x 25% = 9,000', params: { visitors: 50000, start: 50, steps: 2, pass: 80, cut: 1, activate: 50, intent: 50, lost: 0, evidence: 1e7 }, measure: (r) => r.outcome, expected: 9000, tolerance: 30 },
    { name: 'The step taught something, times 100: 16,000 x 40% + 4,000 x 20% = 7,200', params: { visitors: 50000, start: 50, steps: 2, pass: 80, cut: 1, activate: 50, intent: 50, lost: 10, evidence: 1e7 }, measure: (r) => r.outcome, expected: 7200, tolerance: 30 },
    { name: 'At break-even the runs match today, times 100: 20,000 x 40% = 16,000 x 50% = 8,000', params: { visitors: 50000, start: 50, steps: 2, pass: 80, cut: 1, activate: 50, intent: 100, lost: 10, evidence: 1e7 }, measure: (r) => r.outcome, expected: 8000, tolerance: 30 },
    { name: 'Break-even at half intent: 80 / (160 + 40 x 50%) = 44.44%', params: { visitors: 500, start: 50, steps: 2, pass: 80, cut: 1, activate: 50, intent: 50 }, measure: (r) => 100 * r.asEntered.need, expected: 400 / 9, tolerance: 1e-6 },
    { name: 'Break-even when the extra signups never activate: 80 / 160 = 50%', params: { visitors: 500, start: 50, steps: 2, pass: 80, cut: 1, activate: 50, intent: 0 }, measure: (r) => 100 * r.asEntered.need, expected: 50, tolerance: 1e-6 },
    { name: 'Break-even when both groups activate equally: 80 / 200 = 40%', params: { visitors: 500, start: 50, steps: 2, pass: 80, cut: 1, activate: 50, intent: 100 }, measure: (r) => 100 * r.asEntered.need, expected: 40, tolerance: 1e-6 },
    { name: 'Not rounded: 44.4% gives 180 x 44.4% = 79.92, just under 80', params: { visitors: 500, start: 50, steps: 2, pass: 80, cut: 1, activate: 50, intent: 50, lost: 5.6 }, measure: (r) => r.asEntered.active, expected: 79.92, tolerance: 1e-6 },
    { name: 'Not rounded: 44.5% gives 180 x 44.5% = 80.10, just over 80', params: { visitors: 500, start: 50, steps: 2, pass: 80, cut: 1, activate: 50, intent: 50, lost: 5.5 }, measure: (r) => r.asEntered.active, expected: 80.1, tolerance: 1e-6 },
  ],
}
