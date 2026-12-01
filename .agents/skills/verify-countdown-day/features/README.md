# countdown-day feature map

What a user can touch in this plugin, how to reach it in the real app, and what
observable end state proves it works. Drive every entry through the harness
described in [../SKILL.md](../SKILL.md); do not fall back to jsdom tests as
proof of UI behavior.

| Feature | File | Proof status |
| --- | --- | --- |
| Birthday turning-age suffix | [birthday-age-suffix.md](birthday-age-suffix.md) | **Proven** by `harness/flows/birthday-age-suffix.mjs` |
| Create a countdown event | [create-countdown-event.md](create-countdown-event.md) | Mapped, not scripted |
| Lunar calendar toggle + date picker | [lunar-calendar-toggle.md](lunar-calendar-toggle.md) | Mapped, not scripted |
| Reminders | [reminders.md](reminders.md) | Mapped, not scripted (form + frontmatter only) |
| Embed block | [embed-block.md](embed-block.md) | Mapped, not scripted |

Status is honest: only the birthday flow has been executed end to end against a
real Obsidian window. The rest describe the user path the code implements; the
first agent to script one should update its row.

Surface inventory (what the plugin adds to Obsidian):

- Ribbon icon + command `倒数纪念日` opening the sidebar-less main-area tab
  (`src/card-view/register.ts`).
- The tab: filter tabs, sorted card rows, FAB, empty state
  (`src/card-view/countdown-view.ts`, `event-card.ts`).
- Event form modal as a bottom sheet: type, name, date, remind, repeat, note
  (`src/card-view/event-form-modal.ts`, `form-sheets.ts`, `date-picker.ts`).
- Delete confirm and the swipe actions (`confirm-modal.ts`).
- `countdown` fenced code block (`src/embed-block/`).
- Reminder checks every 10 minutes plus on store change
  (`src/reminders/scheduler.ts`).

Shared preconditions: `npm run build`, an isolated instance from
`harness/launch.mjs`, plugin enabled (`ensurePluginEnabled`). The scratch vault
holds no events, so every journey starts from the empty state.