# Lunar calendar toggle + date picker

The form date row can switch between 公历 and 农历. The picker always shows a
solar month grid with lunar day sublabels; a pick is converted into the active
calendar, so invalid lunar dates cannot be produced.

## Sub-features

- Calendar toggle: two segmented buttons in `.countdown-form__calendar-toggle`;
  switching converts the current date (`convertState` in `event-form-modal.ts`).
- Desktop grid picker: month title opens a decade/year grid, `‹`/`›` page
  months, `今天` jumps back (`src/card-view/date-picker.ts`).
- Lunar sublabel per day: month name on day 1, day name otherwise.
- Touch devices get wheel pickers instead (`isCoarsePointer`,
  `WheelDateSheet`); the desktop window here always takes the grid sheet.
- Leap-month support: `leap-month: true` in frontmatter when a leap month is
  picked (`isValidLunarDate`, `solarToLunar` in `src/date-engine/`).
- Date value line renders `2026/12/01（十月廿三）` (`eventDateLine`).

## How to get to it (user POV)

1. Open the tab, click `+`.
2. In the 日期 row click 农历. The value line and the picker switch to lunar
   numbers; the picker still pages by solar month and converts each pick.
3. Click the date value, choose a day, 确定.
4. 保存.

## Driving it with the harness

```js
await page.locator(".countdown-form__calendar-toggle .countdown-form__seg",
  { hasText: "农历" }).click();
const lunarValue = await page.locator(".countdown-form__date-value").innerText(); // e.g. 2026/冬月初一（…）
await page.locator(".countdown-form__date-value").click();
await page.locator(".countdown-datepicker__day").filter({ hasText: /^15$/ }).click();
await page.locator("button.countdown-sheet__confirm:not(.countdown-form__save)").click();
```

Observable end state: the value line shows a lunar month name (`冬月`, `腊月`,
`正月`, …), the saved note has `calendar: lunar` and a lunar `date` field, and
the card's date line shows `公历/lunar` pair from `card-view.dateLine`.

## Gotchas

- The `date` stored for a lunar event is the lunar y/m/d, not the solar date;
  compare against `solarToLunar(new Date(...))`, not the picked solar day.
- The grid navigates by solar month even in lunar mode, so the lunar month
  label on day 1 can jump two lunar months across a solar page turn.
- Year range is 1900–2100 for lunar events (`LUNAR_MIN_YEAR` / `MAX_YEAR`);
  outside it, save shows `card-view.form.error.yearRange`.
- A stacked date sheet makes two `.countdown-sheet__confirm` elements exist;
  use the `:not(.countdown-form__save)` scope.
- Not yet observed in a real window: the leap-month path needs a specific lunar
  year, and no flow has driven it.