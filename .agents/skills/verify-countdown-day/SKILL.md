---
name: verify-countdown-day
description: Drive the real Obsidian desktop app with the countdown-day plugin installed to prove user-visible behavior and capture evidence (screenshots plus the note files the plugin wrote). Use before shipping a UI change to this plugin, when reproducing an Obsidian UI bug, or when asked to prove a countdown-day feature works in the app rather than in jsdom tests.
disable-model-invocation: true
---

# Verify countdown-day in the real Obsidian app

`npm test` runs the plugin in jsdom; it never proves what an Obsidian window
renders or what lands on disk. This skill launches an isolated Obsidian
instance with the built plugin in a scratch vault, drives the same clicks a
user makes over CDP, and keeps screenshots and the written note as evidence.

Scope: **Windows only** (the harness uses `taskkill` and a PowerShell focus
call). Obsidian at `D:\software\Obsidian\Obsidian.exe`.

Never attach to, drive, or modify the user's real vaults
(`D:\knowvault\zenpuro-knowledge-base`, `D:\knowvault\second-brain`) or their
running Obsidian. The harness refuses any window whose vault is not the
scratch vault.

## Launch

```bash
# 1. build the plugin (the scratch vault gets a copy of main.js)
npm run build

# 2. once per machine: install the harness deps (playwright-core only, no browsers)
cd .agents/skills/verify-countdown-day/harness && npm install && cd -

# 3. launch the isolated instance
node .agents/skills/verify-countdown-day/harness/launch.mjs
```

`launch.mjs` wipes and re-creates `D:\repo\zenpuro\home\temp\verify-countdown-day\`
(vault + profile), installs `main.js` / `manifest.json` / `styles.css` into
`<vault>/.obsidian/plugins/countdown-day/`, pre-seeds the vault registry, and
spawns Obsidian with `--remote-debugging-port=9333 --user-data-dir=<scratch>`.
It prints `{pid, port, vault, appVersion}` and writes the same data to
`<temp>/state.json`. It stops a previous run of this harness first, and fails
rather than attach when port 9333 is owned by anything else.

Ready means the window's DOM answers `window.app.vault.adapter.getBasePath()`
with the scratch vault; `launch.mjs` polls for that and checks the path before
returning.

First run inside a fresh profile: the 1.12.7 app that ships with the install
may download 1.15.1 into the scratch profile and use it on the *next* launch.
Because `launch.mjs` wipes the profile, every proof starts on the bundled
version; selectors stay version-tolerant for both. Obsidian's `obsidian.json`
registry lives inside `--user-data-dir`, which is what makes this isolated.
Verified: a second instance launched this way leaves the user's running
Obsidian untouched (separate registry, separate single-instance lock).

Teardown: `node .agents/skills/verify-countdown-day/harness/stop.mjs`.

## Doctor

```bash
node .agents/skills/verify-countdown-day/harness/doctor.mjs
```

Read-only. Pass/fail lines for: state file and pid alive, CDP endpoint, window
vault is the scratch vault, scratch `main.js` is byte-identical to the repo
build, installed plugin version, and locale. The plugin ribbon being absent is
a warning, not a failure, until a flow enables the plugin on a fresh vault. Run it whenever a drive behaves oddly, and before trusting evidence
from an older session.

## Drive

Everything goes through CDP (`connectOverCDP`) at `127.0.0.1:9333`. The
harness library is `harness/obs.mjs`; import its helpers instead of
re-implementing them.

```js
import { connect, mainWindow, assertScratchVault, ensurePluginEnabled,
         openCountdownView, shot, waitFor, sleep } from "../obs.mjs";

