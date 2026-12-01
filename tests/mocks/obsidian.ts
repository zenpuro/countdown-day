/**
 * Runtime stub for the `obsidian` package (it ships typings only, no JS
 * entry). Includes the DOM helper exports src/ imports (createEl family)
 * and the HTMLElement prototype augmentations Obsidian injects at runtime
 * (setCssStyles) so view-rendering code paths run under jsdom.
 */
export class App {}

/**
 * Minimal Modal base: real Obsidian builds containerEl/modalEl/contentEl
 * before onOpen and drives lifecycle via open()/close(). Sheet-rendering
 * tests (form-sheets) call onOpen() directly against this structure.
 */
export class Modal {
	app?: App;
	containerEl: HTMLElement;
	modalEl: HTMLElement;
	contentEl: HTMLElement;

	constructor(app?: App) {
		this.app = app;
		this.containerEl = document.createElement('div');
		this.modalEl = document.createElement('div');
		this.contentEl = document.createElement('div');
		this.modalEl.appendChild(this.contentEl);
		this.containerEl.appendChild(this.modalEl);
	}

	open(): void {
		this.onOpen();
	}

	close(): void {
		this.onClose();
	}

	onOpen(): void {}

	onClose(): void {}
}

/** Minimal base so the note picker (event form) can extend it at import time. */
export class FuzzySuggestModal<T> extends Modal {
	setPlaceholder(_text: string): void {}

	getItems(): T[] {
		return [];
	}

	getItemText(_item: T): string {
		return '';
	}

	onChooseItem(_item: T): void {}
}

/** Minimal base so FolderSuggest (settings-tab) can extend it at import time. */
export class AbstractInputSuggest<T> {
	constructor(
		public app: App,
		public inputEl: HTMLInputElement,
	) {}
	getSuggestions(_query: string): T[] {
		return [];
	}
	/** Mirrors the real API: writes the input text only — never fires
	 * TextComponent.onChange (the regression FolderSuggest.onSelect covers). */
	setValue(value: string): void {
		this.inputEl.value = value;
	}
	getValue(): string {
		return this.inputEl.value;
	}
	close(): void {}
}

export class Plugin {}

/** Captures the copy Obsidian would toast (reminder delivery tests read it). */
export class Notice {
	static readonly shown: Notice[] = [];

	constructor(public message: string) {
		Notice.shown.push(this);
	}
}

export class TFile {
	path = '';
	name = '';
	basename = '';
	extension = 'md';
}

export class TFolder {
	children: unknown[] = [];
}

/** Desktop in tests; mobile-specific branches stay uncovered. */
export const Platform = { isMobile: false };

/** Stub for settings-tab: CountdownSettingTab extends this at import time. */
export class PluginSettingTab {
	containerEl: HTMLElement = document.createElement('div');
	constructor(
		public app: App,
		public plugin: unknown,
	) {}
	display(): void {}
}

/** Captured addText components so tests can drive the onChange callback. */
export interface MockTextComponent {
	inputEl: HTMLInputElement;
	fireChange(value: string): void;
}
export const textComponents: MockTextComponent[] = [];

export class Setting {
	/** Real Obsidian appends settingEl (name/desc + controlEl) to the container. */
	settingEl: HTMLElement = createDiv();
	controlEl: HTMLElement = createDiv();

	constructor(public containerEl: HTMLElement) {
		this.settingEl.appendChild(this.controlEl);
		this.containerEl.appendChild(this.settingEl);
	}
	setName(_name: string): this {
		return this;
	}
	setDesc(_desc: string): this {
		return this;
	}
	addText(cb: (component: never) => unknown): this {
		const inputEl = document.createElement('input');
		let changeCb: ((value: string) => unknown) | null = null;
		const component = {
			inputEl,
			setPlaceholder(): unknown {
				return component;
			},
			setValue(value: string): unknown {
				inputEl.value = value;
				return component;
			},
			onChange(onChangeCb: (value: string) => unknown): unknown {
				changeCb = onChangeCb;
				return component;
			},
			// BaseComponent.then is Obsidian's thenable chain hook
			then(thenCb: (c: unknown) => unknown): unknown {
				thenCb(component);
				return component;
			},
		};
		textComponents.push({
			inputEl,
			fireChange: (value: string) => changeCb?.(value),
		});
		cb(component as never);
		return this;
	}
}

/* ---- DOM helpers ----
 * Obsidian injects `createEl`/`createDiv`/`createSpan` as globals and as
 * HTMLElement methods at runtime, and augments `setCssStyles`. Types come
 * from obsidian.d.ts; these stubs provide the runtime behavior under jsdom.
 */

type DomElementInfo = { cls?: string; text?: string; attr?: Record<string, string> };

function applyInfo<T extends HTMLElement>(el: T, o?: DomElementInfo | string): T {
	if (typeof o === 'string') el.className = o;
	else if (o) {
		if (o.cls) el.className = o.cls;
		if (o.text !== undefined) el.textContent = o.text;
		if (o.attr) for (const [k, v] of Object.entries(o.attr)) el.setAttribute(k, v);
	}
	return el;
}

function makeEl<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	o?: DomElementInfo | string,
): HTMLElementTagNameMap[K] {
	return applyInfo(document.createElement(tag), o);
}

const g = globalThis as unknown as Record<string, unknown>;

g.createEl ??= (tag: keyof HTMLElementTagNameMap, o?: DomElementInfo | string) => makeEl(tag, o);
g.createDiv ??= (o?: DomElementInfo | string) => makeEl('div', o);
g.createSpan ??= (o?: DomElementInfo | string) => makeEl('span', o);

const proto = HTMLElement.prototype as unknown as Record<string, unknown>;

proto.createEl ??= function (this: HTMLElement, tag: keyof HTMLElementTagNameMap, o?: DomElementInfo | string) {
	const el = makeEl(tag, o);
	this.append(el);
	return el;
};
proto.createDiv ??= function (this: HTMLElement, o?: DomElementInfo | string) {
	const el = makeEl('div', o);
	this.append(el);
	return el;
};
proto.createSpan ??= function (this: HTMLElement, o?: DomElementInfo | string) {
	const el = makeEl('span', o);
	this.append(el);
	return el;
};
proto.setCssStyles ??= function (this: HTMLElement, styles: Partial<CSSStyleDeclaration>) {
	Object.assign(this.style, styles);
};
proto.empty ??= function (this: HTMLElement) {
	this.textContent = '';
};
proto.addClass ??= function (this: HTMLElement, ...classes: string[]) {
	this.classList.add(...classes);
};
proto.removeClass ??= function (this: HTMLElement, ...classes: string[]) {
	this.classList.remove(...classes);
};
proto.toggleClass ??= function (this: HTMLElement, cls: string, value?: boolean) {
	this.classList.toggle(cls, value);
};
