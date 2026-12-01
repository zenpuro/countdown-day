// Read-only health check: is this instance worth driving?
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import {
	assertScratchVault,
	cdpVersion,
	config,
	connect,
	mainWindow,
	paths,
	pidAlive,
	readState,
	REPO_ROOT,
	sha256,
	SKILL_DIR,
	EVIDENCE_ROOT,
} from "./obs.mjs";

const failures = [];
const warnings = [];
const pass = (message) => console.log(`PASS  ${message}`);
const fail = (message) => {
	failures.push(message);
	console.log(`FAIL  ${message}`);
};
const warn = (message) => {
	warnings.push(message);
	console.log(`WARN  ${message}`);
};

const state = readState();
if (!state) {
	fail(`no ${paths.state}; run node harness/launch.mjs first`);
} else {
	pass(`state file ${paths.state}`);
	state.pid && pidAlive(state.pid)
		? pass(`pid ${state.pid} alive`)
		: fail(`pid ${state.pid} is not running`);
	state.vault && existsSync(state.vault)
		? pass(`scratch vault ${state.vault}`)
		: fail(`scratch vault missing at ${state.vault}`);
}

const version = await cdpVersion();
if (!version) {
	fail(`no CDP endpoint on 127.0.0.1:${config.port}`);
} else {
	pass(`CDP ${version.Browser} on port ${config.port}`);

	let browser;
	try {
		browser = await connect();
		const page = await mainWindow(browser, 15000);
		try {
			await assertScratchVault(page);
			pass(`window vault is the scratch vault`);
		} catch (error) {
			fail(String(error.message));
		}
		console.log(`INFO  ${await page.title()}`);
		const dom = await page.evaluate(() => ({
			ribbon: document.querySelectorAll(".side-dock-ribbon-action svg.lucide-calendar-clock")
				.length,
			view: document.querySelectorAll(".countdown-day-view").length,
			locale: window.moment?.locale?.() ?? "unknown",
		}));
		dom.ribbon > 0
			? pass("countdown-day ribbon icon present (plugin loaded)")
			: warn("plugin not enabled yet; a flow enables it via Settings on first run");
		console.log(`INFO  countdown view open: ${dom.view > 0}`);
		dom.locale.startsWith("zh")
			? pass(`Obsidian locale ${dom.locale} (zh copy assertions apply)`)
			: warn(`Obsidian locale is ${dom.locale}; zh copy assertions will fail`);
	} finally {
		await browser?.close().catch(() => {});
	}
}

const manifestPath = path.join(REPO_ROOT, "manifest.json");
const builtPath = path.join(REPO_ROOT, "main.js");
if (!existsSync(builtPath) || !existsSync(manifestPath)) {
	fail("repo build artifacts missing; run npm run build");
} else {
	const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
	const installed = path.join(paths.plugin, "main.js");
	if (!existsSync(installed)) {
		fail(`plugin not installed into the scratch vault at ${paths.plugin}`);
	} else if (sha256(installed) !== sha256(builtPath)) {
		fail("scratch vault holds a different main.js than the repo build; relaunch");
	} else {
		pass(`scratch vault plugin is the repo build (v${manifest.version})`);
	}
	const newestSource = newestMtime(path.join(REPO_ROOT, "src"));
	if (statSync(builtPath).mtimeMs < newestSource) {
		warn("main.js is older than src/; the proof would describe a stale build");
	}
}

if (existsSync(EVIDENCE_ROOT)) {
	pass(`evidence dir ${EVIDENCE_ROOT}`);
} else {
	warn(`evidence dir missing (flows create it): ${EVIDENCE_ROOT}`);
}

console.log(
	`\ndoctor: ${failures.length} failure(s), ${warnings.length} warning(s)${
		failures.length ? "" : "; instance is drivable"
	}`,
);
process.exit(failures.length ? 1 : 0);

function newestMtime(dir) {
	let newest = 0;
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name);
		newest = Math.max(newest, entry.isDirectory() ? newestMtime(full) : statSync(full).mtimeMs);
	}
	return newest;
}