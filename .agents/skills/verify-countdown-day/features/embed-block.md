# Embed block

A ` ```countdown ` fenced code block renders the event list inside any note,
live-updating with the store. Options: `type:` (comma separated) and `limit:`.

## Sub-features

- `type: birthday` / `type: countdown,anniversary` filters by event type.
- `limit: N` caps the rendered cards.
- Invalid lines are ignored and reported once in `.countdown-embed__warning`.
- Empty result renders `.countdown-embed__empty`.
- Cards render read-only (`actions: false`) inside `.countdown-embed__grid`, and
  clicking a card opens its note (`openEvent`).
- Re-renders on every store change (new or edited events, no reload).

## How to get to it (user POV)

1. Create a note, e.g. `Dashboard.md`.
2. Add a fenced block:

   ````
   ```countdown
   type: birthday
   limit: 3
   ```
   ````

3. Switch to reading view (Ctrl+E) or open the note read-only.
4. The block shows the same cards as the tab, without the pin/edit/delete
   actions.

## Driving it with the harness

The note content is input data, so writing it into the scratch vault is fine;
opening it must go through the app.

```js
writeFileSync(path.join(paths.vault, "Dashboard.md"),
  "# Dashboard\n\n```countdown\ntype: birthday\nlimit: 3\n```\n");
await page.keyboard.press("Control+O");          // quick switcher
await page.keyboard.type("Dashboard");
await page.keyboard.press("Enter");
await page.keyboard.press("Control+E");          // reading view
await page.locator(".countdown-embed__grid .countdown-card").first().waitFor();
```

Observable end state: `.countdown-embed` exists in the rendered note, the card
count honours `limit`, non-birthday events are filtered out, and the same note
in edit mode shows the raw fenced block instead.

## Gotchas

- The block renders only in reading view / hover preview; the live preview pane
  in edit mode may show the source. Toggle with Ctrl+E and assert after the
  render settles.
- Creating events through the form after the note is open must update the block
  without a reload; that store subscription is the thing worth proving, so add
  the event after the note is visible.
- `type:` values are case-insensitive but must be one of `countdown`,
  `anniversary`, `birthday`; anything else goes to the warning line.
- Not yet observed in a real window: this whole feature has no flow script yet.