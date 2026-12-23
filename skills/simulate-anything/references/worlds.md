# Writing a world

A world is one file, `worlds/<id>/world.js`, with one default export and no
imports. Copy the closest existing one and change it.

| Field | What it is |
|---|---|
| `id`, `title`, `pitch`, `domain`, `author` | `id` matches the folder. `title` is the question a person would ask |
| `piece` | `person` or `card`: how things are drawn |
| `params` | Sliders: `id, label, min, max, step, value, unit, help`. `type: 'amount'` for money: a box instead of a slider. `type: 'date'` for a start date. Or `type: 'list'` for past data, with `of` naming what is counted, such as `'weeks'` |
| `goal` | The `id` of the param that holds the goal |
| `lever` | Optional. `{ param, direction: 1 or -1, say(value, p) }`: the page finds how far that slider must move for an 85% chance |
| `baseline` | Optional. `{ label, params }`: a plan to compare against from the start, such as doing nothing |
| `outcome` | `label`, `unit`, `better: 'lower' or 'higher'`, `digits`. Optional `floor`: the lowest value that can happen, such as 0. Optional `cap`: return a larger number for "never finished" and it shows as "more than" |
| `stations` | Places on the stage, left to right. `tone` is `good`, `lost` or `wait` |
| `clock(t)` | Text for a moment in time |
| `simulate(p, rng, { trace })` | One run. See below |
| `verdict(s, p, { dateAfter })` | One or two sentences. `s` has `chance, p10, p50, p85, p90, mean`. `dateAfter(start, weeks)` writes a calendar date |
| `assumptions`, `missing` | At least two of each, in plain words |
| `checks` | Known answers: `name, params, measure(run), expected, tolerance, runs` |

## `simulate`

Return `{ outcome }`, a finite number. When `trace` is true, also return
`events` and `end`:

```js
events.push({ t: 3.5, id: 12, at: 'queue' }) // thing 12 reaches the queue at 3.5
```

Rules that keep it honest:

1. Use only `rng` for chance, never `Math.random()`.
2. `trace` must not change the result. For choices that only affect the picture,
   use `const look = rng.fork()`.
3. Cap every loop. A slider at its end must not hang.
4. If one figure stands for many, return `each`.

`rng` has `next, chance(p), pick(list), normal(mean, sd), exponential(mean),
binomial(n, p), poisson(mean), gamma(shape), rate(p, n)` and `fork()`. Use
`rate(p, n)` for a rate the user measured on `n` people: it keeps the doubt.

## Languages

Set `lang` (such as `lang: 'hi'`) when you write a world in another language. The
page then uses that language for its own words, dates and direction. It has `en`,
`es`, `hi`, `pt`, `fr` and `ar`, and falls back to English for others.

To translate a finished world, add a file such as `es.js` next to `world.js` that
holds only words. `worlds/savings/es.js` shows the format. The checker reports
anything missing.

## Choosing a model

- Start with the simplest model an expert would accept, and name it.
- Prefer replaying the user's own history to assuming a neat curve.
- A single average hides the answer. If nothing is uncertain, use a formula.
- Leave a factor out rather than invent its size, and list it under `missing`.
- Pick a default goal that is in doubt, so there is something to explore.

`node scripts/check.mjs path/to/world.js` tests all of this that a script can test.
