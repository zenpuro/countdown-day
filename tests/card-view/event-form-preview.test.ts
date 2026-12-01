import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from 'obsidian';
import { EventFormModal } from '../../src/card-view/event-form-modal';
import type { EventInput } from '../../src/event-store/frontmatter';
import type { CountdownEvent } from '../../src/event-store/event';
import { setLocale } from '../../src/settings-i18n/i18n';

/** Draft the modal opens on (editing seeds the form state directly). */
const draft = (overrides: Partial<CountdownEvent>): CountdownEvent => ({
	path: `Countdowns/${overrides.name ?? 'event'}.md`,
	name: 'event',
	type: 'countdown',
	date: '1995-06-01',
	calendar: 'solar',
	leapMonth: false,
	repeat: 'none',
	...overrides,
});

interface Submitted {
	fileName: string;
	input: EventInput;
}

function openForm(editing: CountdownEvent) {
	const submitted: Submitted[] = [];
	const modal = new EventFormModal(new App(), {
		editing,
		onSubmit: async (fileName, input) => {
			submitted.push({ fileName, input });
		},
	});
	modal.onOpen();

	const query = <T extends HTMLElement>(selector: string): T =>
		modal.contentEl.querySelector(selector) as T;

	return {
		modal,
		submitted,
		input: query<HTMLInputElement>('.countdown-form__name'),
		preview: query<HTMLElement>('.countdown-form__name-preview'),
		save: query<HTMLButtonElement>('.countdown-form__save'),
	};
}

afterEach(() => {
	setLocale('en');
	vi.useRealTimers();
});

describe('EventFormModal birthday name preview', () => {
	it('previews the composed label and saves the typed name unchanged', async () => {
		vi.useFakeTimers({ now: new Date(2025, 9, 16) });
		setLocale('zh');
		const form = openForm(
			draft({ name: '小明', type: 'birthday', date: '1995-06-01', repeat: 'yearly' }),
		);

		expect(form.preview.hidden).toBe(false);
		expect(form.preview.textContent).toBe('显示为：小明31岁生日');

		form.save.click();

		expect(form.submitted).toEqual([
			{
				fileName: '小明',
				input: {
					type: 'birthday',
					date: '1995-06-01',
					calendar: 'solar',
					repeat: 'yearly',
				},
			},
		]);
	});

	it('updates the preview on input without re-rendering the field', () => {
		vi.useFakeTimers({ now: new Date(2025, 9, 16) });
		setLocale('zh');
		const form = openForm(
			draft({ name: '小明', type: 'birthday', date: '1995-06-01', repeat: 'yearly' }),
		);
		const input = form.input;

		input.value = '小红';
		input.dispatchEvent(new Event('input'));

		expect(form.preview.textContent).toBe('显示为：小红31岁生日');
		// same element still in the DOM: the preview refreshed in place, no re-render
		expect(form.modal.contentEl.querySelector('.countdown-form__name')).toBe(input);
	});

	it('hides the preview when the birth date is still ahead this year', () => {
		vi.useFakeTimers({ now: new Date(2025, 9, 16) });
		setLocale('zh');
		const form = openForm(
			draft({ name: '小明', type: 'birthday', date: '2025-12-01', repeat: 'yearly' }),
		);

		expect(form.preview.hidden).toBe(true);
		expect(form.preview.textContent).toBe('');
	});

	it('hides the preview for non-birthday types', () => {
		vi.useFakeTimers({ now: new Date(2025, 9, 16) });
		setLocale('zh');
		const form = openForm(draft({ name: '旅行', date: '1995-06-01' }));

		expect(form.preview.hidden).toBe(true);
		expect(form.preview.textContent).toBe('');
	});
});
