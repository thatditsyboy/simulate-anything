# Contributing

The best contribution is a new world.

1. Copy the closest folder in `skills/simulate-anything/worlds/`.
2. Edit `world.js`. The format is in
   [references/worlds.md](skills/simulate-anything/references/worlds.md).
3. Put your GitHub name in `author`. It stays on your world.
4. Run:

   ```sh
   npm run check
   npm run build
   npm test
   ```

5. Open a pull request with a screenshot.

There are no dependencies to install.

## What gets merged

- The title is a question a real person asks at work or in life.
- At least one check has an answer from a formula, a paper or arithmetic. Say
  where it came from.
- Default numbers have a source, or are plainly examples.
- The model leaves out what it cannot support, and says so.
- No imports, network calls or browser APIs in a world file. A world is code, so
  a maintainer reads every line before running it.

If you know the domain but not JavaScript, open a "World idea" issue. The
question, the inputs and a known answer are the hard part.

Found a wrong model? That is the most useful issue you can open.
