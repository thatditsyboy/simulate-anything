// Turns a team's real history into settings for the delivery worlds. No DOM.
// Used by the web page, the command line and the MCP server.

const WEEK = 7 * 864e5
// English, German, Spanish, French and Portuguese, without accents.
const MONTHS = [['jan', 'janv', 'ene'], ['feb', 'fevr', 'fev'], ['mar', 'marz', 'mars', 'mrz'], ['apr', 'avr', 'abr'], ['may', 'mai'], ['jun', 'juin'], ['jul', 'juil'], ['aug', 'ago', 'aout'], ['sep', 'sept', 'set'], ['oct', 'okt', 'out'], ['nov'], ['dec', 'dic', 'dez']]
const plainText = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const monthOf = (word) => { const w = plainText(word).replace('.', ''); return MONTHS.findIndex((names) => names.includes(w) || names.includes(w.slice(0, 3))) }

/** The most items finished in at least `sure` of all futures, exactly, by convolution. */
export function safeCount(history, weeks, sure) {
  let odds = [1]
  for (let w = 0; w < weeks; w++) {
    const next = new Array(odds.length + Math.max(...history)).fill(0)
    odds.forEach((p, n) => { for (const x of history) next[n + x] += p / history.length })
    odds = next
  }
  let above = 1
  let n = 0
  while (n < odds.length && above - odds[n] >= sure - 1e-9) above -= odds[n++]
  return n
}

/** Goes back in time, makes the promise we would have made, and looks at what happened. */
export function backtest(history, { ahead = 4, look = 12, least = 6, sure = 0.85 } = {}) {
  let tests = 0
  let kept = 0
  let empty = 0
  for (let at = least; at + ahead <= history.length; at++) {
    const past = history.slice(Math.max(0, at - look), at)
    const promise = past.some(Boolean) ? safeCount(past, ahead, sure) : 0
    // Promising nothing always holds, so it proves nothing.
    if (promise === 0) { empty++; continue }
    const actual = history.slice(at, at + ahead).reduce((a, b) => a + b, 0)
    tests++
    if (actual >= promise) kept++
  }
  return { tests, kept, empty, ahead, sure }
}

export function backtestWords({ tests, kept, empty, ahead }) {
  if (tests < 5 && empty > tests) return 'This pace is too slow or uneven to test: at 85% confidence the only safe four-week promise was often nothing.'
  if (tests < 5) return 'Not enough history yet to test this forecast against your own past. That takes about 14 weeks.'
  const said = `A rough check on your own past: ${kept} of ${tests} ${ahead === 4 ? 'four' : ahead}-week promises made at 85% confidence would have held.`
  return `${said} ${kept / tests >= 0.8 ? 'The periods overlap, so this is a good sign and not proof.' : 'Your pace changes more than this forecast expects, so add a margin to its dates.'}`
}

/** `items` are `{ created, closed }` in milliseconds, `closed` null while open. */
/** Monday 00:00 UTC of this week. Whole calendar weeks keep the answer the same all week. */
export const weekStart = (t) => Math.floor((t - 4 * 864e5) / WEEK) * WEEK + 4 * 864e5

export function planFromItems(items, { now = Date.now(), from = -Infinity, weeks = 12, reach = 52, backlog, skip = [], extra = [] } = {}) {
  const seen = items.filter((x) => Number.isFinite(x.created) || Number.isFinite(x.closed))
  if (!seen.length) throw new Error('No dated items found.')
  const first = Math.max(from, seen.reduce((m, x) => Math.min(m, x.created ?? x.closed, x.closed ?? Infinity), Infinity))
  const end = weekStart(now)
  const known = Math.min(reach, Math.floor((end - first) / WEEK))
  const span = Math.min(weeks, known)
  if (span < 3) throw new Error('Need at least three full weeks of history to forecast from.')
  const start = end - span * WEEK
  const all = new Array(Math.max(known, 0)).fill(0)
  for (const x of seen) {
    const w = known - 1 - Math.floor((end - 1 - x.closed) / WEEK)
    if (x.closed !== null && x.closed < end && w >= 0) all[w]++
  }
  const day = (t) => new Date(t).toISOString().slice(0, 10)
  const recent = all.slice(-span).map((count, i) => { const week = day(start + i * WEEK); return { week, count, skipped: skip.includes(week) } })
  const history = recent.filter((w) => !w.skipped).map((w) => w.count)
  if (history.length < 3) throw new Error('Keep at least three weeks.')
  const finished = history.reduce((a, b) => a + b, 0)
  let added = 0
  const used = new Set(recent.filter((w) => !w.skipped).map((w) => w.week))
  for (const x of seen) {
    if (x.created >= start && x.created < end && used.has(day(weekStart(x.created)))) added++
  }
  if (!finished) throw new Error(`Nothing was finished in the last ${span} weeks, so there is no pace to replay. Try a wider choice, such as every open issue.`)
  const left = backlog ?? seen.filter((x) => x.closed === null).length
  if (!left) throw new Error('Nothing is left to finish here.')
  const inflow = Math.round((100 * added) / finished)
  const notes = [`${finished} finished and ${added} added in ${history.length === span ? `the last ${span} weeks` : `${history.length} of the last ${span} weeks`}.`]
  // A backlog that refills has no finish date worth quoting.
  notes.push(...extra)
  const refills = inflow >= 80
  if (refills) notes.push('New work arrives about as fast as it is finished, so a finish date would mislead. Ask how much fits by a date instead.')
  if (left > 3000) throw new Error(`${left.toLocaleString('en-US')} open items is a whole history, not a plan. Pick a milestone or a smaller export.`)
  const test = backtest(all)
  notes.push(backtestWords(test))
  // Without a date to test, ask about the one a simple average would promise.
  const deadline = Math.min(156, Math.max(1, Math.round(left / Math.max((finished / history.length) * (1 - Math.min(95, inflow) / 100), 0.01))))
  return { settings: { backlog: left, history, growth: Math.min(95, inflow), focus: 100, start: new Date(now).toISOString().slice(0, 10) }, deadline, notes, test, refills, recent, remake: (skipped) => planFromItems(items, { now, from, weeks, reach, backlog, extra, skip: skipped }) }
}

