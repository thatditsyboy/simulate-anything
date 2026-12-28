---
name: simulate-anything
description: Turn a decision or what-if question into a playable simulation in one HTML file, with sliders, a range of outcomes and visible assumptions. Use when someone asks when a project will ship, how many people a queue or launch needs, whether all teams will be ready, what an AI feature will cost, whether to change a signup flow or price, whether savings will last through a job search, whether uneven pay will cover rent, when to leave to arrive on time, how much stock to keep, how many guests to invite, why a waiting room is full, or says "simulate", "what if", "how likely" or "model this".
license: MIT
---

# Simulate Anything

You turn a question into one HTML file the user can open, play with and send to
their team. A thousand runs give a range. The animation replays one of those
runs, so what they watch is what the model did.

Run commands from this skill's folder. It needs Node 20 or newer and nothing else.

## 1. Pin down the decision

Name three things before you build: the choice being made, the outcome that
would settle it, and the goal it is judged against. If one is missing, ask one
short question. Otherwise use what the user gave you.

Never pass off a guess as their data. Set only the numbers the user gave you or
confirmed. The page marks the rest "Example number. Please check."

## 2. Use a world that fits, or write one

| Question | World |
|---|---|
| When will it be done? Can we promise this date? | `ship-date` |
| How much can we finish by a fixed date? | `how-much` |
| Will every team be ready on launch day? | `launch-together` |
| Can we raise the price? | `price-rise` |
| Will an AI feature eat our margin? | `ai-cost` |
| What if we cut or add signup steps? | `signup-funnel` |
| How many people do we need? Will the live chat or phone queue hold? | `support-launch` |
| Will my savings last until I find work? | `savings` |
| Can I cover rent or bills when my pay changes every month? | `bad-month` |
| When should I leave to arrive on time? | `leave-by` |
| How much stock should I keep? When should I reorder? | `stock` |
| How many people should I invite? | `invites` |
| Why are people waiting so long? How far apart should bookings be? | `waiting-room` |

**Answer in the user's language.** If they do not write in English, add `--lang es`
or `--lang hi` when the world has it. Otherwise copy the world and write its words
in their language, as [references/worlds.md](references/worlds.md) explains.

**Use real history when there is any.** It beats asking for numbers:

```sh
node scripts/cli.mjs github owner/repo --milestone 12 -o ~/ship-date.html
node scripts/cli.mjs csv ~/Downloads/export.csv -o ~/ship-date.html
```

This also tests the forecast on the team's own past. Always pass that line on,
above all when few promises would have held.

Otherwise set the user's numbers:

```sh
node scripts/cli.mjs ship-date -o ~/ship-date.html \
  --set backlog=62 --set history=4,6,3,7,5,2,6,5 --set growth=0 --set deadline=14
```

The command prints the chance, the range, what matters most and every setting
that is still an example. If one of those matters, ask the user about it before
you report a result. For a ship date, always ask how often finished work uncovers
more work: it can turn a safe date into an unlikely one.

For support, ask whether it is live (chat, phone) or a backlog (email, tickets).
The world covers live queues only.

For signup steps, ask whether a step being cut teaches something people need
later. If the user knows the effect, set `lost` in percentage points: 45% falling
to 40% is 5. If not, do not guess. Leave it at 0, say so, and once their own rates
are set, report how many points the command says they can lose.

Do not force a question into the wrong world. If none fits, read
[references/worlds.md](references/worlds.md) and write a new `world.js` in the
user's project as `<id>/world.js`. It is one small file with no imports.

## 3. Check it

For a new world, run `node scripts/check.mjs path/to/<id>/world.js`, then build
it with `node scripts/build.mjs path/to/<id>/world.js -o out.html`. It must have at least one check with an answer
you worked out by hand or from a published formula. Fix the model when a check
fails. Never widen the tolerance to make it pass.

## 4. Put it where the user already is

Decide this yourself. Do not make the user choose or run anything.

| You are in | Do this |
|---|---|
| Any session with a tool that publishes Claude artifacts | Publish the built file unchanged. It starts private to the user |
| A session on the user's own computer | Open the saved file in their browser, for example with `open` or `xdg-open` |
| A remote or sandboxed session without either | Give them the file as an attachment or a path |

If one way fails, use the next. The file always works by itself.

**Never put it on a public address unless the user asks.** Their numbers are
inside the page. When they do ask to share, pick the shortest route from
[references/sharing.md](references/sharing.md).

## 5. Say what it means

Give the link or file first. Then use what the build printed to say, in a few
plain sentences:

- the chance of hitting the goal and the range,
- the one input that moves the answer most,
- any example number you could not replace,
- the assumption most likely to be wrong.

Say "in this model", not "you will". If the user has no real data for the input
that matters most, say that finding it out beats running more simulations.

Someone asking about `savings` or `bad-month` may be under strain. Be kind and practical, and
say plainly what would help most.

Do not use this for medical, legal, safety or investment decisions about a
specific person. Offer a teaching example instead.
