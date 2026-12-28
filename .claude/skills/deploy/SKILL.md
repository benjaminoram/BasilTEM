---
name: deploy
description: Test and publish a new version of BasilWET to https://benjaminoram.github.io/BasilWet/. Use when the user types /deploy, or asks to deploy, publish, release or ship BasilWET.
---

# Publish BasilWET

A push to `main` changes the live app within a minute or so. Use `deploy/publish.js` for it, never a plain `git push`.

## Approval

Ben approves each version. "/deploy", "publish it" or a yes to your question covers that version only. Without it, do steps 1 and 2, share the preview and ask.

## 1. Prepare

1. Work on a branch. `git fetch origin main` and merge it before you test. If `VERSION` or `index.html` conflicts, take either side and build again. If another thread is about to publish too, agree which of you merges and publishes both.
2. Update `README.md` if the change adds a feature, a limit or a file. A fixed fault gets a check in `tests/regressions.js`.
3. `./build.sh`. The version goes up by one for each commit that changes `src/`, so numbers can be skipped. That is fine.

## 2. Test

1. While you work, run only the checks that matter, by part of their name: `node tests/ui.js junctions`.
2. Look at the change yourself at phone and desktop size. Ben uses an iPhone.
3. At the end run `npm test` once, in the background or with a time limit of 10 minutes. It takes about 5 minutes on 4 cores. If all pass, that is recorded for exactly these files, and the publish script does not repeat it. Any later change but one to a `.md` file needs a new run, however small.
4. If a check fails, find out why. Do not run it again until it passes and leave it at that.
5. Commit, with `index.html` and `VERSION`, and push the branch.

## 3. Publish

`npm run release` stops with the reason unless everything is committed, `main` is merged, the build matches `src/`, the version is new, the format is right and all tests passed on these files. Then it pushes to `main`, waits until the live files are the ones here, and starts the live app in a browser. It must end with `OK: … is live`. `npm run release -- --check` does all but the push.

Never go round a stop. If the push went out and the live check fails, say so at once. `node deploy/live.js` repeats that check alone. Then publish a fix as a new version, or ask Ben whether to go back with `git revert`.

## 4. Report

The version, what changed for the user, whether all tests passed, the result of the live check, and what was not tested, such as a real iPhone.
