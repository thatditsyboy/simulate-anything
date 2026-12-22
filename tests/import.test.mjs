import assert from 'node:assert/strict'
import test from 'node:test'
import { parseCsv, parseDates, parseRepo, planFromCsv, planFromGithub, planFromItems } from '../skills/simulate-anything/runtime/import.js'

const now = Date.UTC(2026, 11, 22)
const day = 864e5
const ago = (days) => now - days * day
const iso = (t) => new Date(t).toISOString()

test('counts whole weeks back from now, oldest first, and keeps the zeros', () => {
  const items = [{ created: ago(28), closed: ago(27) }, { created: ago(28), closed: ago(1) }, { created: ago(28), closed: ago(2) }, { created: ago(28), closed: null }]
  const { settings } = planFromItems(items, { now })
  assert.deepEqual(settings.history, [1, 0, 0, 2])
  assert.equal(settings.backlog, 1)
  assert.equal(settings.start, '2026-12-22')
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
  assert.throws(() => parseDates(['03/04/26']), /March or April/)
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
