// The page: one replayed run on the stage, a thousand runs in the chart.
// Expects WORLD, PRESET (settings chosen at build time), SAY (the page's own words), PAGES
// (the same world in other languages) and the functions from sim.js in scope.
const RUNS = 1000
// The page as it was built, before anything is drawn. "Save a copy" writes this back with new settings.
const ORIGINAL = document.documentElement.outerHTML
// Inside a host's frame (a Claude artifact, a preview pane) links and downloads usually do not work.
const framed = (() => { try { return window.top !== window.self } catch { return true } })()
const $ = (id) => document.getElementById(id)
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props)
  n.append(...kids)
  return n
}
const svg = (tag, attrs = {}, text) => {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v)
  if (text !== undefined) n.textContent = text
  return n
}
const T = (key, values = {}) => SAY[key].replace(/\{(\w+)\}/g, (_, name) => values[name])
const rtl = SAY.dir === 'rtl'
const digits = WORLD.outcome.digits ?? 0
const plain = (x, d = digits) => x.toLocaleString(SAY.locale, { maximumFractionDigits: d })
const num = (x) => (x > (WORLD.outcome.cap ?? Infinity) ? T('moreThan', { x: plain(WORLD.outcome.cap) }) : plain(x))
const spaced = (unit) => (!unit || unit.startsWith('%') ? unit ?? '' : ` ${unit}`)
const show = (p, v) => p.type === 'date' ? (v ? words.dateAfter(v, 0, WORLD.lang) : T('notSet')) : `${v.toLocaleString(SAY.locale)}${spaced(p.unit)}`
const lower = WORLD.outcome.better === 'lower'
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

// ---- settings, shared through the link -------------------------------------------------
const read = (get) => Object.fromEntries(WORLD.params.map((p) => [p.id, parseSetting(p, get(p.id)) ?? parseSetting(p, PRESET[p.id]) ?? p.value]))
const fromHash = new URLSearchParams(location.hash.slice(1))
// Keeping plans needs a website: a file or a frame has no lasting place of its own.
const store = (() => { try { return framed || !/^https?:$/.test(location.protocol) ? null : localStorage } catch { return null } })()
let plan = store && loadPlans(store).find((x) => x.id === fromHash.get('_plan') && x.world === WORLD.id)
// A link to a kept plan holds only its id. Any settings next to it are newer, so they win.
if (plan && !WORLD.params.some((p) => fromHash.has(p.id))) {
  for (const [k, v] of Object.entries(plan.settings)) fromHash.set(k, String(v))
  fromHash.set('_examples', plan.examples.join())
}
let params = read((id) => fromHash.get(id))
// Settings nobody has confirmed: still the example that came with the world.
const examples = new Set(WORLD.params.map((p) => p.id).filter((id) => !(id in PRESET) && (!fromHash.has(id) || fromHash.get('_examples')?.split(',').includes(id)) && WORLD.params.find((p) => p.id === id).type !== 'date'))
const askable = WORLD.params.filter((p) => p.type !== 'date').length
let pinned = null
let pinLabel = T('pinnedPlan')
let touched = false
let result = null
let mood = 'typical'

// ---- layout ----------------------------------------------------------------------------
const stage = el('canvas', { id: 'stage' })
stage.setAttribute('role', 'img')
const scrub = el('input', { type: 'range', min: 0, max: 1000, value: 0 })
scrub.setAttribute('aria-label', T('time'))
const clock = el('span', { className: 'clock' })
const play = el('button', { textContent: T('pause') })
const moods = el('div', { className: 'row' }, ...['unlucky', 'typical', 'lucky'].map((id) => [id, T(id)]).map(([id, label]) => {
  const b = el('button', { textContent: label, onclick: () => { mood = id; replay() } })
  b.dataset.mood = id
  return b
}))
moods.setAttribute('role', 'group')
moods.setAttribute('aria-label', T('which'))

