// A first-come queue with impatient customers and a launch spike that fades.
export default {
  id: 'support-launch',
  title: 'Will support survive launch day?',
  pitch: 'For live chat and phone: finds how many people you need before the queue gets away from you.',
  domain: 'Operations',
  author: 'thatditsyboy',
  piece: 'person',
  goal: 'goal',
  lever: { param: 'agents', direction: 1, say: (v) => `have ${v} people` },
  outcome: { label: 'Customers answered in time', unit: '%', better: 'higher', digits: 0 },
  params: [
    { id: 'agents', label: 'People on support', min: 1, max: 40, step: 1, value: 7 },
    { id: 'normal', label: 'Customers on a normal hour', min: 1, max: 120, step: 1, value: 20 },
    { id: 'spike', label: 'Launch peak', min: 1, max: 10, step: 0.5, value: 3, unit: 'x normal' },
    { id: 'fade', label: 'Hours for the spike to halve', min: 0.5, max: 12, step: 0.5, value: 2 },
    { id: 'handle', label: 'Minutes to help one customer', min: 1, max: 60, step: 1, value: 10 },
    { id: 'patience', label: 'Minutes people wait before leaving', min: 1, max: 120, step: 1, value: 15, help: 'An average. Some leave at once, some hang on.' },
    { id: 'target', label: 'Answer within', min: 0, max: 30, step: 1, value: 3, unit: 'minutes' },
    { id: 'hours', label: 'Hours open', min: 1, max: 24, step: 1, value: 8 },
    { id: 'goal', label: 'Goal', min: 10, max: 100, step: 1, value: 80, unit: '% in time' },
  ],
  stations: [
    { id: 'queue', label: 'Waiting', tone: 'wait' },
    { id: 'agent', label: 'Being helped' },
    { id: 'solved', label: 'Helped', tone: 'good' },
    { id: 'left', label: 'Gave up', tone: 'lost' },
  ],
  clock: (t) => `${Math.floor(t / 60)}h ${String(Math.floor(t % 60)).padStart(2, '0')}m after launch`,
  assumptions: [
    'Customers arrive at random. The launch peak starts at minute zero and fades by half at a steady pace.',
    'Help times vary widely around the average (exponential).',
    'First come, first served. Anyone can help anyone. A customer who gives up counts as missed.',
    'People still waiting at closing time are helped before anyone goes home.',
  ],
  missing: ['Email and tickets, which wait in a backlog instead of hanging up', 'Breaks, and people starting or finishing at different times', 'Customers who come back or write twice', 'Chats handled two or three at a time'],
  verdict: (s, p) => `With ${p.agents} ${p.agents === 1 ? 'person' : 'people'}, a typical launch day answers ${Math.round(s.p50)}% within ${p.target} minutes. ${s.chance >= 0.8 ? 'You are covered.' : s.chance >= 0.4 ? 'One bad hour decides it.' : 'That is not enough.'}`,
  simulate(p, rng, { trace }) {
    const minutes = p.hours * 60
    const peak = (p.normal * p.spike) / 60
    const free = new Float64Array(p.agents)
    const events = trace ? [] : null
    let total = 0
    let inTime = 0
    let waited = 0
    let left = 0
    for (let t = rng.exponential(1 / peak); t < minutes; t += rng.exponential(1 / peak)) {
      const level = (1 + (p.spike - 1) * 0.5 ** (t / 60 / p.fade)) / p.spike
      if (rng.next() >= level) continue
      const id = total++
      const patience = rng.exponential(p.patience)
      const help = rng.exponential(p.handle)
      let who = 0
      for (let i = 1; i < free.length; i++) if (free[i] < free[who]) who = i
      const begin = Math.max(t, free[who])
      const wait = begin - t
      if (trace) events.push({ t, id, at: 'queue' })
      if (wait > 0) waited++
      if (wait > patience) {
        left++
        if (trace) events.push({ t: t + patience, id, at: 'left' })
        continue
      }
      free[who] = begin + help
      if (wait <= p.target) inTime++
      if (trace) events.push({ t: begin, id, at: 'agent' }, { t: begin + help, id, at: 'solved' })
    }
    return { outcome: total ? (100 * inTime) / total : 100, waited: total ? waited / total : 0, left: total ? left / total : 0, total, events, end: events?.reduce((m, e) => Math.max(m, e.t), minutes) }
  },
  checks: [
    { name: 'Erlang A, with hang-ups: 48 calls a minute, 1 minute each, 50 people, 2 minutes of patience. 3.1% give up', params: { agents: 50, normal: 2880, spike: 1, handle: 1, patience: 2, target: 0, hours: 20 }, runs: 6, measure: (r) => 100 * r.left, expected: 3.1, tolerance: 0.3 },
    { name: 'Erlang C: 20 an hour, 12 minutes each, 5 people. 55.4% have to wait', params: { agents: 5, normal: 20, spike: 1, handle: 12, patience: 1e9, target: 2, hours: 2000 }, runs: 40, measure: (r) => 100 * r.waited, expected: 55.41, tolerance: 1 },
    { name: 'Erlang C: the same queue answers 53.1% within 2 minutes', params: { agents: 5, normal: 20, spike: 1, handle: 12, patience: 1e9, target: 2, hours: 2000 }, runs: 40, measure: (r) => r.outcome, expected: 53.1, tolerance: 1 },
  ],
}
