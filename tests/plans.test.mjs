import assert from 'node:assert/strict'
import test from 'node:test'
import { dayOf, dropPlan, keepPlan, loadPlans, reminder } from '../skills/simulate-anything/runtime/plans.js'

const shop = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) } }
const plan = (over) => ({ id: 'a1', world: 'stock', name: 'Rice', settings: { shelf: 24 }, examples: ['late'], day: '2026-12-25', chance: 0.7, ...over })

test('a kept plan collects one answer a day and moves to the front', () => {
  const s = shop()
  keepPlan(s, plan())
  keepPlan(s, plan({ id: 'b2', name: 'Oil' }))
  keepPlan(s, plan({ chance: 0.8 }))
  keepPlan(s, plan({ day: '2027-01-01', chance: 0.9, settings: { shelf: 30 } }))
  const [first, second] = loadPlans(s)
  assert.deepEqual(first.log, [{ day: '2026-12-25', chance: 0.8 }, { day: '2027-01-01', chance: 0.9 }])
  assert.equal(first.settings.shelf, 30)
  assert.equal(second.name, 'Oil')
  dropPlan(s, 'a1')
  assert.deepEqual(loadPlans(s).map((x) => x.id), ['b2'])
})

test('old answers are dropped before the store fills up', () => {
  const s = shop()
  for (let i = 0; i < 80; i++) keepPlan(s, plan({ day: dayOf(new Date(2026, 0, 1 + i)) }))
  const { log } = loadPlans(s)[0]
  assert.equal(log.length, 60)
  assert.equal(log.at(-1).day, dayOf(new Date(2026, 0, 80)))
})

test('a damaged, full or blocked store never breaks the page', () => {
  for (const bad of ['{', 'null', '7', '[null,{"id":1},{"id":"x","world":"stock","name":"n","settings":{},"examples":[],"log":[]}]']) assert.deepEqual(loadPlans({ getItem: () => bad }), [])
  const stuck = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('full') } }
  assert.deepEqual(loadPlans(stuck), [])
  assert.equal(keepPlan(stuck, plan()), false)
})

test('a reminder is a valid calendar file that keeps the whole link', () => {
  const link = `https://example.org/stock.hi.html#sold=${'5%2C'.repeat(80)}&_name=x`
  const make = (every, now) => reminder({ id: 'a1', name: 'चावल, तेल; दाल', link, every, now })
  const file = make('WEEKLY', new Date(2026, 11, 25, 10))
  assert.ok(file.endsWith('END:VCALENDAR\r\n'))
  for (const line of file.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, line)
  const whole = file.replaceAll('\r\n ', '')
  assert.ok(whole.includes(`URL:${link}\r\n`))
  assert.match(whole, /DTSTART:20270101T090000\r\n[\s\S]*RRULE:FREQ=WEEKLY/)
  assert.ok(whole.includes('SUMMARY:चावल\\, तेल\\; दाल'))
  assert.match(make('MONTHLY', new Date(2027, 0, 31)), /DTSTART:20270228T/)
  assert.match(make('MONTHLY', new Date(2026, 11, 5)), /DTSTART:20270105T/)
})
