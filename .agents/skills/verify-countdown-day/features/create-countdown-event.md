# Create a countdown event

The FAB opens the event sheet; saving writes a markdown note in the event
folder and the tab renders a card with 还有 / 今天 / 已经 plus the day count.

## Sub-features

- Type presets: 倒计时 (repeat 永不), 纪念日 and 生日 (repeat 每年)
  (`defaultRepeatForType` in `src/card-view/form-logic.ts`).
- Name input, placeholder follows the type; 保存 stays disabled until the name
  is non-empty.
- Date row: calendar toggle (公历/农历) + one date value button.
- Repeat row: presets plus 自定义 interval in days.
- Linked note row: fuzzy picker (`NoteSuggestModal`), stored as `[[name]]`.
- Repeat/file-name sanitising and de-duplication
  (`sanitizeFileName`, `dedupeFileName` in `src/event-store/frontmatter.ts`).
- Card states: `已经是` / `还有 N 天` / `今天`, expired class, pinned badge,
  swipe actions (置顶 / 笔记 / 编辑 / 删除).

## How to get to it (user POV)

1. Ribbon icon 倒数纪念日 → tab.
2. Round `+` → sheet titled 新建事件.
3. Type a name (the placeholder is 倒计时名称 for the default type).
4. Optionally change 日期, 提醒, 重复, 关联笔记.
5. 保存 → sheet closes, the card appears at the top of the list.

## Driving it with the harness

Same skeleton as `flows/birthday-age-suffix.mjs`, minus the type switch and the
year-grid navigation:

```js
await page.locator(".countdown-fab").click();
await page.locator(".countdown-form__name").fill("国庆");
await page.locator(".countdown-form__save").click();
await waitFor(async () => (await page.locator(".countdown-card").count()) > 0, 15000, "card");
```

Observable end state: one `.countdown-card` whose `.countdown-card__name` is the
typed name, `.countdown-card__count` reads 还有/今天/已经, and
`Countdowns/国庆.md` carries `type: countdown`, `calendar: solar`,
`repeat: none` and no `remind` / `note` keys.

## Gotchas

- The default type is 倒计时, so a name-only save is a valid countdown event;
  do not assume 生日.
- The form defaults the date to today; a today event renders 今天 and no day
  number, which is easy to mis-read as a broken card.
- Saving an existing name produces `name 2.md` through `dedupeFileName`;
  asserting on file names requires a clean scratch vault.
- The sheet is re-parented into the tab (`mountModalInTab`), so it is not a
  direct child of `body`.