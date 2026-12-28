# BasilWET: notes for Claude Code

`README.md` describes the app, the folders, the tests and the build. Read its Development section first.

- Edit `src/`, never `index.html`. Run `./build.sh` and commit `index.html` and `VERSION` with the change.
- **`main` is the live app.** Publish only with `/deploy` (`deploy/publish.js`), and only when Ben has approved that version. Other work goes on a branch.
- While you work, run only the checks that matter. Run `npm test` once at the end. There is no tool that picks tests, on purpose: the whole run takes about 5 minutes.
- Browser checks start with one condition instead of the usual eight, to save time. Use `open({ allConditions: true })` only for a check of the eight conditions, or of what a new visitor sees.
- If a change makes the tests much slower, find out why and say so.