const browser = await connect();
const page = await mainWindow(browser);
await assertScratchVault(page);          // refuses the user's vault
await ensurePluginEnabled(browser, page); // trust dialog + enable in Settings
await openCountdownView(page);            // the ribbon icon a user clicks
await shot(page, "…/01-tab.png");         // clip capture + focus retry
```

Selectors come from the plugin source (`src/card-view/*.ts`); keep them in sync
when those classes change.

| Surface | Selector |
| --- | --- |
| Ribbon icon (language independent) | `.side-dock-ribbon-action:has(svg.lucide-calendar-clock)` |
| Tab view / filter tabs / empty state | `.countdown-day-view` / `.countdown-tabs__tab` / `.countdown-empty` |
| New-event FAB | `.countdown-fab` |
| Event form | `.countdown-form`, save `.countdown-form__save`, cancel `.countdown-form__cancel` |
| Type switch (倒计时 / 纪念日 / 生日) | `.countdown-form__seg` filtered by text |
| Name input + derived label preview | `.countdown-form__name`, `.countdown-form__name-preview` |
| Calendar toggle + date value | `.countdown-form__calendar-toggle .countdown-form__seg`, `.countdown-form__date-value` |
| Date sheet picker | `.countdown-datepicker`, month title `__month`, `__nav`, `__year`, `__day`, `__today` |
| Sheet header | `.countdown-sheet__cancel`, `.countdown-sheet__title`, `button.countdown-sheet__confirm:not(.countdown-form__save)` |
| Remind / repeat sheet options | `.countdown-sheet__option` |
| Cards | `.countdown-card`, `.countdown-card__name`, `__meta`, `__count`, `__actions` |
| Settings plugin toggle | `[data-plugin-id="countdown-day"] input[type="checkbox"]` (1.15) or the `.setting-item.mod-toggle` row whose text is `Countdown Day` (1.12) |

Verified harness quirks (do not "fix" these in a flow):

- **Settings may be a second window target.** Obsidian 1.15 opens Settings
  as its own CDP page (URL `about:blank`, title `设置 - <vault> - Obsidian
  <version>`); 1.12 renders it as a modal inside the main window. Both expose
  the same `vertical-tab-*` DOM, and `findSettingsSurface(browser)` returns
  whichever page carries it. The proven run used 1.12.7 (in-window modal).
- **A background window stops painting**, and `Page.captureScreenshot` then
  hangs. `shot()` raises the scratch window and captures with an explicit
  clip; it retries up to five times. Keep using `shot()`; a raw
  `page.screenshot()` will appear to hang for 30s.
- **Stacked modals duplicate the confirm class.** While the date sheet sits on
  the form, two `.countdown-sheet__confirm` exist; scope to
  `button.countdown-sheet__confirm:not(.countdown-form__save)`.
- **The picker opens on the form's current date.** Far years come from the
  month title (year grid), then previous/next decade arrows.
- **UI copy follows Obsidian's locale** (`window.moment.locale()`). This
  machine runs `zh-cn`, so the copy is 显示为：…, 保存, 确定. Read the locale
  and branch instead of hardcoding one language.

## Prove a feature

A flow script is the unit of proof: launch → user path → assertions → evidence.
`harness/flows/birthday-age-suffix.mjs` is the worked example.

```bash
node .agents/skills/verify-countdown-day/harness/launch.mjs
node .agents/skills/verify-countdown-day/harness/doctor.mjs
node .agents/skills/verify-countdown-day/harness/flows/birthday-age-suffix.mjs
node .agents/skills/verify-countdown-day/harness/stop.mjs
```

Copy the flow script for a new feature and change the steps. Rules that keep a
proof honest:

- Drive the real entry point (ribbon, FAB, sheet buttons, checkbox toggle).
  Never call `app.plugins.enablePlugin`, `app.commands.executeCommandById`, or
  `store.createEvent` to reach a state a user could not reach.
- Assert the visible result **and** the side effect: the note under
  `Countdowns/`, its frontmatter, its file name.
- Publish the derived expectation next to the assertion (the flow computes the
  expected age from the picked date, then compares it to the rendered label).
- A journey that needs a seed the empty vault lacks fails and says so; do not
  weaken it.

## Evidence

Every run writes `evidence/<ISO timestamp>_<flow>/` under this skill:

- `01-…png` … numbered screenshots along the user path (action and result)
- `created-note.md` — a copy of the note the plugin wrote
- `result.json` — input, observed values, each check with `ok`, plugin version
  and `main.js` sha256, app version, locale

`evidence/` has a self-ignoring `.gitignore` (`*` plus `!.gitignore`), so proof
survives cleanup without polluting git. Cite the run directory in the PR or
report; never paste images into the repo.

Proof bar: exercise the flow end to end in this instance, keep the screenshot
of the state before the assertion and of the state after, and show the written
file. A DOM assertion alone is not proof; a screenshot alone is not proof.

## Cleanup

```bash
node .agents/skills/verify-countdown-day/harness/stop.mjs
```

Kills only the pid in `state.json` (`taskkill /T`, never by image name — the
user may have Obsidian open), waits for it to disappear, then deletes the
scratch vault and profile. Evidence is untouched and the script prints how many
run directories remain. Run cleanup after every attempt, including failed ones;
a stranded instance holds port 9333 and blocks the next launch.

## Feature map

`features/README.md` indexes the user-facing features, how to reach each one,
how to drive it, and what observable end state proves it. Only
`birthday-age-suffix` has a proven flow script; the others are mapped and
unproven — say so when you report.

For keeping the map honest as the plugin changes, use the
`maintain-verification-skill` skill.

## What this does not prove

- Features whose only flow is the birthday one. The other four feature files
  describe the path but no script has driven them yet.
- The reminder notification itself: it fires from the startup delay / 10 minute
  interval inside the app, not from a click.
- The Obsidian 1.15 settings-window branch of `ensurePluginEnabled`. It was
  exercised by hand while this skill was built; the committed proof run used
  the bundled 1.12.7 app with its in-window settings modal.
- Anything about mobile layouts. `body.is-mobile` styling and the wheel pickers
  need the mobile app, which this harness does not launch.