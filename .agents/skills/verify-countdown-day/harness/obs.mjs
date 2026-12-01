// Shared CDP helpers for driving the scratch Obsidian instance.
// Everything here targets the instance recorded in <temp>/state.json and
// refuses to act on a window whose vault is not the scratch vault.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const here = path.dirname(fileURLToPath(import.meta.url));

/** Repo root: harness/ -> verify-countdown-day/ -> skills/ -> .agents/ -> repo. */
export const REPO_ROOT = path.resolve(here, "../../../..");
export const SKILL_DIR = path.resolve(here, "..");
export const EVIDENCE_ROOT = path.join(SKILL_DIR, "evidence");

export const config = {
	obsidianExe: process.env.OBSIDIAN_EXE ?? "D:\\software\\Obsidian\\Obsidian.exe",
	port: Number(process.env.VERIFY_CDP_PORT ?? 9333),
	// Home-repo convention: scratch artifacts under <repo>/temp/, never the vault.
	tempRoot:
		process.env.VERIFY_TEMP ?? "D:\\repo\\zenpuro\\home\\temp\\verify-countdown-day",
	vaultName: "verify-vault",
};

export const paths = {
	vault: path.join(config.tempRoot, config.vaultName),
	userdata: path.join(config.tempRoot, "userdata"),
	state: path.join(config.tempRoot, "state.json"),
	plugin: path.join(
		config.tempRoot,
		config.vaultName,
		".obsidian",
		"plugins",
		"countdown-day",
	),
};

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function withTimeout(promise, ms, label) {
	let timer;
	return Promise.race([
		promise,
		new Promise((_, reject) => {
			timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
		}),
	]).finally(() => clearTimeout(timer));
}

export function sha256(file) {
	return createHash("sha256").update(readFileSync(file)).digest("hex");
}

export function readState() {
	if (!existsSync(paths.state)) return null;
	return JSON.parse(readFileSync(paths.state, "utf8"));
}

export function writeState(state) {
	mkdirSync(config.tempRoot, { recursive: true });
	writeFileSync(paths.state, JSON.stringify(state, null, 2));
}

/** True when the OS still knows this pid (tasklist, exact pid filter). */
export function pidAlive(pid) {
	if (!pid) return false;
	const out = spawnSync("tasklist", ["/FI", `PID eq ${pid}`, "/FO", "CSV", "/NH"], {
		encoding: "utf8",
	});
	return out.stdout.includes(`,${pid},`) || out.stdout.includes(`"${pid}"`);
}

/** Kill a process tree we started. Never call this with a pid you did not record. */
export function killTree(pid) {
	if (!pid) return;
	spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { encoding: "utf8" });
}

/**
 * Chromium stops painting when the window is occluded, and CDP
 * Page.captureScreenshot then waits forever. Raising the scratch window
 * restores frames; matching the vault name keeps the user's windows out.
 */
export function focusScratchWindow() {
	if (process.platform !== "win32") return false;
	const script = [
		"Add-Type -Namespace V -Name W -MemberDefinition '[DllImport(\"user32.dll\")] public static extern bool SetForegroundWindow(IntPtr hWnd);[DllImport(\"user32.dll\")] public static extern bool ShowWindow(IntPtr hWnd,int nCmdShow);' -ErrorAction Stop;",
		`$p = Get-Process Obsidian -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle -like '*${config.vaultName}*Obsidian*' } | Select-Object -First 1;`,
		"if ($p) { [void][V.W]::ShowWindow($p.MainWindowHandle, 9); [void][V.W]::SetForegroundWindow($p.MainWindowHandle); 'ok' } else { 'no-window' }",
	].join(" ");
	const out = spawnSync("powershell", ["-NoProfile", "-Command", script], {
		encoding: "utf8",
	});
	return out.stdout.trim().endsWith("ok");
}

export async function cdpVersion(timeoutMs = 3000) {
	try {
		const res = await withTimeout(
			fetch(`http://127.0.0.1:${config.port}/json/version`),
			timeoutMs,
			"cdp version",
		);
		return res.ok ? await res.json() : null;
	} catch {
		return null;
	}
}

export async function connect() {
	return chromium.connectOverCDP(`http://127.0.0.1:${config.port}`, {
		timeout: 20000,
	});
}

/** The main Obsidian window: the page whose DOM exposes window.app + a vault. */
export async function mainWindow(browser, timeoutMs = 60000) {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		for (const page of browser.contexts().flatMap((c) => c.pages())) {
			if (!page.url().includes("obsidian.md/index.html")) continue;
			const ok = await page
				.evaluate(() => Boolean(window.app?.vault?.adapter?.getBasePath?.()))
				.catch(() => false);
			if (ok) return page;
		}
		await sleep(500);
	}
	throw new Error("no Obsidian main window carrying window.app was found");
}

export async function vaultPathOf(page) {
	return page.evaluate(() => window.app.vault.adapter.getBasePath());
}

/** Refuse to drive anything but the scratch vault. */
export async function assertScratchVault(page) {
	const vault = (await vaultPathOf(page)).replace(/\\/g, "/").toLowerCase();
	const expected = paths.vault.replace(/\\/g, "/").toLowerCase();
	if (vault !== expected) {
		throw new Error(
			`refusing to drive: window vault is ${vault}, expected scratch vault ${expected}`,
		);
	}
}

/**
 * Full-viewport screenshot. Uses an explicit clip: a surface capture of the
 * whole window can hang on Electron, while a clipped one returns. Retries
 * after re-focusing the window because occluded windows stop painting.
 */
