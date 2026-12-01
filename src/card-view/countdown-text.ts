import {
	nextOccurrence,
	solarToLunar,
	type OccurrenceResult,
} from '../date-engine/date-engine';
import type { CountdownEvent } from '../event-store/event';
import { t } from '../settings-i18n/i18n';

/** Parse an event's stored `yyyy-MM-dd` into engine input. */
export function occurrenceOf(event: CountdownEvent, today: Date): OccurrenceResult {
	const [y, m, d] = event.date.split('-').map(Number);
	return nextOccurrence(
		{
			date: { y, m, d, leapMonth: event.leapMonth },
			calendar: event.calendar,
			repeat: event.repeat,
			...(event.repeat === 'custom' && event.repeatEvery !== undefined
				? { repeatEvery: event.repeatEvery }
				: {}),
		},
		today,
	);
}

/**
 * Occurrence for row display. Anniversaries (纪念日) count UP from the
 * original date once it has passed — 已经 N 天 with the stored date, like
 * the reference apps — instead of rolling to the next yearly occurrence
 * (which would show a future year). Future anniversaries and every other
 * type are unchanged.
 */
export function cardOccurrence(event: CountdownEvent, today: Date): OccurrenceResult {
	const occurrence = occurrenceOf(event, today);
	if (event.type !== 'anniversary') return occurrence;
	const asFixed = occurrenceOf({ ...event, repeat: 'none' }, today);
	// past anchor → next = null, negative daysUntil → 已经 N 天 + stored date
	return asFixed.daysUntil < 0 ? asFixed : occurrence;
}

export type CountdownKind = 'future' | 'today' | 'past';

/** Split countdown state for the row UI: prefix word (还有/今天/已经) + day count. */
export function countdownParts(occurrence: OccurrenceResult): {
	kind: CountdownKind;
	days: number | null;
} {
	if (occurrence.daysUntil > 0) return { kind: 'future', days: occurrence.daysUntil };
	if (occurrence.daysUntil === 0) return { kind: 'today', days: null };
	return { kind: 'past', days: -occurrence.daysUntil };
}

/**
 * Name shown for an event, with the age a birthday turns at its next
 * occurrence appended. Derived on read (never stored) so it stays right as
 * years pass; `event.date` holds the birth year in the event's own calendar.
 */
export function eventDisplayName(event: CountdownEvent, next: Date | null): string {
	if (event.type !== 'birthday' || next === null) return event.name;
	const nextYear =
		event.calendar === 'lunar' ? solarToLunar(next).y : next.getFullYear();
	const age = nextYear - Number(event.date.split('-')[0]);
	return age >= 1 ? event.name + t('card-view.birthdaySuffix', { n: age }) : event.name;
}

/** Localized prefix word for a countdown kind. */
export function countdownPrefix(kind: CountdownKind): string {
	return t(`card-view.prefix.${kind}` as never);
}
