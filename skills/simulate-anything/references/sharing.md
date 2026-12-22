# Sharing a simulation

A built page is one HTML file with everything inside. Any place that can show an
HTML file can host it. The user's numbers travel with it, so say so before you
put it anywhere public.

| The user wants | Shortest route |
|---|---|
| To send it to one person or a channel | Send the file. **Save a copy** on the page keeps the settings they changed |
| Words for Slack, a doc or a ticket | **Copy summary** on the page |
| A link, and they use Claude | Publish it as an artifact. They open its share menu and choose who can see it. You cannot change that for them |
| A link, and they use Codex or ChatGPT | Ask to deploy it with ChatGPT Sites, if their plan and region have it. Check who can open the link |
| A public link in their own GitHub | Commit the file to a repository with GitHub Pages turned on. Pages runs a GitHub Actions job of its own |
| A link on their company's hosting | Upload the one file to any static host they already use |

Use what the user already has. Do not sign them up for a service, and do not
upload the file to a third party they did not name.

On a normal website the page also shows **Copy link**, which carries the current
settings. Inside an artifact it is hidden, because the host does not pass
settings through links.
