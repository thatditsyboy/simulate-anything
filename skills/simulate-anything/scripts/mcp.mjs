// A Model Context Protocol server over stdio, with no dependencies.
// Speaks both the stateless protocol (2026-07-28) and the older ones that start with `initialize`.
// Each world is one tool. Hosts that support MCP Apps show the playable page in the chat.
import { createInterface } from 'node:readline'
import { planFromGithub, parseRepo } from '../runtime/import.js'
import { build, loadWorlds } from './build.mjs'
import { readSettings, report } from './report.mjs'

const VERSIONS = ['2026-07-28', '2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']
const PAGE = 'text/html;profile=mcp-app'
const INFO = { name: 'simulate-anything', title: 'Simulate Anything', version: '0.7.0' }
const CAPABILITIES = { tools: {}, resources: {}, extensions: { 'io.modelcontextprotocol/ui': {} } }
const INSTRUCTIONS = 'Use these tools when someone asks what if, how likely, by when or how many. Pass only numbers the user gave or confirmed. The result lists settings that are still examples: ask about the ones that matter, or say they are examples. Report the chance and the range, never one certain answer.'

const uri = (world) => `ui://simulate-anything/${world.id}.html`
const nameOf = (world) => `simulate_${world.id.replaceAll('-', '_')}`

function schema(world) {
  const properties = Object.fromEntries(world.params.map((p) => {
    const description = [p.label, p.unit && `(${p.unit})`, p.help].filter(Boolean).join('. ').replace('. (', ' (')
    if (p.type === 'list') return [p.id, { type: 'array', items: { type: 'number', minimum: 0 }, minItems: 1, maxItems: 200, description }]
    if (p.type === 'date') return [p.id, { type: 'string', description: `${description}. Year first, like 2027-01-15.` }]
    return [p.id, { type: 'number', minimum: p.min, maximum: p.max, description }]
  }))
  return { type: 'object', properties, additionalProperties: false }
}

export async function createServer({ fetcher = fetch, token = process.env.GITHUB_TOKEN } = {}) {
  const worlds = await loadWorlds()
  const ship = worlds.find((w) => w.world.id === 'ship-date')
  const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true }
  const tools = [
    ...worlds.map(({ world }) => ({
      name: nameOf(world), title: world.title, description: `${world.title} ${world.pitch} Leave out any number the user has not given.`,
      inputSchema: schema(world), annotations: { ...readOnly, openWorldHint: false }, _meta: { ui: { resourceUri: uri(world) } },
    })),
    {
      name: 'forecast_github', title: 'When will this GitHub project ship?',
      description: 'Forecasts when a GitHub milestone, or every open issue, will be finished, from the pace of the last 12 weeks. Reads issue dates only.',
      inputSchema: { type: 'object', required: ['repo'], additionalProperties: false, properties: { repo: { type: 'string', description: 'owner/repo or a GitHub link. A milestone link also works.' }, milestone: { type: 'integer', minimum: 1, description: 'Milestone number, from its link' }, deadline: { type: 'number', minimum: 1, maximum: 156, description: 'Weeks from today that the user hopes for' } } },
      annotations: { ...readOnly, openWorldHint: true }, _meta: { ui: { resourceUri: uri(ship.world) } },
    },
  ].sort((a, b) => a.name.localeCompare(b.name))

  const answer = async (world, raw, notes = []) => {
    const { text, data } = await report(world, readSettings(world, raw))
    return { content: [{ type: 'text', text: [...notes, text].join('\n') }], structuredContent: data }
  }
  async function call(name, args = {}) {
    if (name === 'forecast_github') {
      const target = parseRepo(args.repo ?? '')
      const plan = await planFromGithub({ ...target, milestone: args.milestone ?? target.milestone }, { fetcher, token })
      return answer(ship.world, { ...plan.settings, deadline: args.deadline ?? plan.deadline }, args.deadline ? plan.notes : [...(plan.refills ? [`Prefer simulate_how_much with history=[${plan.settings.history}] and start=${plan.settings.start}.`] : []), ...plan.notes, `No date given, so this tests week ${plan.deadline}, which a simple average would promise.`])
    }
    return answer(worlds.find((w) => nameOf(w.world) === name).world, args)
  }

  const cached = { ttlMs: 3600000, cacheScope: 'public' }
  const fail = (code, message, data) => Object.assign(new Error(message), { code, data })
  const methods = {
    'server/discover': () => ({ supportedVersions: VERSIONS, capabilities: CAPABILITIES, serverInfo: INFO, instructions: INSTRUCTIONS, ...cached }),
    initialize: (p) => ({ protocolVersion: VERSIONS.slice(1).includes(p?.protocolVersion) ? p.protocolVersion : VERSIONS[1], capabilities: CAPABILITIES, serverInfo: INFO, instructions: INSTRUCTIONS }),
    ping: () => ({}),
    'tools/list': () => ({ tools, ...cached }),
    'resources/list': () => ({ resources: worlds.map(({ world }) => ({ uri: uri(world), name: world.id, title: world.title, description: world.pitch, mimeType: PAGE })), ...cached }),
    'resources/templates/list': () => ({ resourceTemplates: [], ...cached }),
    'resources/read': async (p) => {
      const w = worlds.find((x) => uri(x.world) === p?.uri)
      if (!w) throw fail(-32602, 'Resource not found', { uri: p?.uri })
      return { contents: [{ uri: p.uri, mimeType: PAGE, text: await build(w.file), _meta: { ui: { prefersBorder: true } } }], ...cached }
    },
    'tools/call': async (p) => {
      if (!tools.some((t) => t.name === p?.name)) throw fail(-32602, `Unknown tool: ${p?.name}`)
      // A bad number is something the model can fix, so it is a tool error and not a protocol error.
      try { return await call(p.name, p.arguments) } catch (e) { return { isError: true, content: [{ type: 'text', text: e.message }] } }
    },
  }

  return async function handle(message) {
    if (message === null || typeof message !== 'object' || Array.isArray(message) || typeof message.method !== 'string') {
      return message?.id !== undefined && (message.result || message.error) ? null : { jsonrpc: '2.0', id: message?.id ?? null, error: { code: -32600, message: 'Invalid request' } }
    }
    if (message.id === undefined) return null
    const reply = (body) => ({ jsonrpc: '2.0', id: message.id, ...body })
    const wanted = message.params?._meta?.['io.modelcontextprotocol/protocolVersion']
    if (wanted && !VERSIONS.includes(wanted)) return reply({ error: { code: -32022, message: 'Unsupported protocol version', data: { supported: VERSIONS, requested: wanted } } })
    if (!Object.hasOwn(methods, message.method)) return reply({ error: { code: -32601, message: `Method not found: ${message.method}` } })
    try {
      const result = await methods[message.method](message.params)
      return reply({ result: { resultType: 'complete', ...result, _meta: { 'io.modelcontextprotocol/serverInfo': INFO } } })
    } catch (e) {
      return reply({ error: { code: e.code ?? -32603, message: e.message, ...(e.data && { data: e.data }) } })
    }
  }
}

export async function serve() {
  const handle = await createServer()
  const send = (m) => m && process.stdout.write(`${JSON.stringify(m)}\n`)
  for await (const line of createInterface({ input: process.stdin })) {
    if (!line.trim()) continue
    let message
    try { message = JSON.parse(line) } catch { send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Not JSON' } }); continue }
    handle(message).then(send)
  }
}
