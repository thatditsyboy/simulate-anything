# Changelog

## 0.6.0

- **Three simulations for everyday life:** will my savings last until I find work, how many people should I invite, and why is the waiting room always full.
- **Six languages for the page:** English, Spanish, Hindi, Portuguese, French and Arabic, including right to left. The everyday simulations are also in Spanish and Hindi. Use `--lang`.
- **Better with a screen reader or keyboard:** the answer is read out when it changes, and the time slider describes the animation in words.
- "About 7 in 10 runs" next to each percentage.
- On a phone, the answer stays in view while you change the numbers.
- Money can be typed in any currency, and lists accept Hindi, Arabic and other digits.

## 0.5.0

- **Leave out unusual weeks.** Press a week on the chart, or use `--skip-week`.
- **Weeks off.** Tell the forecast about holidays and freezes ahead.
- **Count one type of work,** such as stories without bugs, from a Jira export.
- The world checker measures processor time, so a busy computer no longer fails a fast world.

## 0.4.1

- Fixed the check on your own past: promises of zero items no longer count as kept, and the answer no longer changes during the week. **Scores from 0.4.0 were unreliable.**
- A backlog that refills as fast as it empties now gets "how much fits by a date" instead of a misleading finish date.

## 0.4.0

- **The forecast tests itself on your history** and says how many past promises would have held.
- Reads real Jira and Linear exports, including German, Spanish, French and Portuguese column names.
- Refuses dates it cannot read for certain, and warns when an export looks cut short.

## 0.3.0

- **Use your real data.** Forecast from a public GitHub project or a CSV export, on the web or in a terminal.
- **MCP server.** The simulation opens inside chat apps that support MCP Apps, and the assistant sees what you change.
- **Three new worlds:** how much fits by a date, whether every team will be ready, and what an AI feature costs.
- Calendar dates, exact number entry next to every slider, and backlogs up to 3,000 items.

## 0.2.1

- A shared link now works in a tab that already has the page open.

## 0.2.0

- The agent now opens the page where you work: a Claude artifact, your browser, or a file.
- **Save a copy** keeps your settings in a new file.
- A gallery you can play online.
- Pages follow the theme of the app that shows them.

## 0.1.0

First version: the engine, the page and four worlds (ship date, price rise, signup funnel, support launch).