const fields = el('div')
for (const p of WORLD.params) {
  const id = `p-${p.id}`
  const list = p.type === 'list'
  const amount = p.type === 'amount'
  const out = p.type ? el('output', { id: `${id}-out` }) : el('input', { id: `${id}-out`, type: 'number', min: p.min, max: p.max, step: p.step })
  if (!p.type) out.setAttribute('aria-label', T('exact', { label: p.label }))
  const input = el('input', p.type === 'date' ? { id, type: 'date', value: params[p.id] } : list ? { id, type: 'text', value: params[p.id].join(', ') } : amount ? { id, type: 'number', inputMode: 'decimal', min: p.min, max: p.max, step: 'any', value: params[p.id] } : { id, type: 'range', min: p.min, max: p.max, step: p.step, value: params[p.id] })
  const unit = p.type ? '' : (p.unit ?? '')
  const label = el('div', { className: 'head' }, el('label', { htmlFor: id, textContent: p.label }), el('span', {}, out, unit && el('span', { textContent: unit.startsWith('%') || !unit ? unit : ` ${unit}` })))
  const problem = el('div', { className: 'soft', role: 'alert' })
  const guess = el('div', { className: 'guess', id: `${id}-guess`, textContent: T('example') })
  const change = (from) => {
    const v = parseSetting(p, from.value)
    from.setAttribute('aria-invalid', String(v === null))
    problem.textContent = v !== null ? '' : `${list ? T('useList') : T('useRange', { min: plain(p.min), max: plain(p.max) })} ${T('stillOld')}`
    if (v === null) return
    examples.delete(p.id)
    params = { ...params, [p.id]: v }
    if (from === out) input.value = v
    sync(from)
    later()
  }
  input.addEventListener('input', () => change(input))
  if (!p.type) out.addEventListener('input', () => change(out))
  fields.append(el('div', { className: 'field' }, label, input, problem, guess, ...(p.help ? [el('div', { className: 'soft', textContent: p.help })] : [])))
}
const sync = (typing) => {
  for (const p of WORLD.params) {
    const out = $(`p-${p.id}-out`)
    if (!p.type) { if (out !== typing) { out.value = params[p.id]; out.setAttribute('aria-invalid', 'false') } } else out.textContent = p.type === 'list' ? `${params[p.id].length} ${p.of ?? T('values')}` : show(p, params[p.id])
  }
  for (const p of WORLD.params) if (!p.type) $(`p-${p.id}`).setAttribute('aria-valuetext', show(p, params[p.id]))
  // On an untouched demo everything is an example, so one note says it. After that, flag each one.
  for (const p of WORLD.params) $(`p-${p.id}-guess`).hidden = examples.size === askable || !examples.has(p.id)
  demoNote.hidden = examples.size !== askable
}

