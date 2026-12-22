// Turns a team's real history into settings for the delivery worlds. No DOM.
// Used by the web page, the command line and the MCP server.

const WEEK = 7 * 864e5
const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')

/** `items` are `{ created, closed }` in milliseconds, `closed` null while open. */
export function planFromItems(items, { now = Date.now(), from = -Infinity, weeks = 12, backlog } = {}) {
  const seen = items.filter((x) => Number.isFinite(x.created) || Number.isFinite(x.closed))
  if (!seen.length) throw new Error('No dated items found.')
  const first = Math.max(from, seen.reduce((m, x) => Math.min(m, x.created ?? x.closed, x.closed ?? Infinity), Infinity))
  const span = Math.min(weeks, Math.floor((now - first) / WEEK))
  if (span < 3) throw new Error('Need at least three full weeks of history to forecast from.')
  const start = now - span * WEEK
  const history = new Array(span).fill(0)
  let finished = 0
  let added = 0
  for (const x of seen) {
    if (x.closed !== null && x.closed >= start && x.closed < now) { history[Math.min(span - 1, Math.floor((x.closed - start) / WEEK))]++; finished++ }
    if (x.created >= start && x.created < now) added++
  }
  if (!finished) throw new Error(`Nothing was finished in the last ${span} weeks, so there is no pace to replay. Try a wider choice, such as every open issue.`)
  const left = backlog ?? seen.filter((x) => x.closed === null).length
  if (!left) throw new Error('Nothing is left to finish here.')
  const inflow = Math.round((100 * added) / finished)
  const notes = [`${finished} finished and ${added} added in the last ${span} weeks.`]
  if (inflow > 95) notes.push('New items arrive as fast as they are finished, so this backlog may never empty. The forecast caps new work at 95%.')
  if (left > 3000) throw new Error(`${left.toLocaleString('en-US')} open items is a whole history, not a plan. Pick a milestone or a smaller export.`)
  // Without a date to test, ask about the one a simple average would promise.
  const deadline = Math.min(156, Math.max(1, Math.round(left / Math.max((finished / span) * (1 - Math.min(95, inflow) / 100), 0.01))))
  return { settings: { backlog: left, history, growth: Math.min(95, inflow), focus: 100, start: new Date(now).toISOString().slice(0, 10) }, deadline, notes }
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

export async function planFromGithub({ repo, milestone }, { fetcher = fetch, token, now = Date.now(), weeks = 12, pages = 10 } = {}) {
  const get = github(fetcher, token)
  const issues = []
  const scope = milestone ? `milestone=${milestone}&state=all` : `state=all&sort=updated&direction=desc&since=${new Date(now - weeks * WEEK).toISOString()}`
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
    return planFromItems(items, { now, weeks })
  }
  const { data } = await get(`/search/issues?q=${encodeURIComponent(`repo:${repo} is:issue is:open`)}&per_page=1`)
  // A busy repository does not fit in the pages we read. Then use only the days we saw in full.
  const from = more ? time(issues.at(-1).updated_at) : now - weeks * WEEK
  const plan = planFromItems(items, { now, from, weeks, backlog: data.total_count })
  plan.notes.push('Counts every open issue. A milestone gives a more useful date.')
  return plan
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
  const slashed = cells.map((c) => c.trim().match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})\b/))
  const dayFirst = slashed.some((m) => m && +m[1] > 12)
  const monthFirst = slashed.some((m) => m && +m[2] > 12)
  if (slashed.some(Boolean) && dayFirst === monthFirst) throw new Error('Dates like 03/04/26 could be March or April. Export with year-first dates and try again.')
  const year = (y) => (y.length === 2 ? 2000 + +y : +y)
  return cells.map((c, i) => {
    const text = c.trim()
    if (!text) return null
    const named = text.match(/^(\d{1,2})[/ -]([a-z]{3})[a-z]*[/ -](\d{2,4})\b/i)
    let t = NaN
    if (named && MONTHS.includes(named[2].toLowerCase())) t = Date.UTC(year(named[3]), MONTHS.indexOf(named[2].toLowerCase()), +named[1])
    else if (slashed[i]) { const [, a, b, y] = slashed[i]; t = Date.UTC(year(y), (dayFirst ? +b : +a) - 1, dayFirst ? +a : +b) } else t = Date.parse(text)
    if (Number.isNaN(t)) throw new Error(`Cannot read the date "${text.slice(0, 40)}".`)
    return t
  })
}

const CREATED = ['created', 'created at', 'creation date', 'created date', 'date created']
const FINISHED = ['resolved', 'completed', 'completed at', 'resolution date', 'closed at', 'closed', 'done date', 'date closed', 'finished']
const DROPPED = ['canceled', 'cancelled', 'canceled at']
const find = (names, wanted) => wanted.map((w) => names.findIndex((n) => n.toLowerCase() === w)).find((i) => i >= 0) ?? -1
export const guessColumns = (names) => ({ created: find(names, CREATED), finished: find(names, FINISHED), dropped: find(names, DROPPED) })

export function planFromCsv(text, { columns, now = Date.now(), weeks = 12 } = {}) {
  const { names, rows } = parseCsv(text)
  const use = { ...guessColumns(names), ...columns }
  if (use.created < 0 || use.finished < 0) throw Object.assign(new Error('Tell us which columns hold the created and finished dates.'), { names, use })
  const column = (i) => parseDates(rows.map((r) => r[i] ?? ''))
  const [created, closed] = [column(use.created), column(use.finished)]
  const keep = (i) => !(use.dropped >= 0 && rows[i][use.dropped]?.trim())
  return planFromItems(created.map((c, i) => ({ created: c, closed: closed[i] })).filter((_, i) => keep(i)), { now, weeks })
}

export const toHash = (settings) => `#${new URLSearchParams(Object.entries(settings).map(([k, v]) => [k, String(v)]))}`
