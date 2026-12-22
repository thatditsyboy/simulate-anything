// The "use my data" page. Expects import.js in scope.
const $ = (id) => document.getElementById(id)
const say = (text) => { $('say').textContent = text }
let text = ''
let target = null

function found({ settings, deadline, notes, test, refills }) {
  const weeks = settings.history.length
  const pace = settings.history.reduce((a, b) => a + b, 0) / weeks
  $('what').textContent = `${settings.backlog} item${settings.backlog === 1 ? '' : 's'} left. Your team finishes about ${pace.toFixed(1)} a week.`
  $('test').textContent = backtestWords(test)
  $('notes').textContent = notes.filter((n) => n !== backtestWords(test)).join(' ')
  $('when').href = `ship-date.html${toHash({ ...settings, deadline })}`
  $('much').href = `how-much.html${toHash({ history: settings.history, focus: 100, start: settings.start, weeks: 8, promise: Math.min(500, Math.max(1, Math.round(pace * 8))) })}`
  // Lead with the question this history can answer.
  $('when').classList.toggle('primary', !refills)
  $('much').classList.toggle('primary', refills)
  $(refills ? 'much' : 'when').parentElement.prepend($(refills ? 'much' : 'when'))
  $('found').hidden = false
  say('')
  $(refills ? 'much' : 'when').focus()
}
const attempt = async (work) => {
  $('found').hidden = true
  document.body.setAttribute('aria-busy', 'true')
  try { await work() } catch (e) { say(e instanceof TypeError ? 'Could not reach GitHub. Check your connection.' : e.message) }
  document.body.removeAttribute('aria-busy')
}

$('gh').onsubmit = (event) => {
  event.preventDefault()
  $('pick').hidden = true
  attempt(async () => {
    target = parseRepo($('repo').value)
    say('Reading the project…')
    if (target.milestone) return found(await planFromGithub(target))
    const list = await listMilestones(target.repo)
    $('scope').replaceChildren(...list.map((m) => new Option(`${m.title} (${m.open} open)`, m.number)), new Option('Every open issue', ''))
    $('pick').hidden = false
    say(list.length ? '' : 'No open milestones here, so this uses every open issue.')
  })
}
$('go').onclick = () => attempt(async () => {
  say('Counting finished work…')
  found(await planFromGithub({ repo: target.repo, milestone: Number($('scope').value) || undefined }))
})

const read = (file) => attempt(async () => {
  if (!file) return
  if (file.size > 30e6) throw new Error('That file is over 30 MB. Export fewer columns.')
  text = await file.text()
  const { names } = parseCsv(text)
  const guess = guessColumns(names)
  for (const [id, at] of [['c-created', guess.created], ['c-finished', guess.finished]]) $(id).replaceChildren(new Option('Choose…', -1), ...names.map((n, i) => new Option(n, i, false, i === at)))
  $('columns').hidden = false
  if (guess.created >= 0 && guess.finished >= 0) found(planFromCsv(text))
  else say('Which columns hold the two dates?')
})
$('use').onclick = () => attempt(async () => found(planFromCsv(text, { columns: { created: Number($('c-created').value), finished: Number($('c-finished').value) } })))
$('file').onchange = (e) => read(e.target.files[0])
$('drop').ondragover = (e) => e.preventDefault()
$('drop').ondrop = (e) => { e.preventDefault(); read(e.dataTransfer.files[0]) }

const asked = new URLSearchParams(location.search).get('repo')
if (asked) { $('repo').value = asked; $('gh').requestSubmit() }
