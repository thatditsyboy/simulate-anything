import assert from 'node:assert/strict'
import test from 'node:test'
import { backtest, backtestWords, parseCsv, parseDates, parseRepo, planFromCsv, planFromGithub, planFromItems, safeCount, typesInCsv } from '../skills/simulate-anything/runtime/import.js'

const now = Date.UTC(2026, 11, 21) // a Monday
const day = 864e5
const ago = (days) => now - days * day
const iso = (t) => new Date(t).toISOString()

test('counts whole weeks back from now, oldest first, and keeps the zeros', () => {
  const items = [{ created: ago(28), closed: ago(27) }, { created: ago(28), closed: ago(1) }, { created: ago(28), closed: ago(2) }, { created: ago(28), closed: null }]
  const { settings } = planFromItems(items, { now })
  assert.deepEqual(settings.history, [1, 0, 0, 2])
  assert.equal(settings.backlog, 1)
  assert.equal(settings.start, '2026-12-21')
})

test('does not count weeks from before the work began', () => {
  const items = Array.from({ length: 8 }, (_, i) => ({ created: ago(30), closed: i < 4 ? ago(3 + i * 7) : null }))
  assert.equal(planFromItems(items, { now }).settings.history.length, 4)
})

test('refuses to forecast from too little', () => {
  assert.throws(() => planFromItems([{ created: ago(5), closed: ago(1) }], { now }), /three full weeks/)
  assert.throws(() => planFromItems([{ created: ago(60), closed: null }], { now }), /Nothing was finished/)
  assert.throws(() => planFromItems([{ created: ago(60), closed: ago(3) }], { now }), /Nothing is left/)
})

test('reads repository names and links', () => {
  assert.deepEqual(parseRepo('withastro/astro'), { repo: 'withastro/astro', milestone: undefined })
  assert.deepEqual(parseRepo('https://github.com/a/b.c/milestone/12?closed=1'), { repo: 'a/b.c', milestone: 12 })
  for (const bad of ['', 'astro', 'https://evil.example/a/b/c', '../../etc']) assert.throws(() => parseRepo(bad), /owner\/repo/)
})

test('reads quoted CSV with other separators and line endings', () => {
  assert.deepEqual(parseCsv('\ufeffA;B\r\n"x;1";"say ""hi""\nthere"\r\n'), { names: ['A', 'B'], rows: [['x;1', 'say "hi"\nthere']] })
})

test('works out day and month from the whole column, and refuses to guess', () => {
  assert.deepEqual(parseDates(['03/04/26', '25/04/26', '']), [Date.UTC(2026, 3, 3), Date.UTC(2026, 3, 25), null])
  assert.deepEqual(parseDates(['04/03/2026', '04/25/2026']), [Date.UTC(2026, 3, 3), Date.UTC(2026, 3, 25)])
  assert.deepEqual(parseDates(['22/Dec/26 4:28 PM']), [Date.UTC(2026, 11, 22)])
  assert.throws(() => parseDates(['03/04/26']), /could be March or April/)
  assert.throws(() => parseDates(['soon']), /Cannot read the date/)
})

test('a CSV export becomes a plan, without cancelled work', () => {
  const rows = [[40, 20, ''], [40, 10, ''], [40, 3, ''], [40, null, ''], [40, null, '']].map(([c, f, x]) => [iso(ago(c)), f === null ? '' : iso(ago(f)), x])
  rows.push([iso(ago(40)), '', iso(ago(9))])
  const { settings } = planFromCsv(['Created,Completed,Canceled', ...rows.map((r) => r.join(','))].join('\n'), { now })
  assert.equal(settings.backlog, 2)
  assert.equal(settings.history.reduce((a, b) => a + b), 3)
  assert.throws(() => planFromCsv('Erstellt,Fertig\n2026-01-01,', { now }), /which columns/)
})

const answer = (data, { link = '', status = 200 } = {}) => ({ ok: status < 400, status, headers: new Headers({ link }), json: async () => data })
const issue = (created, closed, extra) => ({ created_at: iso(ago(created)), closed_at: closed === null ? null : iso(ago(closed)), updated_at: iso(ago(closed ?? created)), ...extra })

test('GitHub: skips pull requests and uses the real open count', async () => {
  const fetcher = async (url) => (url.includes('/search/') ? answer({ total_count: 30 }) : answer([issue(80, 2), issue(80, 9), issue(80, 20, { pull_request: {} }), issue(80, null)]))
  const { settings } = await planFromGithub({ repo: 'a/b' }, { fetcher, now })
  assert.equal(settings.backlog, 30)
  assert.equal(settings.history.reduce((a, b) => a + b), 2)
})

test('GitHub: a busy project uses only the days it saw in full', async () => {
  const fetcher = async (url) => (url.includes('/search/') ? answer({ total_count: 9 }) : answer([issue(80, 1), issue(80, 24)], { link: '<x>; rel="next"' }))
  const { settings } = await planFromGithub({ repo: 'a/b' }, { fetcher, now, pages: 2 })
  assert.equal(settings.history.length, 3)
})

test('GitHub: limits and missing projects are explained', async () => {
  for (const [status, want] of [[404, /cannot find/], [403, /free limit/], [500, /answered 500/]]) await assert.rejects(planFromGithub({ repo: 'a/b' }, { fetcher: async () => answer({}, { status }), now }), want)
})