export async function shot(page, file) {
	mkdirSync(path.dirname(file), { recursive: true });
	const cdp = await page.context().newCDPSession(page);
	const viewport = await page.evaluate(() => ({
		width: window.innerWidth,
		height: window.innerHeight,
	}));
	const clip = { x: 0, y: 0, width: viewport.width, height: viewport.height, scale: 1 };
	let lastError;
	try {
		for (let attempt = 0; attempt < 5; attempt++) {
			focusScratchWindow();
			try {
				const result = await withTimeout(
					cdp.send("Page.captureScreenshot", { format: "png", clip }),
					6000,
					"screenshot",
				);
				writeFileSync(file, Buffer.from(result.data, "base64"));
				return file;
			} catch (error) {
				lastError = error;
				await sleep(500);
			}
		}
	} finally {
		await cdp.detach().catch(() => {});
	}
	throw new Error(`screenshot failed: ${lastError?.message ?? "unknown"}`);
}

/** Click the first visible element whose text matches one of the labels. */
export async function clickByText(scope, labels, timeoutMs = 15000) {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		for (const label of labels) {
			const button = scope.getByRole("button", { name: label, exact: true });
			if (await button.count()) {
				if (await button.first().isVisible().catch(() => false)) {
					await button.first().click({ timeout: 5000 });
					return true;
				}
			}
		}
		await sleep(300);
	}
	return false;
}

/** Poll until `probe` resolves truthy or the timeout expires. */
export async function waitFor(probe, timeoutMs, label) {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		if (await probe()) return true;
		await sleep(400);
	}
	throw new Error(`timed out waiting for ${label}`);
}

/**
 * The settings surface. Obsidian 1.12 renders it as a modal inside the main
 * window; 1.15 opens it as its own window target. Both expose the same
 * vertical-tab DOM, so find whichever page currently carries it.
 */
export async function findSettingsSurface(browser, timeoutMs = 15000) {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		for (const page of browser.contexts().flatMap((c) => c.pages())) {
			const isSettings = await page
				.evaluate(
					() =>
						Boolean(document.querySelector(".vertical-tab-content")) &&
						document.querySelectorAll(".vertical-tab-nav-item").length > 0,
				)
				.catch(() => false);
			if (isSettings) return page;
		}
		await sleep(400);
	}
	return null;
}

/**
 * First-run path: answer the vault trust dialog, then switch the plugin on
 * in Settings -> Community plugins. Real UI only; nothing is written behind
 * the app's back. Works for both the in-window settings modal (1.12) and the
 * separate settings window (1.15).
 */
export async function ensurePluginEnabled(browser, page, log = console.log) {
	const ribbon = page.locator(
		".side-dock-ribbon-action:has(svg.lucide-calendar-clock)",
	);
	if (await ribbon.count()) return "already-enabled";

	const trusted = await clickByText(
		page,
		["信任仓库作者并启用插件", "Trust author and enable plugins"],
		3000,
	);
	log(trusted ? "trust dialog: trusted author" : "trust dialog: not shown");
	if (trusted) await sleep(1500);
	if (await ribbon.count()) return trusted ? "trusted" : "already-enabled";

	await page
		.locator(".workspace-drawer-vault-actions svg.lucide-settings")
		.click({ timeout: 10000 })
		.catch(() => page.keyboard.press("Control+Comma"));
	const surface = await findSettingsSurface(browser);
	if (!surface) throw new Error("settings surface did not open");

	const navItem = surface.locator(".vertical-tab-nav-item", {
		hasText: /第三方插件|Community plugins/,
	});
	if (await navItem.count()) {
		await navItem.first().click({ timeout: 10000 });
		await sleep(800);
	}

	// 1.15 tags the row with data-plugin-id; 1.12 only prints the plugin name.
	const tagged = surface.locator(
		'[data-plugin-id="countdown-day"] .setting-item-control input[type="checkbox"]',
	);
	const byName = surface
		.locator(".setting-item.mod-toggle", { hasText: "Countdown Day" })
		.locator('input[type="checkbox"]');
	const toggle = (await tagged.count()) ? tagged : byName;
	await toggle.first().waitFor({ state: "attached", timeout: 15000 });
	if (!(await toggle.first().isChecked())) {
		await toggle.first().click({ timeout: 10000 });
		await sleep(1200);
	}
	// a guarded toggle can raise a "turn on community plugins" confirm
	await clickByText(
		surface,
		["开启社区插件", "Enable community plugins", "启用"],
		1500,
	);

	await waitFor(
		async () => (await ribbon.count()) > 0,
		20000,
		"countdown-day ribbon icon after enabling",
	);

	if (surface === page) {
		await page.keyboard.press("Escape");
		await waitFor(
			async () => (await page.locator(".vertical-tab-nav-item").count()) === 0,
			8000,
			"settings modal to close",
		);
	} else {
		await surface.close().catch(() => {});
	}
	await sleep(600);
	focusScratchWindow();
	return "enabled-via-settings";
}

/** Open the countdown tab from the ribbon icon (the entry point a user clicks). */
export async function openCountdownView(page) {
	const ribbon = page.locator(
		".side-dock-ribbon-action:has(svg.lucide-calendar-clock)",
	);
	await ribbon.first().click({ timeout: 10000 });
	await waitFor(
		async () => (await page.locator(".countdown-day-view").count()) > 0,
		15000,
		"countdown view",
	);
	return page.locator(".countdown-day-view");
}

/** Remove the scratch vault + profile. Callers must keep evidence elsewhere. */
export function removeScratch() {
	for (const dir of [paths.vault, paths.userdata]) {
		if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
	}
	if (existsSync(paths.state)) rmSync(paths.state, { force: true });
}