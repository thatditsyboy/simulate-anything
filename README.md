# Simulate Anything

**Run your plan 1,000 times before you promise a date.**

Ask a what-if question, in your browser or your AI chat, and play with the answer.

![A backlog moves to done, week by week, under a chart of 1,000 possible ship dates](.github/assets/demo.gif)

**[Forecast your own project](https://thatditsyboy.github.io/simulate-anything/start.html)** from a GitHub repository or a Jira or Linear export, or **[play with an example](https://thatditsyboy.github.io/simulate-anything/)**. Nothing to install.

## What you can ask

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

About 1,800 lines of plain JavaScript with no dependencies. A world knows nothing about where its numbers come from or where it is shown, so one new file works everywhere.

## Add your own world

A world is one file: some sliders, one `simulate` function and a known answer to
test it against. The stage, the chart and the sharing come free.

Worlds we would love: A/B test length, incident on-call load,
cloud bill, hiring plan, clinic waiting room, airport security, wedding buffet.

Start with [CONTRIBUTING.md](CONTRIBUTING.md).

MIT