test('the safe count matches an exact answer worked out by hand', () => {
  // Two weeks of 0 or 10: 0, 10, 10, 20. At least 10 happens 75% of the time.
  assert.equal(safeCount([0, 10], 2, 0.75), 10)
  assert.equal(safeCount([0, 10], 2, 0.76), 0)
  assert.equal(safeCount([5], 4, 0.85), 20)
})

test('the self-test passes a steady team and fails one that slowed down', () => {
  const steady = backtest(Array.from({ length: 40 }, () => 5))
  assert.equal(steady.kept, steady.tests)
  const slowed = backtest([...new Array(20).fill(9), ...new Array(8).fill(1)])
  assert.ok(slowed.kept / slowed.tests < 0.8)
  assert.match(backtestWords(slowed), /add a margin/)
  assert.match(backtestWords(backtest([1, 2, 3])), /Not enough history/)
})

test('the self-test never sees the weeks it is judged on', () => {
  // The past is all 1s, so every promise is 4, whatever comes next.
  const r = backtest([1, 1, 1, 1, 1, 1, 0, 0, 0, 3], { least: 6 })
  assert.deepEqual([r.tests, r.kept], [1, 0])
})

test('reads real Jira and Linear export formats', () => {
  assert.deepEqual(parseDates(['27/janv./26 3:10 PM', '04/dic/25', '25/mai/26', '1/Mär/26']), [Date.UTC(2026, 0, 27), Date.UTC(2025, 11, 4), Date.UTC(2026, 4, 25), Date.UTC(2026, 2, 1)])
  assert.deepEqual(parseDates(['Thu Feb 05 2026 08:46:08 GMT+0000 (GMT)', '2026-06-08T15:03:27.243Z']), [Date.UTC(2026, 1, 5, 8, 46, 8), Date.UTC(2026, 5, 8, 15, 3, 27, 243)])
  assert.throws(() => parseDates(['04-08-2025 14:44']), /could be/)
  const german = ['Zusammenfassung,Erstellt,Erledigt', ...[20, 10, 3].map((d) => `x,${iso(ago(40))},${iso(ago(d))}`), `y,${iso(ago(40))},`].join('\n')
  assert.equal(planFromCsv(german, { now }).settings.backlog, 1)
})

test('Jira items that moved to Done without a resolution still count', () => {
  const row = (cat, moved, resolved) => `x,${iso(ago(40))},${resolved},${cat},${moved}`
  const text = ['Summary,Created,Resolved,Status Category,Status category changed', row('Done', iso(ago(3)), ''), row('Done', iso(ago(9)), iso(ago(9))), row('In Progress', iso(ago(2)), '')].join('\n')
  const { settings, notes } = planFromCsv(text, { now })
  assert.equal(settings.backlog, 1)
  assert.equal(settings.history.reduce((a, b) => a + b), 2)
  assert.match(notes.join(' '), /moved to Done/)
})

test('the answer does not change during the week', () => {
  const items = Array.from({ length: 60 }, (_, i) => ({ created: ago(200), closed: i < 50 ? ago(1 + i * 3) : null }))
  const at = (h) => { const { settings, test: t } = planFromItems(items, { now: now + h * 36e5 }); return [settings.history, t] }
  for (const h of [1, 30, 90, 167]) assert.deepEqual(at(h), at(0))
})

test('a promise of nothing does not count as a kept promise', () => {
  const r = backtest([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0])
  assert.equal(r.tests, 0)
  assert.match(backtestWords(r), /too slow or uneven/)
})

test('a backlog that refills is not given a finish date first', () => {
  const items = Array.from({ length: 60 }, (_, i) => ({ created: ago(i + 1), closed: i % 2 ? ago(i / 2 + 0.5) : null }))
  assert.equal(planFromItems(items, { now }).refills, true)
})

test('an unusual week can be left out, and put back', () => {
  const items = [...[3, 10, 17, 24].flatMap((d) => Array.from({ length: d === 10 ? 0 : 4 }, () => ({ created: ago(28), closed: ago(d) }))), { created: ago(28), closed: null }]
  const plan = planFromItems(items, { now })
  assert.deepEqual(plan.settings.history, [4, 4, 0, 4])
  const without = plan.remake([plan.recent[2].week])
  assert.deepEqual(without.settings.history, [4, 4, 4])
  assert.equal(without.settings.backlog, 1)
  assert.deepEqual(without.remake([]).settings.history, plan.settings.history)
  assert.throws(() => plan.remake(plan.recent.slice(0, 2).map((w) => w.week)), /at least three weeks/)
})

test('a file can be narrowed to one type of work', () => {
  const row = (type, closed) => `${type},${iso(ago(40))},${closed === null ? '' : iso(ago(closed))}`
  const text = ['Issue Type,Created,Resolved', row('Bug', 3), row('Bug', 9), row('Story', 16), row('Story', null), row('Bug', null), row('Bug', null)].join('\n')
  assert.deepEqual(typesInCsv(text), [{ name: 'Bug', count: 4 }, { name: 'Story', count: 2 }])
  assert.equal(planFromCsv(text, { now }).settings.backlog, 3)
  assert.equal(planFromCsv(text, { now, types: ['Story'] }).settings.backlog, 1)
  assert.throws(() => planFromCsv(text, { now, types: [] }), /No items of that type/)
})
