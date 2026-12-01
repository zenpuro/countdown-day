import { afterEach, describe, expect, it } from 'vitest';
import { Notice } from '../mocks/obsidian';
import { ReminderService } from '../../src/reminders/scheduler';
import type CountdownDayPlugin from '../../src/main';
import type { CountdownEvent } from '../../src/event-store/event';
import { setLocale } from '../../src/settings-i18n/i18n';

const TODAY = new Date(2025, 9, 16); // 2025-10-16

const ev = (overrides: Partial<CountdownEvent>): CountdownEvent => ({
	path: `Countdowns/${overrides.name ?? 'event'}.md`,
	name: 'event',
	type: 'countdown',
	date: '2030-01-01',
	calendar: 'solar',
	leapMonth: false,
	repeat: 'none',
	...overrides,
});

/** Plugin double: only the seams check() touches (store, notified-state save). */
const pluginWith = (events: CountdownEvent[]) => ({
	store: { getEvents: () => events },
	setNotifiedState: async () => {},
});

afterEach(() => {
	setLocale('en');
	Notice.shown.length = 0;
});

describe('ReminderService delivery copy', () => {
	it('delivers a birthday notification with the turned age', async () => {
		setLocale('zh');
		const service = new ReminderService(
			pluginWith([
				ev({
					name: '小明',
					type: 'birthday',
					date: '1995-10-19',
					repeat: 'yearly',
					remind: [3],
				}),
			]) as unknown as CountdownDayPlugin,
		);

		await service.check(TODAY);

		// birthday on 2025-10-19 → turns 30
		expect(Notice.shown.map((notice) => notice.message)).toEqual([
			'「小明30岁生日」还有 3 天',
		]);
	});

	it('delivers a non-birthday notification with the plain name', async () => {
		setLocale('zh');
		const service = new ReminderService(
			pluginWith([
				ev({ name: '旅行', date: '2025-10-19', remind: [3] }),
			]) as unknown as CountdownDayPlugin,
		);

		await service.check(TODAY);

		expect(Notice.shown.map((notice) => notice.message)).toEqual([
			'「旅行」还有 3 天',
		]);
	});
});