/** Accepts `owner/repo`, a repository link or a milestone link. */
export function parseRepo(text) {
  const m = String(text).trim().match(/^(?:(?:https?:\/\/)?(?:www\.)?github\.com\/)?([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/milestone\/(\d+))?(?:[/?#].*)?$/i)
  if (!m || [m[1], m[2]].some((x) => /^\.+$/.test(x))) throw new Error('Use owner/repo or a GitHub link.')
  return { repo: `${m[1]}/${m[2]}`, milestone: m[3] ? Number(m[3]) : undefined }
}

const github = (fetcher, token) => async (path) => {
  const r = await fetcher(`https://api.github.com${path}`, { headers: { accept: 'application/vnd.github+json', ...(token && { authorization: `Bearer ${token}` }) } })
  if (r.status === 404) throw new Error('GitHub cannot find that. Private repositories need the command line with a token.')
  if (r.status === 403 || r.status === 429) throw new Error('GitHub’s free limit is used up for now. Try again in an hour, or use the command line with a token.')
  if (!r.ok) throw new Error(`GitHub answered ${r.status}.`)
  return { data: await r.json(), more: /rel="next"/.test(r.headers.get('link') ?? '') }
}

export async function listMilestones(repo, { fetcher = fetch, token } = {}) {
  const { data } = await github(fetcher, token)(`/repos/${repo}/milestones?state=open&per_page=100`)
  return data.filter((m) => m.open_issues > 0).map((m) => ({ number: m.number, title: m.title, open: m.open_issues, due: m.due_on }))
}

export async function planFromGithub({ repo, milestone }, { fetcher = fetch, token, now = Date.now(), weeks = 12, reach = 26, pages = 10, skip = [] } = {}) {
  const get = github(fetcher, token)
  const issues = []
  const scope = milestone ? `milestone=${milestone}&state=all` : `state=all&sort=updated&direction=desc&since=${new Date(now - reach * WEEK).toISOString()}`
  let more = true
  let page = 1
  for (; more && page <= pages; page++) {
    const r = await get(`/repos/${repo}/issues?${scope}&per_page=100&page=${page}`)
    issues.push(...r.data)
    more = r.more
  }
  const time = (s) => (s ? Date.parse(s) : null)
  const items = issues.filter((x) => milestone || !x.pull_request).map((x) => ({ created: time(x.created_at), closed: time(x.closed_at) }))
  if (milestone) {
    if (more) throw new Error('That milestone is too large to read here.')
    return planFromItems(items, { now, weeks, skip })
  }
  const { data } = await get(`/search/issues?q=${encodeURIComponent(`repo:${repo} is:issue is:open`)}&per_page=1`)
  // A busy repository does not fit in the pages we read. Then use only the days we saw in full.
  const from = more ? time(issues.at(-1).updated_at) : now - reach * WEEK
  return planFromItems(items, { now, from, weeks, skip, backlog: data.total_count, extra: ['Counts every open issue. A milestone gives a more useful date.'] })
}

/** RFC 4180, with commas, semicolons or tabs. */
export function parseCsv(text) {
  const head = text.replace(/^\ufeff/, '')
  const line = head.slice(0, head.search(/\r?\n|$/))
  const sep = [',', ';', '\t'].sort((a, b) => line.split(b).length - line.split(a).length)[0]
  const rows = [[]]
  let cell = ''
  let quoted = false
  for (let i = 0; i < head.length; i++) {
    const c = head[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (head[i + 1] === '"') { cell += '"'; i++ } else quoted = false
    } else if (c === '"') quoted = true
    else if (c === sep) { rows.at(-1).push(cell); cell = '' } else if (c === '\n') { rows.at(-1).push(cell.replace(/\r$/, '')); cell = ''; rows.push([]) } else cell += c
  }
  rows.at(-1).push(cell)
  const [names, ...body] = rows.filter((r) => r.some((x) => x.trim()))
  if (!names || !body.length) throw new Error('That file has no rows.')
  return { names: names.map((x) => x.trim()), rows: body }
}

/** Reads a whole column at once, because 03/04/26 only makes sense next to its neighbours. */
export function parseDates(cells) {
  const slashed = cells.map((c) => c.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/))
  const dayFirst = slashed.some((m) => m && +m[1] > 12)
  const monthFirst = slashed.some((m) => m && +m[2] > 12)
  if (slashed.some(Boolean) && dayFirst === monthFirst) throw new Error('Dates like 03/04/26 could be March or April. Export with year-first dates and try again.')
  const year = (y) => (y.length === 2 ? 2000 + +y : +y)
  return cells.map((c, i) => {
    const text = c.trim()
    if (!text) return null
    const named = text.match(/^(\d{1,2})[/ -](\p{L}{3,9}\.?)[/ -](\d{2,4})\b/iu)
    let t = NaN
    if (named && monthOf(named[2]) >= 0) t = Date.UTC(year(named[3]), monthOf(named[2]), +named[1])
    else if (slashed[i]) { const [, a, b, y] = slashed[i]; t = Date.UTC(year(y), (dayFirst ? +b : +a) - 1, dayFirst ? +a : +b) } else t = Date.parse(text)
    if (Number.isNaN(t)) throw new Error(`Cannot read the date "${text.slice(0, 40)}".`)
    return t
  })
}

const CREATED = ['created', 'created at', 'creation date', 'created date', 'date created', 'erstellt', 'creada', 'creation', 'criado']
const FINISHED = ['resolved', 'completed', 'completed at', 'resolution date', 'closed at', 'closed', 'done date', 'date closed', 'finished', 'erledigt', 'resuelta', 'resolu', 'resolvido']
const DROPPED = ['canceled', 'cancelled', 'canceled at']
const find = (names, wanted) => wanted.map((w) => names.findIndex((n) => plainText(n) === w)).find((i) => i >= 0) ?? -1
export const guessColumns = (names) => ({ created: find(names, CREATED), finished: find(names, FINISHED), dropped: find(names, DROPPED) })

const typeColumn = (names) => find(names, ['issue type', 'type', 'work type'])

/** The kinds of work in a file, most common first. Empty when there is nothing to choose. */
export function typesInCsv(text) {
  const { names, rows } = parseCsv(text)
  const at = typeColumn(names)
  if (at < 0) return []
  const count = new Map()
  for (const r of rows) if (r[at]?.trim()) count.set(r[at].trim(), (count.get(r[at].trim()) ?? 0) + 1)
  return count.size > 1 && count.size <= 12 ? [...count].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, count: n })) : []
}

