# Reminders

An event can carry remind offsets in days. The form writes them to frontmatter;
the scheduler raises a Notice (desktop: Web Notification with a Notice fallback)
when an occurrence enters a remind window, once per occurrence.

## Sub-features

- Remind row value button: shows 不提醒 or e.g. `当天、提前3天`.
- Multi-select sheet: presets 当天 / 提前1天 / 提前2天 / 提前3天 / 提前7天
  (`REMIND_PRESETS`), 自定义 opens a stacked sheet for 1–30 days.
- Frontmatter: single offset stays a scalar, multiple become an array, clearing
  every box removes the key (`frontmatterFor`, `applyEventToRecord`).
- Card highlight class `countdown-card--highlight` when the event is within its
  largest remind offset.
- Scheduler: startup catch-up after ~5s, every 10 minutes, and on store change
  (`src/reminders/scheduler.ts`); de-duplication lives in
  `src/reminders/reminders.ts` (`dueNotifications`).

## How to get to it (user POV)

1. Open the tab, click `+`, name the event.
2. Click the 提醒 row, tick 当天 and 提前3天, 确定.
3. 保存.
4. With an occurrence a few days away, the card gets the highlight style and,
   once per occurrence, Obsidian shows the reminder text.

## Driving it with the harness

```js
const remindRow = page.locator(".setting-item", { hasText: "提醒" }).first();
await remindRow.locator(".countdown-form__date-value").click();
await page.locator(".countdown-sheet__option", { hasText: "提前3天" }).click();
await page.locator("button.countdown-sheet__confirm:not(.countdown-form__save)").click();
```

Observable end state for the part a flow can prove in seconds: the remind row
label lists the chosen offsets, the saved note's frontmatter carries
`remind:` (scalar for one, array for several), and the card has
`countdown-card--highlight` when the countdown is inside the window.

The notification itself is time-driven (startup delay + 10 minute interval) and
has not been captured in a real window. To prove it you must either wait for a
real window to fall due or seed an event whose occurrence is inside the remind
range and wait for the startup check, then record the Notice element
(`.notice`).

## Gotchas

- Clearing all remind boxes must delete the key, not write `remind: []`.
- The scheduler marks occurrences as notified in `data.json` under `notified`;
  a second run against a reused profile will not re-notify.
- Desktop notifications need OS permission; without it the message falls back
  to an in-app Notice, so assert on `.notice` rather than the OS banner.
- Not yet observed in a real window: the notify path and the 自定义 stacked
  sheet.