const demoNote = el('p', { className: 'guess', textContent: T('examples') })
const hero = el('div', { className: 'hero' })
const heroNote = el('div', { className: 'soft' })
const inTen = el('div')
const verdict = el('p', { className: 'verdict' })
// Read out as one sentence once the numbers settle, not at every step of a slider.
const spoken = el('p', { className: 'unseen', role: 'status' })
const change = el('p', { className: 'soft' })
const lever = el('p', { className: 'verdict' })
const chart = el('div')
const legend = el('div', { className: 'soft' })
const pin = el('button', { textContent: T('pin'), onclick: () => { touched = true; pinned = pinned ? null : result; pinLabel = T('pinnedPlan'); draw() } })
const copy = (button, text) => {
  const label = button.textContent
  const done = (ok) => { button.textContent = T(ok ? 'copied' : 'copyFailed'); setTimeout(() => { button.textContent = label }, 1400) }
  const old = () => {
    const area = el('textarea', { value: text })
    document.body.append(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    done(ok)
  }
  navigator.clipboard ? navigator.clipboard.writeText(text).then(() => done(true), old) : old()
}
const link = () => {
  const q = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))
  if (examples.size) q.set('_examples', [...examples].join())
  return `${location.href.split('#')[0]}#${q}`
}
/** This page's own address also remembers which kept plan is open. A link for others does not. */
const ownLink = () => `${link()}${plan ? `&_plan=${plan.id}` : ''}`
const goalParam = WORLD.params.find((p) => p.id === WORLD.goal)
const goalText = () => show(goalParam, result.params[WORLD.goal])
const compared = () => T('compare', { label: pinLabel, chance: pct(pinned.s.chance), value: `${num(pinned.s.p50)}${spaced(WORLD.outcome.unit)}` })
const summaryText = () => [
  `*${WORLD.title}*`,
  [verdictOf(WORLD, result.s, result.params), leverText].filter(Boolean).join(' '),
  T('chanceLine', { goal: goalText(), chance: pct(result.s.chance), from: num(result.s.p10), to: `${num(result.s.p90)}${spaced(WORLD.outcome.unit)}` }),
  ...(pinned ? [compared()] : []),
  T('inputs', { list: WORLD.params.map((p) => `${p.label.toLocaleLowerCase(WORLD.lang)} ${p.type === 'list' ? result.params[p.id].join('/') : show(p, result.params[p.id])}${examples.has(p.id) ? T('exampleMark') : ''}`).join('; ') }),
  T('leftOut', { list: WORLD.missing.join('; ').toLocaleLowerCase(WORLD.lang) }),
  T('notPromise', { n: plain(RUNS) }),
].join('\n')
const slack = el('button', { textContent: T('copySummary'), className: 'primary' })
slack.onclick = () => copy(slack, summaryText())
const share = el('button', { textContent: T('copyLink') })
share.onclick = () => copy(share, link())
share.hidden = framed || !/^https?:$/.test(location.protocol) // elsewhere the link would open for nobody else
const save = el('button', { textContent: T('saveCopy') })
save.hidden = framed
save.onclick = () => {
  const settings = Object.fromEntries(Object.entries(result.params).filter(([k]) => !examples.has(k)))
  const json = JSON.stringify(settings).replaceAll('<', '\\u003c')
  const page = `<!doctype html>\n${ORIGINAL.replace(/^const PRESET = .*$/m, () => `const PRESET = ${json}`)}\n</body>\n</html>\n`
  const a = el('a', { href: URL.createObjectURL(new Blob([page], { type: 'text/html' })), download: `${WORLD.id}.html` })
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

// ---- plans to come back to -------------------------------------------------------------
const shelf = el('section', { className: 'panel shelf', hidden: !store })
const shelfSays = el('p', { className: 'soft', role: 'status' })
const dayText = (day) => new Date(`${day}T12:00`).toLocaleDateString(SAY.locale, { day: 'numeric', month: 'short', year: 'numeric' })
function keep(name) {
  const next = { id: plan?.id ?? Math.random().toString(36).slice(2, 10).padEnd(8, '0'), world: WORLD.id, name, settings: result.params, examples: [...examples] }
  const ok = keepPlan(store, { ...next, day: dayOf(new Date()), chance: result.s.chance })
  if (ok) {
    plan = loadPlans(store).find((x) => x.id === next.id)
    history.replaceState(null, '', ownLink())
  }
  drawShelf()
  shelfSays.textContent = T(ok ? 'kept' : 'noRoom')
}
function remind(every) {
  // The plan may be gone by then, so the link holds the numbers and the name too.
  const text = reminder({ id: plan.id, name: `${plan.name}: ${WORLD.title}`, link: `${ownLink()}&_name=${encodeURIComponent(plan.name)}`, every, now: new Date() })
  const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/calendar' })), download: `${WORLD.id}.ics` })
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
/** Reads "2,600" as well as 2600, and refuses anything unclear. */
const oneNumber = (raw) => {
  const t = latin(raw.trim())
  const v = /^\d{1,3}([,،]\d{2,3})*[,،]\d{3}$/.test(t) ? Number(t.replace(/[,،]/g, '')) : t ? Number(t) : NaN
  return Number.isFinite(v) && v >= 0 ? v : null
}
function drawShelf() {
  if (!store) return
  shelfSays.textContent = ''
  shelf.inert = !result // nothing to keep until the first answer is in
  const form = (label, button, go, value = '') => {
    const input = el('input', { type: 'text', value, maxLength: 60, autocomplete: 'off' })
    const f = el('form', { className: 'row' }, el('label', {}, label, input), el('button', { textContent: button }))
    f.onsubmit = (event) => { event.preventDefault(); go(input) }
    return f
  }
  if (!plan) {
    const asked = form(T('planName'), T('keep'), (input) => { if (input.value.trim()) keep(input.value.trim()); else input.focus() }, (fromHash.get('_name') ?? '').slice(0, 60))
    shelf.replaceChildren(el('h2', { textContent: T('again') }), asked, el('p', { className: 'soft', textContent: T('keepNote') }), shelfSays)
    return
  }
  const last = plan.log.at(-1)
  const add = WORLD.params.filter((p) => p.type === 'list' && !examples.has(p.id)).map((p) => form(T('newest', { label: p.label }), T('add'), (input) => {
    const v = oneNumber(input.value)
    input.setAttribute('aria-invalid', String(v === null))
    if (v === null) { shelfSays.textContent = T('useRange', { min: 0, max: plain(1e9) }); return input.focus() }
    apply({ [p.id]: [...params[p.id], v].slice(-200) })
    input.value = shelfSays.textContent = ''
  }))
  const gone = el('button', { textContent: T('delete') })
  gone.onclick = () => {
    if (gone.textContent !== T('deleteSure')) { gone.textContent = T('deleteSure'); return }
    if (!dropPlan(store, plan.id)) return
    plan = undefined
    history.replaceState(null, '', ownLink())
    drawShelf()
    shelf.querySelector('input').focus()
  }
  shelf.replaceChildren(
    el('h2', { textContent: plan.name }),
    el('p', { textContent: T('then', { day: dayText(last.day), chance: pct(last.chance) }) }),
    ...(plan.log.length > 1 ? [el('details', {}, el('summary', { textContent: T('answers') }), el('ul', {}, ...plan.log.toReversed().map((r) => el('li', { textContent: `${dayText(r.day)}: ${pct(r.chance)}` }))))] : []),
    ...add,
    el('div', { className: 'row' }, el('button', { textContent: T('update'), className: 'primary', onclick: () => keep(plan.name) }), gone),
    el('h3', { textContent: T('remind') }),
    el('div', { className: 'row' }, ...[['weekly', 'WEEKLY'], ['monthly', 'MONTHLY']].map(([key, every]) => el('button', { textContent: T(key), onclick: () => remind(every) }))),
    el('p', { className: 'soft', textContent: `${T('keepNote')} ${T('remindNote')}` }), shelfSays)
}

let answer
const section = (title, items) => el('section', {}, el('h2', { textContent: title }), el('ul', {}, ...items.map((t) => el('li', { textContent: t }))))
const checkList = el('ul', {}, ...WORLD.checks.map((c) => el('li', { textContent: c.name })))
const checkButton = el('button', { textContent: T('runChecks') })
checkButton.onclick = async () => {
  checkButton.disabled = true
  for (const [i, c] of WORLD.checks.entries()) {
    const n = c.runs ?? 400
    let sum = 0
    let began = performance.now()
    for (let k = 0; k < n; k++) {
      sum += c.measure(runOne(WORLD, { ...defaults(WORLD), ...c.params }, k))
      if (performance.now() - began > 14) { began = performance.now(); await new Promise((r) => setTimeout(r)) }
    }
    const got = sum / n
    const ok = Math.abs(got - c.expected) <= c.tolerance
    checkList.children[i].textContent = `${ok ? '✓' : `✗ ${T('failed')}`} ${c.name}. ${T('checked', { a: plain(c.expected, 2), b: plain(got, 2) })}`
  }
  checkButton.disabled = false
}
const details = el('details', {}, el('summary', { textContent: T('showNumbers') }), el('div', { id: 'table' }))
const tip = el('div', { id: 'tip' })
// The way to the other questions, and this one in other languages. Only on the website: a saved copy has no neighbours.
const tongues = el('nav', { className: 'row tongues', hidden: framed || !PAGES.length || !/^https?:$/.test(location.protocol) }, el('a', { href: HOME, textContent: T('more') }), ...(PAGES.length < 2 ? [] : PAGES).map((x) => {
  const a = el('a', { href: x.href, lang: x.lang, hreflang: x.lang, textContent: x.name })
  if (x.lang === (WORLD.lang ?? 'en')) a.setAttribute('aria-current', 'page')
  a.onclick = () => { a.href = `${x.href}#${ownLink().split('#')[1]}` }
  return a
}))
tongues.setAttribute('aria-label', `${T('more')}, ${T('language')}`)
document.body.append(el('main', {}, tongues, spoken,
  el('header', {}, el('h1', { textContent: WORLD.title }), el('div', { className: 'row' }, save, share, slack)),
  el('div', { className: 'grid' },
    el('div', { className: 'left' },
      el('section', { className: 'panel stage' }, stage, el('div', { className: 'row bar' }, play, scrub, clock, moods)),
      answer = el('section', { className: 'panel answer' },
        el('div', {}, hero, heroNote, inTen, verdict, lever, change, pin),
        el('div', {}, el('h2', { textContent: T('across', { label: WORLD.outcome.label, n: plain(RUNS) }) }), legend, chart, details))),
    el('section', { className: 'panel plan' }, el('h2', { textContent: T('change') }), demoNote, fields),
    shelf),
  el('div', { className: 'panel notes' },
    section(T('assumes'), WORLD.assumptions),
    section(T('leaves'), WORLD.missing),
    el('section', {}, el('h2', { textContent: T('checkModel') }), checkList, checkButton))), tip)

// ---- running ---------------------------------------------------------------------------
// On a phone the sliders sit far below the answer, so a small copy of it follows along.
const follow = el('div', { id: 'follow', hidden: true })
follow.setAttribute('aria-hidden', 'true') // `spoken` already reads it out
document.body.append(follow)
if (!framed) new IntersectionObserver(([x]) => { follow.hidden = x.isIntersecting || x.boundingClientRect.top > 0 }).observe(hero)
let ticket = 0
let timer = 0
const busy = (on) => { for (const b of [pin, slack, share, save, ...shelf.querySelectorAll('button')]) b.disabled = on; answer.style.opacity = follow.style.opacity = on ? 0.55 : 1 }
const later = () => { ticket++; busy(true); clearTimeout(timer); timer = setTimeout(run, 90) }
async function run() {
  const mine = ++ticket
  const p = params
  const outcomes = []
  let pause = performance.now()
  for (let i = 0; i < RUNS; i++) {
    outcomes.push(runOne(WORLD, p, i).outcome)
    if (performance.now() - pause > 14) {
      await new Promise((r) => setTimeout(r))
      if (mine !== ticket) return
      pause = performance.now()
    }
  }
  result = { params: p, outcomes, s: summarise(WORLD, p, outcomes) }
  if (WORLD.baseline && !touched) {
    const base = { ...p, ...WORLD.baseline.params }
    pinLabel = WORLD.baseline.label
    const same = Object.keys(WORLD.baseline.params).every((k) => base[k] === p[k])
    pinned = same ? null : evaluate(base, 400)
  }
  if (!framed) try { history.replaceState(null, '', ownLink()) } catch { /* some viewers block it */ }
  leverText = lever.textContent = ''
  draw()
  replay()
  busy(false)
  shelf.inert = false
  const text = await findLever(WORLD, p, async () => { await new Promise((done) => setTimeout(done)); return mine === ticket }, SAY)
  if (mine !== ticket) return
  leverText = lever.textContent = text
  spoken.textContent = [`${hero.textContent} ${heroNote.textContent}.`, verdict.textContent, text].join(' ')
  tell()
}

const evaluate = (p, n) => {
  const outcomes = simulateMany(WORLD, p, n)
  return { params: p, outcomes, s: summarise(WORLD, p, outcomes) }
}
let leverText = ''
let tell = () => {}

const pct = (x) => (x > 0.99 && x < 1 ? T('over', { x: '99%' }) : x > 0 && x < 0.01 ? T('under', { x: '1%' }) : `${Math.round(100 * x)}%`)
// Counts out of ten are easier to picture than a percentage.
const tenths = (x) => (x === 0 || x === 1 ? '' : x < 0.1 ? T('underOne') : x > 0.9 ? T('overNine') : T('inTen', { n: Math.round(10 * x) }))
function draw() {
  const { s, params } = result
  hero.textContent = pct(s.chance)
  heroNote.textContent = T('heroNote', { label: goalParam.label, goal: goalText() })
  inTen.textContent = tenths(s.chance)
  follow.replaceChildren(el('strong', { textContent: hero.textContent }), ` ${T('goalAt', { x: goalText() })}`)
  verdict.textContent = verdictOf(WORLD, s, params)
  pin.textContent = T(pinned ? 'unpin' : 'pin')
  change.textContent = pinned ? `${compared()} ${T('now', { chance: pct(s.chance), value: `${num(s.p50)}${spaced(WORLD.outcome.unit)}` })}` : ''
  histogram()
}

function histogram() {
  const sets = [result, ...(pinned ? [pinned] : [])]
  const goal = result.params[WORLD.goal]
  const all = sets.flatMap((r) => r.outcomes)
  const whole = all.every(Number.isInteger) && Number.isInteger(goal)
  const ends = sets.flatMap((r) => { const o = Float64Array.from(r.outcomes).sort(); return [quantile(o, 0.005), quantile(o, 0.995)] })
  const range = Math.max(...ends) - Math.min(...ends) || 1
  const unit = 10 ** Math.floor(Math.log10(range / 24))
  let step = unit * [1, 2, 5, 10].find((k) => (unit * k * 24) >= range)
  if (whole) step = Math.max(1, Math.round(step))
  // Bins are counted from the goal, so no bar mixes hits and misses.
  const slot = (x) => (lower ? Math.ceil((x - goal) / step - 1e-9) : Math.floor((x - goal) / step + 1e-9))
  const met = (i) => (lower ? i <= 0 : i >= 0)
  const hits = (x) => (lower ? x <= goal : x >= goal)
  let [first, final] = [slot(Math.min(...ends)), slot(Math.max(...ends))]
  const other = lower ? 1 : -1
  if (all.some(hits)) { first = Math.min(first, 0); final = Math.max(final, 0) }
  if (all.some((x) => !hits(x))) { first = Math.min(first, other); final = Math.max(final, other) }
  const count = final - first + 1
  const bins = sets.map((r) => {
    const b = new Array(count).fill(0)
    for (const x of r.outcomes) b[Math.min(final, Math.max(first, slot(x))) - first] += RUNS / r.outcomes.length
    return b
  })
  const places = Math.max(0, -Math.floor(Math.log10(step) + 1e-9))
  const from = (i) => goal + (first + i - (lower ? 1 : 0)) * step
  const W = Math.max(260, chart.clientWidth || 560)
  const [H, base] = [214, 176]
  const top = Math.max(...bins.flat())
  const w = W / count
  const y = (n) => base - (n / top) * (base - 24)
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': T('chartLabel', { label: WORLD.outcome.label, chance: pct(result.s.chance), from: num(result.s.p10), to: num(result.s.p90) }) })
  root.append(svg('line', { x1: 0, x2: W, y1: base, y2: base, stroke: 'var(--axis)' }))
  const name = (i) => {
    const floor = WORLD.outcome.floor ?? -Infinity
    let [a, b] = whole ? (lower ? [from(i) + 1, from(i) + step] : [from(i), from(i) + step - 1]) : [from(i), from(i) + step]
    if (b <= floor) return plain(floor, places)
    a = Math.max(a, floor)
    if (i === count - 1 && all.some((x) => slot(x) > final)) return T('orMore', { x: plain(a, places) })
    if (i === 0 && all.some((x) => slot(x) < first)) return T('orLess', { x: plain(b, places) })
    return a === b ? plain(a, places) : T('range', { a: plain(a, places), b: plain(b, places) })
  }
  const mark = (i) => {
    const text = plain(Math.max(WORLD.outcome.floor ?? -Infinity, whole && lower ? from(i) + 1 : from(i)), places)
    const half = text.length * 3.6 // keeps the first and last label inside the chart
    return svg('text', { x: Math.min(W - half, Math.max(half, i * w + w / 2)), y: base + 18, 'text-anchor': 'middle' }, text)
  }
  const meets = (i) => met(first + i)
  const part = (n) => `${plain((100 * n) / RUNS, 1)}%`
  bins[0].forEach((n, i) => {
    if (n) {
      const h = base - y(n)
      const r = Math.min(4, h, w / 3)
      const [x0, x1] = [i * w + 1, (i + 1) * w - 1]
      root.append(svg('path', { d: `M${x0} ${base}V${y(n) + r}Q${x0} ${y(n)} ${x0 + r} ${y(n)}H${x1 - r}Q${x1} ${y(n)} ${x1} ${y(n) + r}V${base}Z`, fill: meets(i) ? 'var(--main)' : 'var(--muted)' }))
    }
    if (i % Math.ceil((count * 46) / W) === 0) root.append(mark(i))
  })
  if (pinned) {
    const d = bins[1].map((n, i) => `${i ? 'L' : 'M'}${i * w} ${y(n)}H${(i + 1) * w}`).join('')
    root.append(svg('path', { d, fill: 'none', stroke: 'var(--before)', 'stroke-width': 2 }))
  }
  const gx = ((lower ? 1 : 0) - first) * w
  if (gx >= 0 && gx <= W) {
    root.append(svg('line', { x1: gx, x2: gx, y1: 12, y2: base, stroke: 'var(--ink)', 'stroke-dasharray': '4 4' }))
    root.append(svg('text', { x: gx + (gx > W * 0.75 ? -6 : 6), y: 14, 'text-anchor': gx > W * 0.75 ? 'end' : 'start', style: 'fill:var(--ink);font-weight:700' }, T('goalAt', { x: plain(goal, 2) })))
  }
  bins[0].forEach((n, i) => {
    const hit = svg('rect', { x: i * w, y: 0, width: w, height: base, fill: 'transparent' })
    hit.addEventListener('pointermove', (e) => {
      tip.textContent = `${T('tip', { range: `${name(i)}${spaced(WORLD.outcome.unit)}`, share: part(n) })}${pinned ? T('tipPinned', { share: part(bins[1][i]) }) : ''}`
      tip.style.opacity = 1
      tip.style.left = `${Math.min(innerWidth - tip.offsetWidth - 8, e.clientX + 12)}px`
      tip.style.top = `${e.clientY - 40}px`
    })
    hit.addEventListener('pointerleave', () => { tip.style.opacity = 0 })
    root.append(hit)
  })
  root.append(svg('text', { x: W / 2, y: H - 4, 'text-anchor': 'middle' }, `${WORLD.outcome.label}`))
  chart.replaceChildren(root)
  const key = (color, text) => { const i = el('i'); i.style.background = color; return el('span', { className: 'key' }, i, text) }
  legend.replaceChildren(key('var(--main)', T('hits')), key('var(--muted)', T('misses')), ...(pinned ? [key('var(--before)', pinLabel)] : []))
  $('table').replaceChildren(el('table', {},
    el('tr', {}, ...[WORLD.outcome.label, T('share'), ...(pinned ? [T('pinned')] : [])].map((t) => el('th', { scope: 'col', textContent: t }))),
    ...bins[0].map((n, i) => el('tr', {}, ...[name(i), part(n), ...(pinned ? [part(bins[1][i])] : [])].map((t) => el('td', { textContent: t }))))))
}

// ---- the stage -------------------------------------------------------------------------
let film = null
let at = 0
let playing = !calm
const LENGTH = 16 // seconds
function replay() {
  for (const b of moods.children) b.setAttribute('aria-pressed', String(b.dataset.mood === mood))
  const r = runOne(WORLD, result.params, result.s.replay[mood], true)
  let events = r.events.slice().sort((a, b) => a.t - b.t)
  let each = r.each ?? 1
  const ids = new Set(events.map((e) => e.id))
  if (ids.size > 420) { // Draw a fair sample of a very large run.
    const keep = Math.ceil(ids.size / 420)
    events = events.filter((e) => e.id % keep === 0)
    each *= keep
  }
  const count = {}
  const where = new Map()
  const most = {}
  for (const e of events) {
    if (where.has(e.id)) count[where.get(e.id)]--
    where.set(e.id, e.at)
    count[e.at] = (count[e.at] ?? 0) + 1
    most[e.at] = Math.max(most[e.at] ?? 0, count[e.at])
  }
  film = { events, most, each, end: r.end, outcome: r.outcome, goal: result.params[WORLD.goal], pos: new Map() }
  at = calm ? 1 : 0
  setPlaying(!calm)
  stage.setAttribute('aria-label', T('run', { luck: T(mood), label: WORLD.outcome.label, value: `${num(r.outcome)}${spaced(WORLD.outcome.unit)}`, places: placesAt(1) }))
  describe()
}
/** Where everything is at one moment, in words: the animation for someone who cannot see it. */
const placesAt = (at) => {
  const now = new Map()
  for (const e of film.events) { if (e.t > at * film.end * 1.0001) break; now.set(e.id, e.at) }
  const n = {}
  for (const x of now.values()) n[x] = (n[x] ?? 0) + 1
  return WORLD.stations.map((s) => `${s.label} ${plain(Math.round((n[s.id] ?? 0) * film.each), 0)}`).join(', ')
}
const describe = () => scrub.setAttribute('aria-valuetext', `${WORLD.clock(at * film.end)}. ${placesAt(at)}`)
const setPlaying = (on) => { playing = on; play.textContent = T(on ? 'pause' : at >= 1 ? 'replay' : 'play'); if (!on && film) describe() }
play.onclick = () => { if (at >= 1) { at = 0; film?.pos.clear() } setPlaying(!playing) }
scrub.oninput = () => { at = scrub.value / 1000; setPlaying(false) }
// A thousand tiny steps is a long way by keyboard. Arrows move a fiftieth of the run.
scrub.onkeydown = (e) => {
  const step = { ArrowRight: rtl ? -1 : 1, ArrowUp: 1, ArrowLeft: rtl ? 1 : -1, ArrowDown: -1 }[e.key]
  if (!step) return
  e.preventDefault()
  at = Math.min(1, Math.max(0, at + step / 50))
  setPlaying(false)
}

const ctx = stage.getContext('2d')
let ink = {}
const readInk = () => {
  const s = getComputedStyle(document.documentElement)
  for (const k of ['main', 'before', 'muted', 'good', 'slab', 'side', 'ink', 'soft', 'sky', 'axis', 'page']) ink[k] = s.getPropertyValue(`--${k}`).trim()
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readInk)
new MutationObserver(readInk).observe(document.documentElement, { attributeFilter: ['data-theme'] })
readInk()

function place(width) {
  const cols = width < 560 ? 2 : WORLD.stations.length
  const rows = Math.ceil(WORLD.stations.length / cols)
  const cell = width / cols
  const height = rows === 1 ? Math.min(400, Math.max(290, width * 0.42)) : rows * 190
  const row = height / rows
  const skew = Math.min(46, cell * 0.16)
  return { height, slabs: WORLD.stations.map((s, i) => {
    const w = cell - skew - cell * 0.1
    return { ...s, x: (rtl ? cols - 1 - (i % cols) : i % cols) * cell + cell * 0.05, y: Math.floor(i / cols) * row + row * 0.3, w, h: row * 0.56, skew }
  }) }
}
const spot = (slab, i, most) => {
  const ratio = slab.w / (slab.h * 1.25)
  const cols = Math.max(4, Math.ceil(Math.sqrt(Math.max(most, 1) * ratio)))
  const rows = Math.max(3, Math.ceil(most / cols))
  const u = ((i % cols) + 0.5) / cols
  const v = (Math.floor(i / cols) + 0.5) / rows
  return { x: slab.x + slab.skew * (1 - v) + u * slab.w, y: slab.y + v * slab.h, size: Math.min(26, (slab.w / cols) * 0.7, (slab.h / rows) * 0.8) }
}
const toneOf = (station, e) => (station.tone === 'good' ? ink.good : station.tone === 'lost' ? ink.muted : station.tone === 'wait' || e.flag ? ink.before : ink.main)

function piece(x, y, size, lift, color, faded) {
  ctx.globalAlpha = faded ? 0.75 : 1
  ctx.fillStyle = 'rgba(0,0,0,.16)'
  ctx.beginPath(); ctx.ellipse(x + size * 0.12, y, size * 0.5, size * 0.2, 0, 0, 7); ctx.fill()
  y -= lift
  ctx.fillStyle = color
  if (WORLD.piece === 'card') {
    const [w, h] = [size * 0.95, size * 0.72]
    ctx.beginPath(); ctx.roundRect(x - w / 2, y - h, w, h, size * 0.14); ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,.75)'
    ctx.fillRect(x - w * 0.32, y - h * 0.72, w * 0.64, h * 0.12)
    ctx.fillRect(x - w * 0.32, y - h * 0.44, w * 0.4, h * 0.12)
  } else {
    ctx.beginPath(); ctx.moveTo(x - size * 0.4, y); ctx.quadraticCurveTo(x - size * 0.34, y - size * 0.85, x, y - size * 0.85)
    ctx.quadraticCurveTo(x + size * 0.34, y - size * 0.85, x + size * 0.4, y); ctx.closePath(); ctx.fill()
    ctx.beginPath(); ctx.arc(x, y - size * 1.02, size * 0.3, 0, 7); ctx.fill()
  }
  ctx.globalAlpha = 1
}

let last = 0
function frame(now) {
  requestAnimationFrame(frame)
  const dt = Math.min(0.05, (now - last) / 1000)
  last = now
  if (!film || document.hidden) return
  if (playing) { at = Math.min(1, at + dt / LENGTH); if (at >= 1) setPlaying(false) }
  scrub.value = Math.round(at * 1000)
  const t = at * film.end * 1.0001
  clock.textContent = WORLD.clock(Math.min(t, film.end))

  const width = stage.clientWidth
  const { height, slabs } = place(width)
  const dpr = Math.min(2, devicePixelRatio || 1)
  if (stage.width !== Math.round(width * dpr) || stage.height !== Math.round(height * dpr)) {
    stage.width = Math.round(width * dpr); stage.height = Math.round(height * dpr); stage.style.height = `${height}px`
    film.pos.clear()
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, height)
  ctx.direction = SAY.dir

  const now_ = new Map()
  for (const e of film.events) { if (e.t > t) break; now_.delete(e.id); now_.set(e.id, e) }
  const groups = Object.fromEntries(slabs.map((s) => [s.id, []]))
  for (const e of now_.values()) groups[e.at].push(e)

  for (const s of slabs) {
    const depth = 12
    const path = (dy) => { ctx.beginPath(); ctx.moveTo(s.x + s.skew, s.y + dy); ctx.lineTo(s.x + s.skew + s.w, s.y + dy); ctx.lineTo(s.x + s.w, s.y + s.h + dy); ctx.lineTo(s.x, s.y + s.h + dy); ctx.closePath() }
    ctx.lineJoin = 'round'
    ctx.fillStyle = ctx.strokeStyle = ink.side; ctx.lineWidth = 10
    path(depth); ctx.fill(); ctx.stroke()
    ctx.fillStyle = ctx.strokeStyle = ink.slab
    path(0); ctx.fill(); ctx.stroke()
    ctx.textAlign = 'left'
    ctx.fillStyle = ink.ink
    ctx.font = `800 ${width < 700 ? 20 : 26}px ui-rounded, system-ui`
    ctx.fillText(Math.round(groups[s.id].length * film.each).toLocaleString(SAY.locale), s.x + s.skew, s.y - 32)
    ctx.fillStyle = ink.soft
    ctx.font = '600 13px ui-rounded, system-ui'
    ctx.fillText(s.label, s.x + s.skew, s.y - 15, s.w)
  }
  const pieces = []
  for (const s of slabs) groups[s.id].forEach((e, i) => {
    const to = spot(s, i, film.most[s.id])
    let p = film.pos.get(e.id)
    if (!p) film.pos.set(e.id, (p = { x: to.x, y: to.y, at: s.id, hop: 1 }))
    if (p.at !== s.id) { p.at = s.id; p.hop = 0 }
    const k = playing ? 1 - Math.exp(-dt * 7) : 1
    p.x += (to.x - p.x) * k
    p.y += (to.y - p.y) * k
    p.hop = playing ? Math.min(1, p.hop + dt * 2) : 1
    pieces.push([p, to.size, toneOf(s, e), s.tone === 'lost'])
  })
  pieces.sort((a, b) => a[0].y - b[0].y)
  for (const [p, size, color, faded] of pieces) piece(p.x, p.y + size * 0.35, size, Math.sin(p.hop * Math.PI) * 26, color, faded)
  if (at >= 1) {
    const hit = lower ? film.outcome <= film.goal : film.outcome >= film.goal
    const close = film.outcome !== film.goal && num(film.outcome) === num(film.goal)
    const text = `${T(hit ? 'goalHit' : 'goalMissed')}: ${close ? plain(film.outcome, digits + 1) : num(film.outcome)}${spaced(WORLD.outcome.unit)}`
    ctx.font = '800 17px ui-rounded, system-ui'
    ctx.textAlign = 'center'
    const w = ctx.measureText(text).width + 32
    ctx.fillStyle = ink.ink; ctx.beginPath(); ctx.roundRect(width / 2 - w / 2, 10, w, 34, 17); ctx.fill()
    ctx.fillStyle = ink.page; ctx.fillText(text, width / 2, 33)
  }
  if (film.each > 1.01) {
    ctx.fillStyle = ink.soft; ctx.font = '12px ui-rounded, system-ui'; ctx.textAlign = 'right'
    ctx.fillText(T(WORLD.piece === 'card' ? 'eachItem' : 'eachPerson', { n: plain(film.each, 0) }), width - 12, height - 10)
  }
}

addEventListener('resize', () => result && histogram())
// A link pasted into a tab that already shows this page only changes the hash.
addEventListener('hashchange', () => { if (!framed) location.reload() })
/** Takes settings from outside the page. Anything unusable is left as it was. */
function apply(settings) {
  for (const p of WORLD.params) {
    const v = p.id in settings ? parseSetting(p, settings[p.id]) : null
    if (v === null) continue
    params = { ...params, [p.id]: v }
    examples.delete(p.id)
    $(`p-${p.id}`).value = p.type === 'list' ? v.join(', ') : v
  }
  sync()
  later()
}

// Claude reloads an open artifact when it is republished. Keep what the viewer had set.
const hot = window.claude?.hot
hot?.snapshot?.(() => ({ settings: Object.fromEntries(Object.entries(params).filter(([k]) => !examples.has(k))) }))
hot?.ready?.((kept) => kept?.settings && apply(kept.settings))
if (framed) joinChat()
sync()
drawShelf()
run()
requestAnimationFrame(frame)

// ---- inside a chat (MCP Apps, spec 2026-01-26) -----------------------------------------
// The host sends the settings the assistant chose. We send back what the user changes, so
// the assistant can talk about the simulation that is on the screen.
function joinChat() {
  const waiting = new Map()
  let next = 1
  let told = ''
  const post = (message) => window.parent.postMessage({ jsonrpc: '2.0', ...message }, '*')
  const ask = (method, params) => new Promise((done) => { waiting.set(next, done); post({ id: next++, method, params }) })
  const theme = (context) => { if (context?.theme === 'dark' || context?.theme === 'light') document.documentElement.dataset.theme = context.theme }
  addEventListener('message', (event) => {
    const m = event.data
    if (event.source !== window.parent || m?.jsonrpc !== '2.0') return
    if (m.id !== undefined && !m.method) { waiting.get(m.id)?.(m.result); waiting.delete(m.id) }
    if (m.method === 'ui/notifications/tool-input' && m.params?.arguments) apply(m.params.arguments)
    if (m.method === 'ui/notifications/tool-result' && m.params?.structuredContent?.settings) apply(m.params.structuredContent.settings)
    if (m.method === 'ui/notifications/host-context-changed') theme(m.params)
    if (m.method === 'ui/resource-teardown') post({ id: m.id, result: {} })
  })
  ask('ui/initialize', { appInfo: { name: 'simulate-anything', version: '1' }, appCapabilities: {}, protocolVersion: '2026-01-26' }).then((host) => {
    if (!host) return
    document.body.classList.add('chat')
    theme(host.hostContext)
    post({ method: 'ui/notifications/initialized' })
    new ResizeObserver(() => post({ method: 'ui/notifications/size-changed', params: { width: document.body.scrollWidth, height: document.querySelector('main').offsetHeight } })).observe(document.querySelector('main'))
    if (host.hostCapabilities?.updateModelContext) {
      tell = () => {
        const text = summaryText()
        if (text !== told) ask('ui/update-model-context', { content: [{ type: 'text', text }] })
        told = text
      }
    }
  })
}
