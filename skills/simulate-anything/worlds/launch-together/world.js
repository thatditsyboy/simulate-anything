// A launch is as late as its last team.
export default {
  id: 'launch-together',
  title: 'Will every team be ready to launch?',
  pitch: 'Shows why five teams that are each “on track” can still miss the date.',
  domain: 'Programs',
  author: 'thatditsyboy',
  piece: 'person',
  goal: 'slip',
  lever: { param: 'ready', direction: 1, say: (v) => `get each team to ${v}% sure of its date` },
  outcome: { label: 'Weeks the launch slips', unit: 'weeks', better: 'lower', digits: 1, floor: 0 },
  params: [
    { id: 'teams', label: 'Teams that must all be ready', min: 1, max: 30, step: 1, value: 5 },
    { id: 'ready', label: 'Chance each team hits its date', min: 10, max: 99, step: 1, value: 85, unit: '%' },
    { id: 'late', label: 'How late a late team usually is', min: 0.5, max: 12, step: 0.5, value: 2, unit: 'weeks' },
    { id: 'shared', label: 'Chance something delays everyone', min: 0, max: 80, step: 5, value: 10, unit: '%', help: 'For example a shared service, a legal review or an outage.' },
    { id: 'slip', label: 'Slip you can live with', min: 0, max: 12, step: 0.5, value: 0, unit: 'weeks' },
  ],
  stations: [
    { id: 'work', label: 'Working' },
    { id: 'late', label: 'Running late', tone: 'wait' },
    { id: 'ready', label: 'Ready and waiting' },
    { id: 'launch', label: 'Launched', tone: 'good' },
  ],
  clock: (t) => (t < 4 ? `${4 - Math.floor(t)} week${4 - Math.floor(t) === 1 ? '' : 's'} to launch` : t < 4.05 ? 'Launch day' : `${(t - 4).toFixed(1)} weeks late`),
  assumptions: [
    'Apart from a shared delay, teams are late independently of each other.',
    'A late team is usually a little late and sometimes very late (exponential).',
    'Nothing launches until the last team is ready.',
  ],
  missing: ['Teams that wait for another team before they can start', 'Launching with some parts switched off', 'Teams that finish early'],
  verdict: (s, p) => {
    const all = 100 * (p.ready / 100) ** p.teams * (1 - p.shared / 100)
    return `Each team is ${p.ready}% sure, but all ${p.teams} are ready on the day only ${all.toFixed(0)}% of the time. ${s.p85 > 0 ? `Plan for a slip of up to ${s.p85.toFixed(1)} weeks.` : 'A slip is unlikely.'}`
  },
  simulate(p, rng, { trace }) {
    const everyone = rng.chance(p.shared / 100) ? rng.exponential(p.late) : 0
    const slips = Array.from({ length: p.teams }, () => everyone + (rng.chance(p.ready / 100) ? 0 : rng.exponential(p.late)))
    const outcome = slips.reduce((a, b) => Math.max(a, b), 0)
    const result = { outcome, end: 4 + outcome + 0.6 }
    if (trace) {
      const look = rng.fork()
      result.events = slips.flatMap((slip, id) => [
        { t: 0, id, at: 'work' },
        ...(slip > 0 ? [{ t: 4, id, at: 'late' }, { t: 4 + slip, id, at: 'ready' }] : [{ t: 2 + 1.9 * look.next(), id, at: 'ready' }]),
        { t: 4 + outcome + 0.3, id, at: 'launch' },
      ])
    }
    return result
  },
  checks: [
    { name: 'Five teams at 85%: all on time 0.85^5 = 44.4% of the time', params: { teams: 5, ready: 85, shared: 0 }, runs: 6000, measure: (r) => (r.outcome === 0 ? 100 : 0), expected: 44.37, tolerance: 2 },
    { name: 'Longest of three exponential delays: 2 x (1 + 1/2 + 1/3) = 3.67 weeks', params: { teams: 3, ready: 0, late: 2, shared: 0 }, runs: 6000, measure: (r) => r.outcome, expected: 3.667, tolerance: 0.1 },
  ],
}
