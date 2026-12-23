// Booked visits plus walk-ins, one line, first come first served.
export default {
  id: 'waiting-room',
  title: 'Why is the waiting room always full?',
  pitch: 'For clinics, salons and public offices: find the booking gap that keeps waits short.',
  domain: 'Everyday life',
  author: 'thatditsyboy',
  piece: 'person',
  goal: 'goal',
  lever: { param: 'gap', direction: 1, say: (v, p) => `leave ${v} minutes between bookings. The last booking is then ${((Math.ceil(p.booked / p.together) - 1) * v / 60).toFixed(1)} hours after opening` },
  outcome: { label: 'People seen in time', unit: '%', better: 'higher', digits: 0 },
  params: [
    { id: 'booked', label: 'People booked in a day', min: 1, max: 200, step: 1, value: 22 },
    { id: 'gap', label: 'Minutes between bookings', min: 1, max: 60, step: 1, value: 15 },
    { id: 'together', label: 'People given the same time', min: 1, max: 10, step: 1, value: 1 },
    { id: 'staff', label: 'Staff seeing people', min: 1, max: 20, step: 1, value: 1 },
    { id: 'visit', label: 'Minutes for a typical visit', min: 1, max: 90, step: 1, value: 12 },
    { id: 'vary', label: 'How much visits differ', min: 0, max: 150, step: 5, value: 50, unit: '%', help: '0% means every visit takes the same time.' },
    { id: 'late', label: 'Minutes the day starts late', min: 0, max: 90, step: 1, value: 10 },
    { id: 'missed', label: 'Booked people who do not come', min: 0, max: 80, step: 1, value: 10, unit: '%' },
    { id: 'walkins', label: 'Walk-ins each hour', min: 0, max: 60, step: 0.5, value: 0.5 },
    { id: 'target', label: 'Seen within', min: 0, max: 120, step: 1, value: 15, unit: 'minutes' },
    { id: 'goal', label: 'Goal', min: 10, max: 100, step: 1, value: 75, unit: '% in time' },
  ],
  stations: [
    { id: 'wait', label: 'Waiting', tone: 'wait' },
    { id: 'seen', label: 'Being seen' },
    { id: 'quick', label: 'Seen in time', tone: 'good' },
    { id: 'slow', label: 'Waited too long', tone: 'lost' },
  ],
  clock: (t) => `${Math.floor(t / 60)}h ${String(Math.floor(t % 60)).padStart(2, '0')}m after opening`,
  assumptions: [
    'Booked people arrive exactly on time. Walk-ins arrive at random.',
    'First come, first served. Any member of staff can see anyone.',
    'Everyone who comes is seen, even if the day runs late.',
  ],
  missing: ['Emergencies and people who must go first', 'People who come early or late, or give up and leave', 'Staff breaks', 'Tests or paperwork before the visit'],
  verdict: (s, p) => `With ${p.together > 1 ? `${p.together} people booked` : 'a booking'} every ${p.gap} minutes, a typical day sees ${Math.round(s.p50)}% of people within ${p.target} minutes. ${s.chance >= 0.8 ? 'The waiting room stays calm.' : s.chance >= 0.4 ? 'One long visit early on can upset the whole day.' : 'Waits build up through the day.'}`,
  simulate(p, rng, { trace }) {
    const slots = Math.ceil(p.booked / p.together)
    const day = slots * p.gap
    const arrivals = []
    for (let i = 0; i < p.booked; i++) if (!rng.chance(p.missed / 100)) arrivals.push(Math.floor(i / p.together) * p.gap)
    if (p.walkins > 0) for (let t = rng.exponential(60 / p.walkins); t < day; t += rng.exponential(60 / p.walkins)) arrivals.push(t)
    arrivals.sort((a, b) => a - b)
    const spread = p.vary / 100
    const shape = spread > 0 ? 1 / spread ** 2 : 0
    const free = new Float64Array(p.staff).fill(p.late)
    const events = trace ? [] : null
    let inTime = 0
    let waited = 0
    let end = 1
    arrivals.forEach((t, id) => {
      let who = 0
      for (let i = 1; i < free.length; i++) if (free[i] < free[who]) who = i
      const begin = Math.max(t, free[who])
      const done = begin + (shape ? (p.visit * rng.gamma(shape)) / shape : p.visit)
      free[who] = done
      waited += begin - t
      const ok = begin - t <= p.target + 1e-9
      if (ok) inTime++
      end = Math.max(end, done)
      if (trace) events.push({ t, id, at: 'wait' }, { t: begin, id, at: 'seen' }, { t: done, id, at: ok ? 'quick' : 'slow' })
    })
    // A day when nobody comes still needs something on the stage.
    if (trace && !events.length) events.push({ t: 0, id: 0, at: 'quick' })
    const n = arrivals.length
    return { outcome: n ? (100 * inTime) / n : 100, wait: n ? waited / n : 0, events, end }
  },
  checks: [
    { name: 'Queue formula D/M/1: a booking every 15 minutes, 12-minute visits that vary fully. The average wait is 20.3 minutes', params: { booked: 20000, gap: 15, together: 1, staff: 1, visit: 12, vary: 100, late: 0, missed: 0, walkins: 0 }, runs: 40, measure: (r) => r.wait, expected: 20.31, tolerance: 0.6 },
    { name: 'Queue formula M/D/1: 4 walk-ins an hour, 12 minutes each. The average wait is 0.8 x 12 / (2 x 0.2) = 24 minutes', params: { booked: 20000, gap: 15, together: 1, staff: 1, visit: 12, vary: 0, late: 0, missed: 100, walkins: 4 }, runs: 40, measure: (r) => r.wait, expected: 24, tolerance: 0.8 },
  ],
}
