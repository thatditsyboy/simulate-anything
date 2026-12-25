# Simulate Anything

**Run your plan 1,000 times before you promise a date.**

Ask a what-if question, in your browser or your AI chat, and play with the answer.

![A backlog moves to done, week by week, under a chart of 1,000 possible ship dates](.github/assets/demo.gif)

**[Forecast your own project](https://thatditsyboy.github.io/simulate-anything/start.html)** from a GitHub repository or a Jira or Linear export, or **[play with an example](https://thatditsyboy.github.io/simulate-anything/)**. Nothing to install. Also in **[Español](https://thatditsyboy.github.io/simulate-anything/index.es.html)** and **[हिन्दी](https://thatditsyboy.github.io/simulate-anything/index.hi.html)**.

## What you can ask

**In everyday life**

| Question | Who asks it | |
|---|---|---|
| **Will my savings last until I find work?** | Anyone between jobs | [Play](https://thatditsyboy.github.io/simulate-anything/savings.html) · [Español](https://thatditsyboy.github.io/simulate-anything/savings.es.html) · [हिन्दी](https://thatditsyboy.github.io/simulate-anything/savings.hi.html) |
| **Can I cover rent when my pay goes up and down?** | Freelancers, drivers, seasonal workers | [Play](https://thatditsyboy.github.io/simulate-anything/bad-month.html) · [Español](https://thatditsyboy.github.io/simulate-anything/bad-month.es.html) · [हिन्दी](https://thatditsyboy.github.io/simulate-anything/bad-month.hi.html) |
| **When should I leave to arrive on time?** | Anyone with a train, an exam or a shift | [Play](https://thatditsyboy.github.io/simulate-anything/leave-by.html) · [Español](https://thatditsyboy.github.io/simulate-anything/leave-by.es.html) · [हिन्दी](https://thatditsyboy.github.io/simulate-anything/leave-by.hi.html) |
| **How much stock should I keep?** | Small shops, clinics, food banks | [Play](https://thatditsyboy.github.io/simulate-anything/stock.html) · [Español](https://thatditsyboy.github.io/simulate-anything/stock.es.html) · [हिन्दी](https://thatditsyboy.github.io/simulate-anything/stock.hi.html) |
| **How many people should I invite?** | Hosts and event organisers | [Play](https://thatditsyboy.github.io/simulate-anything/invites.html) · [Español](https://thatditsyboy.github.io/simulate-anything/invites.es.html) · [हिन्दी](https://thatditsyboy.github.io/simulate-anything/invites.hi.html) |
| **Why is the waiting room always full?** | Clinics, salons, public offices | [Play](https://thatditsyboy.github.io/simulate-anything/waiting-room.html) · [Español](https://thatditsyboy.github.io/simulate-anything/waiting-room.es.html) · [हिन्दी](https://thatditsyboy.github.io/simulate-anything/waiting-room.hi.html) |

**At work**

| Question | Who asks it | |
|---|---|---|
| **When will we really ship?** | Product and project managers | [Play](https://thatditsyboy.github.io/simulate-anything/ship-date.html) |
| **How much can we finish by then?** | Anyone with a fixed date | [Play](https://thatditsyboy.github.io/simulate-anything/how-much.html) |
| **Will every team be ready to launch?** | Program managers | [Play](https://thatditsyboy.github.io/simulate-anything/launch-together.html) |
| **Can we raise the price?** | Product and pricing | [Play](https://thatditsyboy.github.io/simulate-anything/price-rise.html) |
| **Will this AI feature eat our margin?** | AI product teams | [Play](https://thatditsyboy.github.io/simulate-anything/ai-cost.html) |
| **What if we cut signup steps?** | Growth teams | [Play](https://thatditsyboy.github.io/simulate-anything/signup-funnel.html) |
| **Will support survive launch day?** | Support and operations | [Play](https://thatditsyboy.github.io/simulate-anything/support-launch.html) |

## Use it where you work

**In your AI chat, as a skill** (Claude Code, Codex, Cursor and others):

```sh
npx skills add thatditsyboy/simulate-anything
```

> We have 62 items left and finished 4, 6, 3, 7, 5, 2, 6 and 5 in the last eight weeks. About one in ten uncovers more work. Can we promise week 14? Simulate it.

**In your AI chat, as an MCP server.** Apps that support MCP Apps show the simulation inside the conversation, and the assistant sees what you change. Others get the answer in words.

```json
{
  "mcpServers": {
    "simulate-anything": {
      "command": "npx",
      "args": ["-y", "github:thatditsyboy/simulate-anything", "mcp"]
    }
  }
}
```

**In a terminal:**

```sh
npx -y github:thatditsyboy/simulate-anything github withastro/starlight
```

**On a team page.** Set the numbers, press **Copy link**, and embed that link in any page that accepts an iframe.

The numbers you type and the files you drop stay in your browser. The GitHub page asks GitHub for issue dates and nothing else.

## Use it again next week

On the website, name a plan and keep it. When you come back, add your newest number and see how the chance has moved: 41%, then 55%, then 70%. You can add a weekly or monthly reminder to your calendar too.

Plans stay in your browser. There is no account and nothing is sent. Safari and some others clear stored data after about a week without a visit, so the reminder's link carries the numbers as well.

## Why not just ask the AI for a number?

Because one number hides the risk. Here you get:

- **A range.** A thousand runs, and the chance of hitting your goal.
- **Your real calendar.** Leave out a strange week, add the holidays ahead, or count
  only one type of work.
- **A rough check on your own past.** With enough real history, it goes back in time,
  makes the promises it would have made, and tells you how many would have held.
  "85% likely" means 85% of simulated runs. Published tests of similar methods
  kept fewer of their 85% dates than that, so leave a margin.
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

## Made for everyone

- **Languages.** The page speaks English, Spanish, Hindi, Portuguese, French and Arabic, right to left where needed. Ask your AI in one of those and it can write the whole simulation in it. Fluent speakers have not checked the translations yet, so corrections are very welcome.
- **Screen readers and keyboards.** The answer is read out when it changes, every chart has a table, and the time slider tells you in words what the animation shows.
- **Clear numbers.** "About 7 in 10 runs" next to 72%, since that is easier to picture.
- **Small and slow phones.** Each page is one file, fits a 320-pixel screen and works offline once saved.

Every page passes the automated WCAG 2.2 A and AA rules in axe, in light and dark mode. Automated rules find only some problems, so please tell us what gets in your way.

## Good to know

- Nothing goes public unless you ask. In Claude the page can open as a private artifact.
- To share, send the file, paste the summary into Slack, or copy the link.
- Needs Node 20 or newer for the skill, the server and the terminal.
- No terminal? Download the ZIP from the [latest release](https://github.com/thatditsyboy/simulate-anything/releases/latest) and add it as a skill in Claude's settings.
- We have tested the skill in Claude Code, and the in-chat view against the MCP Apps specification with a test host. If it misbehaves in your app, please open an issue.

As a Claude Code plugin:

```sh
claude plugin marketplace add thatditsyboy/simulate-anything
claude plugin install simulate-anything@thatditsyboy-simulate-anything
```

## How it is built

```text
your data            one engine              where you see it
GitHub ─┐                                  ┌─ web page
CSV ────┼─► settings ─► world + 1,000 runs ┼─ AI chat (skill or MCP)
you ────┘                                  └─ terminal
```

About 2,800 lines of plain JavaScript with no dependencies, plus translations. A world knows nothing about where its numbers come from or where it is shown, so one new file works everywhere.

## Add your own world

A world is one file: some sliders, one `simulate` function and a known answer to
test it against. The stage, the chart and the sharing come free.

The [roadmap](ROADMAP.md) lists the worlds we want next, and why. You can also
translate one: it is a file of words, with no code to understand.

Start with [CONTRIBUTING.md](CONTRIBUTING.md).

MIT
