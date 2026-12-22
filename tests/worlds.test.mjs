import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from '../skills/simulate-anything/scripts/build.mjs'
import { checkWorld, worldIds } from '../skills/simulate-anything/scripts/check.mjs'
import { Rng, quantile } from '../skills/simulate-anything/runtime/sim.js'

const spread = (draw, n = 40000) => {
  const rng = new Rng(7)
  let [a, b] = [0, 0]
  for (let i = 0; i < n; i++) { const x = draw(rng); a += x; b += x * x }
  return { mean: a / n, sd: Math.sqrt(b / n - (a / n) ** 2) }
}
const near = (got, want, by) => assert.ok(Math.abs(got - want) <= by, `${got} is not within ${by} of ${want}`)

test('distributions have the right mean and spread', () => {
  for (const [draw, mean, sd] of [
    [(r) => r.next(), 0.5, Math.sqrt(1 / 12)],
    [(r) => r.exponential(4), 4, 4],
    [(r) => r.poisson(9), 9, 3],
    [(r) => r.poisson(400), 400, 20],
    [(r) => r.binomial(50, 0.3), 15, Math.sqrt(10.5)],
    [(r) => r.binomial(1000, 0.4), 400, Math.sqrt(240)],
    [(r) => r.gamma(5), 5, Math.sqrt(5)],
    [(r) => r.rate(0.2, 100), 0.2, Math.sqrt(0.16 / 101)],
  ]) {
    const s = spread(draw)
    near(s.mean, mean, mean * 0.02)
    near(s.sd, sd, sd * 0.03)
  }
})

test('the same seed gives the same run, and nearby seeds do not', () => {
  const take = (seed) => { const r = new Rng(seed); return [r.next(), r.next(), r.next()] }
  assert.deepEqual(take(3), take(3))
  assert.notDeepEqual(take(3), take(4))
})

test('quantile uses the nearest rank', () => {
  assert.equal(quantile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0.85), 9)
  assert.equal(quantile([5], 0.1), 5)
})

for (const id of worldIds()) {
  test(`world: ${id}`, async () => assert.deepEqual((await checkWorld(id)).problems, []))
  test(`example is up to date: ${id}`, async () => {
    const page = await build(fileURLToPath(new URL(`../skills/simulate-anything/worlds/${id}/world.js`, import.meta.url)))
    assert.equal(readFileSync(new URL(`../examples/${id}.html`, import.meta.url), 'utf8'), page, 'run: npm run build')
    assert.ok(!/https?:\/\/(?!www\.w3\.org\/2000\/svg)/.test(page), 'a page must not point at the network')
  })
}

test('build refuses unknown settings', async () => {
  await assert.rejects(build('skills/simulate-anything/worlds/ship-date/world.js', { nope: '1' }), /unknown setting/)
})
