// Monte Carlo delivery forecast: replay the team's own past weeks until the backlog is empty.
const HORIZON = 156

export default {
  id: 'ship-date',
  title: 'When will we really ship?',
  pitch: 'Replays your own past weeks a thousand times to forecast a date.',
  domain: 'Delivery',
  author: 'thatditsyboy',
  piece: 'card',
  goal: 'deadline',
  lever: { param: 'backlog', direction: -1, say: (v, p) => `cut ${p.backlog - v} item${p.backlog - v === 1 ? '' : 's'}` },
  outcome: { label: 'Weeks to finish', unit: 'weeks', better: 'lower', digits: 0, cap: HORIZON },
  params: [
    { id: 'backlog', label: 'Items left', min: 1, max: 3000, step: 1, value: 40 },
    { id: 'history', label: 'Items finished in each past week', type: 'list', of: 'weeks', value: [5, 3, 6, 2, 7, 4, 5, 0, 6, 4], help: 'Real counts, zeros included. Eight or more weeks is better.' },
    { id: 'growth', label: 'Finished items that uncover another', min: 0, max: 95, step: 1, value: 15, unit: '%', help: 'Or new items added for every 100 finished.' },
    { id: 'focus', label: 'Team time on this project', min: 10, max: 150, step: 5, value: 100, unit: '%', help: '100% is the same focus as in the past weeks.' },
    { id: 'deadline', label: 'Promised date', min: 1, max: 156, step: 1, value: 11, unit: 'weeks' },
    { id: 'off', label: 'Weeks off before it is done', min: 0, max: 12, step: 1, value: 0, help: 'Holidays, freezes or shutdowns when nobody works on it.' },
    { id: 'start', label: 'Starting from', type: 'date', value: '', help: 'Set this to see calendar dates.' },
  ],
  stations: [
    { id: 'todo', label: 'To do' },
    { id: 'doing', label: 'This week' },
    { id: 'done', label: 'Done', tone: 'good' },
  ],
  clock: (t) => `Week ${Math.max(1, Math.ceil(t))}`,
  assumptions: [
    'The next weeks look like the past weeks you entered, drawn at random in any order.',
    'Every item counts the same, whatever its size.',
    'All the weeks off fall before the work is done.',
    'Uncovered work joins the same backlog and can uncover more work.',
  ],
  missing: ['Sick leave, and people joining or leaving', 'Blocked items and dependencies on other teams', 'Time from done to live'],
  verdict: (s, p, { dateAfter }) => {
    const day = (week) => (p.start ? ` (${dateAfter(p.start, week)})` : '')
    const date = s.p85 > HORIZON ? 'At this pace it may take more than three years.' : `85% likely by week ${s.p85}${day(s.p85)}.`
    if (p.history.length < 8) return `${date} That rests on only ${p.history.length} past week${p.history.length === 1 ? '' : 's'}, so treat it as a rough guess.`
    if (s.chance >= 0.85) return s.p85 === p.deadline ? `${date} That is a date you can defend.` : `${date} Week ${p.deadline}${day(p.deadline)} is a date you can defend.`
    return `${date} Week ${p.deadline}${day(p.deadline)} ${s.chance >= 0.5 ? 'is likelier than not, but far from safe.' : 'needs luck.'}`
  },
  simulate(p, rng, { trace }) {
    let left = p.backlog
    let carry = 0
    let week = 0
    let finished = 0
    let nextId = p.backlog
    const events = trace ? Array.from({ length: left }, (_, id) => ({ t: 0, id, at: 'todo' })) : null
    const queue = trace ? events.map((e) => e.id) : null
    while (left > 0 && week < HORIZON) {
      const capacity = (rng.pick(p.history) * p.focus) / 100 + carry
      const done = Math.min(left, Math.floor(capacity + 1e-9))
      carry = done < left ? capacity - done : 0
      const found = rng.binomial(done, p.growth / 100)
      if (trace) {
        const batch = queue.splice(0, done)
        batch.forEach((id, i) => {
          events.push({ t: week + 0.08 + (0.3 * i) / done, id, at: 'doing' })
          events.push({ t: week + 0.5 + (0.45 * i) / done, id, at: 'done' })
        })
        for (let i = 0; i < found; i++) {
          events.push({ t: week + 0.6 + 0.02 * i, id: nextId, at: 'todo', flag: true })
          queue.push(nextId++)
        }
      }
      left += found - done
      finished += done
      week++
    }
    // The break comes first on the stage. It moves every later day by the same amount.
    if (trace) for (const e of events) if (e.t > 0) e.t += p.off
    return { outcome: left > 0 ? HORIZON + 1 : week + p.off, finished, events, end: week + p.off }
  },
  checks: [
    { name: 'Two weeks off move a steady 8-week plan to week 10', params: { backlog: 40, history: [5], growth: 0, focus: 100, off: 2 }, measure: (r) => r.outcome, expected: 10, tolerance: 0 },
    { name: 'Exact answer by convolution: 60 items are done by week 18 in 92.0% of futures', params: { backlog: 60, history: [3, 5, 2, 6, 4, 0, 5, 4, 3, 8], growth: 0, focus: 100 }, runs: 6000, measure: (r) => (r.outcome <= 18 ? 100 : 0), expected: 91.99, tolerance: 1.5 },
    { name: 'Steady team, no surprises: 40 items at 5 a week is 8 weeks', params: { backlog: 40, history: [5], growth: 0, focus: 100 }, measure: (r) => r.outcome, expected: 8, tolerance: 0 },
    { name: 'Uncovered work follows the geometric series: 40 / (1 - 0.2) = 50 items', params: { backlog: 40, history: [5], growth: 20, focus: 100 }, measure: (r) => r.finished, expected: 50, tolerance: 0.6 },
  ],
}
