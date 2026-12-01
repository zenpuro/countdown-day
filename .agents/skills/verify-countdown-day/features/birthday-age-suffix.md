# Birthday turning-age suffix

A birthday event shows how old the person turns at the next occurrence, derived
on read: `小明` becomes `小明8岁生日`. The stored name never changes.

## Sub-features

- Form preview under the name input: `显示为：小明8岁生日` while the type is 生日
  and the date is valid (`card-view.form.namePreview`, `countdown-form__name-preview`).
- Card label: `.countdown-card__name` renders `小明8岁生日`
  (`eventDisplayName` in `src/card-view/countdown-text.ts`).
- Stored name stays the base: file `Countdowns/小明.md`, no `name:` key in the
  frontmatter.
- Age follows the calendar: solar uses the occurrence year, lunar uses the
  lunar year of the next occurrence.
- No suffix when the age would be under 1 (birth date in the current year).

## How to get to it (user POV)

1. Click the 倒数纪念日 ribbon icon to open the tab.
2. Click the round `+` button (bottom right, `新建事件`).
3. In the sheet, switch 类型 to 生日. The name placeholder becomes `TA的名字`.
4. Type `小明`. The preview appears once the date gives an age of 1 or more.
5. Click the date value row, use the month title to open the year grid, pick a
   birth year in the past, pick the day, then 确定.
6. 保存. The card shows `小明8岁生日` and `Countdowns/小明.md` exists.

## Driving it with the harness

`harness/flows/birthday-age-suffix.mjs` is the proven flow. It picks a birth
date eight years before today with today's month/day, so the next occurrence is
today and the expected age is deterministic on any run day.

```bash
node .agents/skills/verify-countdown-day/harness/launch.mjs
node .agents/skills/verify-countdown-day/harness/doctor.mjs
node .agents/skills/verify-countdown-day/harness/flows/birthday-age-suffix.mjs
node .agents/skills/verify-countdown-day/harness/stop.mjs
```

Key selectors: `.countdown-form__seg` (text 生日), `.countdown-form__name`,
`.countdown-form__name-preview`, `.countdown-form__date-value`,
`.countdown-datepicker__month` / `__nav` / `__year` / `__day`,
`button.countdown-sheet__confirm:not(.countdown-form__save)`,
`.countdown-form__save`, `.countdown-card__name`.

Observable end state that proves it:

- preview text equals `显示为：小明<N>岁生日` with N computed from the picked date;
- `.countdown-card__name` equals `小明<N>岁生日`;
- `Countdowns/小明.md` frontmatter has `type: birthday`, the picked `date`,
  `calendar: solar`, `repeat: yearly`, and no `name:` key.

## Gotchas

- The preview stays hidden while the name is empty or the computed label equals
  the base name, so a birth date in the current year shows nothing. Do not
  assert the preview before a past year is picked.
- The picker opens on the form's current month (today by default); far years
  need the year grid, and the decade arrows clamp at 1900/2100.
- A second run against the same scratch vault would create `小明 2.md` and leave
  two cards. `launch.mjs` wipes the scratch vault, so always relaunch.
- 29 February: the flow falls back to the 28th, which shifts the expected age
  by one year because that occurrence already passed. Read the expected age
  from the flow's own date math, not from a fixed `8`.