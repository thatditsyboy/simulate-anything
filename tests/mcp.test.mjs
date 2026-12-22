import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { createServer } from '../skills/simulate-anything/scripts/mcp.mjs'

const handle = await createServer({ fetcher: async () => { throw new Error('offline') } })
let id = 0
const ask = async (method, params) => handle({ jsonrpc: '2.0', id: ++id, method, params })

test('speaks old and new protocol versions', async () => {
  assert.equal((await ask('initialize', { protocolVersion: '2025-06-18' })).result.protocolVersion, '2025-06-18')
  assert.equal((await ask('initialize', { protocolVersion: '1999-01-01' })).result.protocolVersion, '2025-11-25')
  const { result } = await ask('server/discover', { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' } })
  assert.ok(result.supportedVersions.includes('2026-07-28'))
  assert.equal(result.resultType, 'complete')
  assert.equal((await ask('tools/list', { _meta: { 'io.modelcontextprotocol/protocolVersion': '2099-01-01' } })).error.code, -32022)
})

test('every tool has a page the host can show', async () => {
  const { tools } = (await ask('tools/list')).result
  assert.ok(tools.length >= 8)
  for (const t of tools) {
    const { contents } = (await ask('resources/read', { uri: t._meta.ui.resourceUri })).result
    assert.equal(contents[0].mimeType, 'text/html;profile=mcp-app')
    assert.match(contents[0].text, /^<!doctype html>/)
  }
})

test('a call returns words for any host and settings for the page', async () => {
  const { result } = await ask('tools/call', { name: 'simulate_ship_date', arguments: { backlog: 62, history: [4, 6, 3, 7, 5, 2, 6, 5] } })
  assert.match(result.content[0].text, /85% likely by week \d+/)
  assert.deepEqual(result.structuredContent.settings.history, [4, 6, 3, 7, 5, 2, 6, 5])
  assert.ok(result.structuredContent.examples.includes('growth'))
})

test('mistakes the model can fix come back as tool errors', async () => {
  for (const [name, args] of [['simulate_ship_date', { backlog: 'many' }], ['simulate_ship_date', { nope: 1 }], ['forecast_github', { repo: 'nope' }], ['forecast_github', { repo: 'a/b' }]]) {
    const { result } = await ask('tools/call', { name, arguments: args })
    assert.equal(result.isError, true)
  }
  assert.equal((await ask('tools/call', { name: 'toString' })).error.code, -32602)
  assert.equal((await ask('constructor')).error.code, -32601)
  assert.equal(await handle({ jsonrpc: '2.0', method: 'notifications/initialized' }), null)
})

test('over stdio, only protocol messages reach stdout and bad lines do not stop it', async () => {
  const p = spawn(process.execPath, [fileURLToPath(new URL('../skills/simulate-anything/scripts/cli.mjs', import.meta.url)), 'mcp'])
  let out = ''
  p.stdout.on('data', (d) => { out += d })
  p.stdin.end('not json\n[]\n{"jsonrpc":"2.0","id":7,"method":"ping"}\n')
  await once(p, 'close')
  const lines = out.trim().split('\n').map((x) => JSON.parse(x))
  assert.deepEqual(lines.map((m) => m.error?.code ?? m.id).sort(), [-32600, -32700, 7].sort())
})
