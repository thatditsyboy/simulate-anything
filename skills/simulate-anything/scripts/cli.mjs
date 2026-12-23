#!/usr/bin/env node
// One command for people and agents.
import { readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { parseRepo, planFromCsv, planFromGithub } from '../runtime/import.js'
import { build, loadWorld, loadWorlds, openInBrowser } from './build.mjs'
import { readSettings, report } from './report.mjs'

const HELP = `simulate-anything: ask a what-if question, play with the answer

  simulate-anything list                          what you can simulate
  simulate-anything ship-date --set backlog=62    run one, with your numbers
  simulate-anything github owner/repo             a ship date from real history
      --milestone 12                              only that milestone
      --skip-week 2026-11-23                      leave out an unusual week (repeat it)
  simulate-anything csv export.csv                the same, from a Jira or Linear export
      --type Bug                                  only that type of work (repeat it)
  simulate-anything mcp                           start the server for AI chat apps

  --set name=value   a number you know (repeat it)
  --lang hi          words in another language, when the world has them
  -o, --out FILE     where to save the page
  --no-open          do not open the browser
  --json             print the numbers as JSON

Private repositories: set GITHUB_TOKEN.`

async function main() {
  const { values, positionals: [command, subject] } = parseArgs({ allowPositionals: true, options: { set: { type: 'string', multiple: true, default: [] }, out: { type: 'string', short: 'o' }, 'no-open': { type: 'boolean' }, json: { type: 'boolean' }, milestone: { type: 'string' }, lang: { type: 'string' }, type: { type: 'string', multiple: true }, 'skip-week': { type: 'string', multiple: true, default: [] }, help: { type: 'boolean', short: 'h' } } })
  if (values.help || !command) return console.log(HELP)
  if (command === 'mcp') return (await import('./mcp.mjs')).serve()
  const worlds = await loadWorlds()
  if (command === 'list') {
    for (const { world } of worlds) console.log(`${world.id.padEnd(17)}${world.title}\n${' '.repeat(17)}${world.params.map((p) => p.id).join(', ')}`)
    return
  }
  let settings = Object.fromEntries(values.set.map((x) => { const i = x.indexOf('='); if (i < 1) throw new Error(`write --set name=value, not "${x}"`); return [x.slice(0, i), x.slice(i + 1)] }))
  let id = command
  let notes = []
  if (command === 'github' || command === 'csv') {
    if (!subject) throw new Error(command === 'github' ? 'which repository? Use owner/repo' : 'which file?')
    const skip = values['skip-week']
    const target = command === 'github' && parseRepo(subject)
    const plan = target ? await planFromGithub({ ...target, milestone: values.milestone ? Number(values.milestone) : target.milestone }, { token: process.env.GITHUB_TOKEN, skip }) : planFromCsv(readFileSync(subject, 'utf8'), { types: values.type, skip })
    const unknown = skip.filter((w) => !plan.recent.some((x) => x.week === w))
    if (unknown.length) throw new Error(`no week starts on ${unknown[0]}. Weeks: ${plan.recent.map((x) => x.week).join(', ')}`)
    const fixed = plan.refills && !('deadline' in settings)
    notes = fixed || 'deadline' in settings ? plan.notes : [...plan.notes, `No date given, so this tests week ${plan.deadline}, which a simple average would promise.`]
    const { history, focus, start } = plan.settings
    const pace = history.reduce((a, b) => a + b, 0) / history.length
    settings = fixed ? { history, focus, start, weeks: 8, promise: Math.min(500, Math.max(1, Math.round(pace * 8))), ...settings } : { ...plan.settings, deadline: plan.deadline, ...settings }
    id = fixed ? 'how-much' : 'ship-date'
  }
  const found = worlds.find((w) => w.world.id === id)
  if (!found) throw new Error(`there is no "${id}". Try: simulate-anything list`)
  const chosen = readSettings(found.world, settings)
  const { text, data } = await report(await loadWorld(found.file, values.lang), chosen)
  const out = resolve(values.out ?? `${id}.html`)
  writeFileSync(out, await build(found.file, chosen, { lang: values.lang }))
  console.log(values.json ? JSON.stringify({ ...data, notes, page: out }, null, 2) : [...notes, text, `\nPage: ${out}`].join('\n'))
  if (!values['no-open'] && process.stdout.isTTY) openInBrowser(out)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  main().catch((e) => { console.error(`simulate-anything: ${e.message}`); process.exitCode = 1 })
}
