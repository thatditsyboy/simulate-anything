// The same replay as ship-date, with the date fixed and the scope open.
export default {
  id: 'how-much',
  title: 'How much can we finish by then?',
  pitch: 'The date is fixed. Shows how many items you can safely promise.',
  domain: 'Delivery',
  author: 'thatditsyboy',
  piece: 'card',
  goal: 'promise',
  lever: { param: 'promise', direction: -1, say: (v) => `promise ${v} item${v === 1 ? '' : 's'}` },
  outcome: { label: 'Items finished', unit: 'items', better: 'higher', digits: 0 },
  params: [
    { id: 'promise', label: 'Items you want to promise', min: 1, max: 500, step: 1, value: 45 },
    { id: 'weeks', label: 'Weeks until the date', min: 1, max: 52, step: 1, value: 10 },
    { id: 'history', label: 'Items finished in each past week', type: 'list', of: 'weeks', value: [5, 3, 6, 2, 7, 4, 5, 0, 6, 4], help: 'Real counts, zeros included. Eight or more weeks is better.' },
    { id: 'focus', label: 'Team time on this project', min: 10, max: 150, step: 5, value: 100, unit: '%', help: '100% is the same focus as in the past weeks.' },
    { id: 'off', label: 'Weeks off before then', min: 0, max: 12, step: 1, value: 0, help: 'Holidays, freezes or shutdowns when nobody works on it.' },
    { id: 'start', label: 'Starting from', type: 'date', value: '' },
  ],
  stations: [
    { id: 'todo', label: 'Promised' },
    { id: 'doing', label: 'This week' },
    { id: 'done', label: 'Done', tone: 'good' },
  ],
  clock: (t) => `Week ${Math.max(1, Math.ceil(t))}`,
  assumptions: [
    'The next weeks look like the past weeks you entered, drawn at random in any order.',
    'Every item counts the same, whatever its size.',
    'You do the promised items first.',
  ],
  missing: ['Work you uncover along the way', 'Sick leave, and people joining or leaving', 'Blocked items and dependencies on other teams'],
  verdict: (s, p, { dateAfter }) => {
    const date = p.start ? ` by ${dateAfter(p.start, p.weeks)}` : ` in ${p.weeks} weeks`
    const rough = p.history.length < 8 ? ` That rests on only ${p.history.length} past week${p.history.length === 1 ? '' : 's'}, so treat it as a rough guess.` : ''
    return `You will typically finish ${Math.round(s.p50)} items${date}. ${s.chance >= 0.85 ? `Promising ${p.promise} is safe in this model.` : s.chance >= 0.5 ? `Promising ${p.promise} is likelier than not, but not safe.` : `Promising ${p.promise} needs luck.`}${rough}`
  },
  simulate(p, rng, { trace }) {
    let carry = 0
    let finished = 0
    const events = trace ? [] : null
    for (let week = Math.min(p.off, p.weeks); week < p.weeks; week++) {
      const capacity = (rng.pick(p.history) * p.focus) / 100 + carry
      const done = Math.floor(capacity + 1e-9)
      carry = capacity - done
      if (trace) {
        for (let i = 0; i < done; i++) {
          events.push({ t: week + 0.08 + (0.3 * i) / done, id: finished + i, at: 'doing' }, { t: week + 0.5 + (0.45 * i) / done, id: finished + i, at: 'done' })
        }
      }
      finished += done
    }
    if (trace) for (let id = Math.max(p.promise, finished) - 1; id >= 0; id--) if (id < p.promise) events.unshift({ t: 0, id, at: 'todo' })
    return { outcome: finished, events, end: p.weeks }
  },
  checks: [
    { name: 'Two weeks off out of eight leave 6 x 5 = 30 items', params: { history: [5], weeks: 8, focus: 100, off: 2 }, measure: (r) => r.outcome, expected: 30, tolerance: 0 },
    { name: 'Steady team: 5 a week for 8 weeks is 40 items', params: { history: [5], weeks: 8, focus: 100 }, measure: (r) => r.outcome, expected: 40, tolerance: 0 },
    { name: 'Exact answer by convolution: 18 weeks finish at least 60 items in 92.0% of futures', params: { history: [3, 5, 2, 6, 4, 0, 5, 4, 3, 8], weeks: 18, focus: 100 }, runs: 6000, measure: (r) => (r.outcome >= 60 ? 100 : 0), expected: 91.99, tolerance: 1.5 },
  ],
}
