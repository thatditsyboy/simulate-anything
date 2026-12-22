# Simulate Anything

**Ask your AI a what-if question. Get a small world you can play with.**

![A backlog moves to done, week by week, under a chart of 1,000 possible ship dates](.github/assets/demo.gif)

**[Play one now](https://thatditsyboy.github.io/simulate-anything/)**, or add it to your AI:

```sh
npx skills add thatditsyboy/simulate-anything
```

Then ask, in plain words:

> We have 62 items left and finished 4, 6, 3, 7, 5, 2, 6 and 5 in the last eight weeks. About one in ten uncovers more work. Can we promise week 14? Simulate it.

You get one page. Drag the sliders, watch a bad week happen, and paste the
summary into your roadmap review.

## Try these

| Question | Who asks it | Open |
|---|---|---|
| **When will we really ship?** | Product and project managers | [Play](https://thatditsyboy.github.io/simulate-anything/ship-date.html) |
| **Can we raise the price?** | Product and pricing | [Play](https://thatditsyboy.github.io/simulate-anything/price-rise.html) |
| **What if we cut signup steps?** | Growth teams | [Play](https://thatditsyboy.github.io/simulate-anything/signup-funnel.html) |
| **Will support survive launch day?** | Support and operations | [Play](https://thatditsyboy.github.io/simulate-anything/support-launch.html) |

They run in your browser. The numbers you type stay there.

## Why not just ask the AI for a number?

Because one number hides the risk. Here you get:

- **A range.** A thousand runs, and the chance of hitting your goal.
- **The real run.** The animation replays one of those thousand runs. Pick the
  unlucky one and see where it goes wrong.
- **What it assumes and what it leaves out,** printed on every page.
- **Known answers.** Every world is tested against results worked out
  independently, such as the Erlang C queue formula. Press "Run the checks
  here" on any page to test it yourself.
- **What it would take.** "To make the goal about 85% likely, cut 9 items."
- **Compare.** Pin today's plan, move a slider, see both.

Numbers you have not confirmed are marked as examples, on the page and in the
summary you paste. It is a model, not a promise. It is only as good as the numbers you give it.

## It opens where you work

The agent picks the place, so you do not have to.

| You use | You get |
|---|---|
| Claude, with artifacts | A private page on claude.ai that you can share when you choose |
| Codex, Cursor or another agent on your computer | The page, open in your browser |
| Anything else | One HTML file that works offline |

To share, send the file, paste the summary into Slack, or ask the agent for a
link. It can use Claude artifacts, ChatGPT Sites, GitHub Pages or your own host.
Nothing goes public unless you ask.

Works with agents that read [Agent Skills](https://agentskills.io). Needs Node 20
or newer. We have tested the install in Claude Code; if it misbehaves in another
agent, please open an issue.

No terminal? Download the ZIP from the
[latest release](https://github.com/thatditsyboy/simulate-anything/releases/latest)
and add it as a skill in Claude's settings.

As a Claude Code plugin:

```sh
claude plugin marketplace add thatditsyboy/simulate-anything
claude plugin install simulate-anything@thatditsyboy-simulate-anything
```

## Add your own world

A world is one file: some sliders, one `simulate` function and a known answer to
test it against. The stage, the chart and the sharing come free.

Worlds we would love: launch with many dependencies, AI feature cost per user,
A/B test length, incident on-call load,
cloud bill, hiring plan, clinic waiting room, airport security, wedding buffet.

Start with [CONTRIBUTING.md](CONTRIBUTING.md).

MIT