export function planFromCsv(text, { columns, types, now = Date.now(), weeks = 12, skip = [] } = {}) {
  const parsed = parseCsv(text)
  const { names } = parsed
  const kind = typeColumn(names)
  const rows = types && kind >= 0 ? parsed.rows.filter((r) => types.includes(r[kind]?.trim())) : parsed.rows
  if (!rows.length) throw new Error('No items of that type.')
  const use = { ...guessColumns(names), ...columns }
  if (use.created < 0 || use.finished < 0) throw Object.assign(new Error('Tell us which columns hold the created and finished dates.'), { names, use })
  const column = (i) => parseDates(rows.map((r) => r[i] ?? ''))
  let [created, closed] = [column(use.created), column(use.finished)]
  const extra = []
  // Some Jira workflows never set "Resolved". Then use the day the item moved to Done.
  const [group, moved] = [find(names, ['status category']), find(names, ['status category changed'])]
  if (group >= 0 && moved >= 0 && closed.some((d, i) => d === null && plainText(rows[i][group] ?? '') === 'done')) {
    const when = column(moved)
    closed = closed.map((d, i) => d ?? (plainText(rows[i][group] ?? '') === 'done' ? when[i] : null))
    extra.push('Items without a resolved date count from the day they moved to Done.')
  }
  if ([250, 1000, 2000].includes(parsed.rows.length)) extra.push(`This file has exactly ${parsed.rows.length.toLocaleString('en-US')} rows, so the export may have been cut short.`)
  const keep = (i) => !(use.dropped >= 0 && rows[i][use.dropped]?.trim())
  return planFromItems(created.map((c, i) => ({ created: c, closed: closed[i] })).filter((_, i) => keep(i)), { now, weeks, skip, extra })
}

export const toHash = (settings) => `#${new URLSearchParams(Object.entries(settings).map(([k, v]) => [k, String(v)]))}`
