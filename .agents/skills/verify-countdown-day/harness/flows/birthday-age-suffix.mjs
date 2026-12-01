// Proof flow: birthday events show the turning-age suffix.
// Drives the real user path (ribbon -> tab -> + -> type 生日 -> name -> date
// picker -> save), then checks the rendered card AND the note file on disk.
// Writes screenshots + result.json under <skill>/evidence/<timestamp>_<flow>/.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
	assertScratchVault,
	connect,
	EVIDENCE_ROOT,
	ensurePluginEnabled,
	mainWindow,
	openCountdownView,
	paths,
	REPO_ROOT,
	sha256,
	shot,
	sleep,
	waitFor,
} from "../obs.mjs";

const NAME = "小明";
const runStamp = new Date().toISOString().replace(/[:.]/g, "-");
const outDir = path.join(EVIDENCE_ROOT, `${runStamp}_birthday-age-suffix`);
mkdirSync(outDir, { recursive: true });

const checks = [];
function check(name, ok, detail) {
	checks.push({ name, ok, detail });
	console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

function birthdayDate(today) {
	// Same month/day eight years back: the next occurrence lands this year, so
	// the expected age is today's year minus the birth year whatever day the
	// run happens. 29 Feb falls back to the 28th, which has already passed.
	const year = today.getFullYear() - 8;
	const month = today.getMonth() + 1;
	const day = month === 2 && today.getDate() === 29 ? 28 : today.getDate();
	const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
	const occurrence = new Date(today.getFullYear(), month - 1, day);
	const nextYear = occurrence >= todayStart ? today.getFullYear() : today.getFullYear() + 1;
	return { year, month, day, age: nextYear - year };
}

function parseMonthTitle(text) {
	const zh = /(\d{4})\s*年\s*(\d{1,2})\s*月/.exec(text);
	if (zh) return { y: Number(zh[1]), m: Number(zh[2]) };
	const en = /(\d{1,2})\s*\/\s*(\d{4})/.exec(text);
	if (en) return { y: Number(en[2]), m: Number(en[1]) };
	return null;
}

/** Drive the grid date picker (month title -> decade grid -> day) to y-m-d. */
async function pickDate(page, { year, month, day }) {
	await page.locator(".countdown-form__date-value").first().click({ timeout: 10000 });
	await page.locator(".countdown-datepicker").first().waitFor({ timeout: 10000 });
	await shot(page, path.join(outDir, "03-date-sheet.png"));

	await page.locator(".countdown-datepicker__month").click({ timeout: 10000 });
	await page.locator(".countdown-datepicker__years").waitFor({ timeout: 10000 });
	for (let i = 0; i < 30; i++) {
		const years = (
			await page.locator(".countdown-datepicker__year").allInnerTexts()
		).map(Number);
		if (years.includes(year)) break;
		const forward = year > years[years.length - 1];
		await page.locator(".countdown-datepicker__nav").nth(forward ? 1 : 0).click();
		await sleep(250);
	}
	await shot(page, path.join(outDir, "04-decade-grid.png"));
	await page
		.locator(".countdown-datepicker__year")
		.filter({ hasText: new RegExp(`^${year}$`) })
		.click({ timeout: 10000 });
	await sleep(300);

	for (let i = 0; i < 30; i++) {
		const current = parseMonthTitle(
			await page.locator(".countdown-datepicker__month").innerText(),
		);
		if (!current) throw new Error("cannot parse the picker month title");
		if (current.y === year && current.m === month) break;
		const forward = year * 12 + month > current.y * 12 + current.m;
		await page.locator(".countdown-datepicker__nav").nth(forward ? 1 : 0).click();
		await sleep(250);
	}
	await page
		.locator(".countdown-datepicker__day")
		.filter({ hasText: new RegExp(`^${day}$`) })
		.click({ timeout: 10000 });
	await sleep(300);
	await shot(page, path.join(outDir, "05-day-picked.png"));
	await page
		.locator("button.countdown-sheet__confirm:not(.countdown-form__save)")
		.click({ timeout: 10000 });
	await sleep(600);
}

const today = new Date();
const birth = birthdayDate(today);
const isoBirth = `${birth.year}-${String(birth.month).padStart(2, "0")}-${String(
	birth.day,
).padStart(2, "0")}`;

let browser;
try {
	browser = await connect();
	const page = await mainWindow(browser);
	await assertScratchVault(page);

	const locale = await page.evaluate(() => window.moment?.locale?.() ?? "unknown");
	const zh = locale.startsWith("zh");
	const suffix = zh ? `${birth.age}岁生日` : ` (turning ${birth.age})`;
	const expectedPreview = zh
		? `显示为：${NAME}${suffix}`
		: `Shown as: ${NAME}${suffix}`;
	const expectedCard = `${NAME}${suffix}`;

	await ensurePluginEnabled(browser, page, (line) => console.log(`setup: ${line}`));
	await openCountdownView(page);
	await sleep(600);
	await shot(page, path.join(outDir, "01-countdown-tab.png"));

	await page.locator(".countdown-fab").click({ timeout: 10000 });
	await page.locator(".countdown-form").waitFor({ timeout: 10000 });
	await page
		.locator(".countdown-form__seg", { hasText: zh ? "生日" : "Birthday" })
		.first()
		.click({ timeout: 10000 });
	await sleep(400);
	const placeholder = await page
		.locator(".countdown-form__name")
		.getAttribute("placeholder");
	check(
		"birthday name placeholder follows the type",
		zh ? placeholder === "TA的名字" : /name/i.test(placeholder ?? ""),
		placeholder ?? "<none>",
	);

	await page.locator(".countdown-form__name").fill(NAME, { timeout: 10000 });
	await sleep(400);
	await shot(page, path.join(outDir, "02-form-birthday.png"));

	await pickDate(page, birth);
	const dateValue = await page.locator(".countdown-form__date-value").first().innerText();
	check(
		"picked date is shown in the form",
		dateValue.includes(String(birth.year)) && dateValue.includes(String(birth.day)),
		dateValue.replace(/\n/g, " "),
	);

	const preview = (
		await page.locator(".countdown-form__name-preview").innerText()
	).trim();
	await shot(page, path.join(outDir, "06-preview-before-save.png"));
	check("form preview shows the turning-age label", preview === expectedPreview, preview);

	await page.locator(".countdown-form__save").click({ timeout: 10000 });
	await waitFor(
		async () => (await page.locator(".countdown-card").count()) > 0,
		15000,
		"event card after save",
	);
	const cardName = (
		await page.locator(".countdown-card__name").first().innerText()
	).trim();
	check("card label carries the turning-age suffix", cardName === expectedCard, cardName);
	const cardText = (await page.locator(".countdown-card").first().innerText()).replace(
		/\n/g,
		" | ",
	);
	await shot(page, path.join(outDir, "07-card.png"));

	// Side effect on disk: base name stays the file name and no name key is written.
	const noteRel = path.join("Countdowns", `${NAME}.md`);
	const notePath = path.join(paths.vault, noteRel);
	const noteExists = existsSync(notePath);
	check("event note written under the event folder", noteExists, noteRel);
	if (noteExists) {
		copyFileSync(notePath, path.join(outDir, "created-note.md"));
		const raw = readFileSync(notePath, "utf8");
		const frontmatter = raw.split("---")[1] ?? "";
		check(
			"frontmatter stores the base name, not the derived label",
			!/^\s*name\s*:/m.test(frontmatter),
			frontmatter.trim().split("\n").join(" | "),
		);
		check(
			"frontmatter keeps type/date/calendar/repeat",
			/type:\s*birthday/.test(frontmatter) &&
				new RegExp(`date:\\s*${isoBirth}`).test(frontmatter) &&
				/calendar:\s*solar/.test(frontmatter) &&
				/repeat:\s*yearly/.test(frontmatter),
			`expected date ${isoBirth}`,
		);
		check(
			"file name stays the base name",
			path.basename(notePath) === `${NAME}.md`,
			path.basename(notePath),
		);
	}

	const manifest = JSON.parse(
		readFileSync(path.join(REPO_ROOT, "manifest.json"), "utf8"),
	);
	const result = {
		flow: "birthday-age-suffix",
		startedAt: runStamp,
		finishedAt: new Date().toISOString(),
		plugin: {
			version: manifest.version,
			mainJsSha256: sha256(path.join(REPO_ROOT, "main.js")),
		},
		locale,
		appVersion: (await page.title()).split(" ").pop(),
		input: { name: NAME, birthDate: isoBirth, expectedAge: birth.age },
		observed: { placeholder, dateValue, preview, cardName, cardText, noteRel },
		checks,
	};
	writeResult(result);
	process.exitCode = checks.every((c) => c.ok) ? 0 : 1;
} catch (error) {
	console.error(`flow failed: ${error?.message ?? error}`);
	try {
		if (browser) {
			const pages = browser.contexts().flatMap((c) => c.pages());
			let index = 0;
			for (const openPage of pages) {
				await shot(openPage, path.join(outDir, `99-failure-${index++}.png`)).catch(() => {});
			}
		}
	} catch {
		/* best effort */
	}
	checks.push({ name: "flow completed", ok: false, detail: String(error?.message ?? error) });
	writeResult({ flow: "birthday-age-suffix", startedAt: runStamp, checks, error: String(error) });
	process.exitCode = 1;
} finally {
	await browser?.close().catch(() => {});
}

function writeResult(result) {
	writeFileSync(path.join(outDir, "result.json"), JSON.stringify(result, null, 2));
	console.log(`\nevidence: ${outDir}`);
	console.log(`checks: ${checks.filter((c) => c.ok).length}/${checks.length} passed`);
}
