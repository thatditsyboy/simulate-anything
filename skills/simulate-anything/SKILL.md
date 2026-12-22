---
name: simulate-anything
description: Turn a decision or what-if question into a playable simulation in one HTML file, with sliders, a range of outcomes and visible assumptions. Use when someone asks when a project will ship, how many people a queue or launch needs, whether to change a signup flow, price, plan or process, or says "simulate", "what if", "how likely" or "model this".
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

Never pass off your guess as their data. If you fill in a number, say which one
and mark its slider help text "Our guess, please check".

## 2. Use a world that fits, or write one

| Question | World |
|---|---|
| When will it be done? Can we promise this date? | `worlds/ship-date` |
| What if we cut or add signup steps? | `worlds/signup-funnel` |
| Can we raise the price? | `worlds/price-rise` |
| How many people do we need? Will the live chat or phone queue hold? | `worlds/support-launch` |

If one fits, set the user's numbers and build:

```sh
node scripts/build.mjs worlds/ship-date/world.js -o ~/ship-date.html \
  --set backlog=62 --set history=4,6,3,7,5,2,6,5 --set deadline=14
```

For support, ask whether it is live (chat, phone) or a backlog (email, tickets).
The world covers live queues only.

Do not force a question into the wrong world. If none fits, read
[references/worlds.md](references/worlds.md) and write a new `world.js` in the
user's project. It is one small file with no imports.

## 3. Check it

For a new world, put it in `worlds/<id>/world.js` and run
`node scripts/check.mjs <id>`. It must have at least one check with an answer
you worked out by hand or from a published formula. Fix the model when a check
fails. Never widen the tolerance to make it pass.

Open the file if you have a browser, and look at it.

## 4. Hand it over

Give the file path, then in a few plain sentences:

- the chance of hitting the goal and the range,
- the one input that moves the answer most (rerun with it changed to find out),
- the assumption most likely to be wrong.

Say "in this model", not "you will". If the user has no real data for the input
that matters most, say that finding it out beats running more simulations.

Do not use this for medical, legal, safety or investment decisions about a
specific person. Offer a teaching example instead.
