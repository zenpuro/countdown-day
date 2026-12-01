// Start an isolated Obsidian instance that has the built plugin installed in
// a scratch vault. Wipes and re-creates the scratch dirs, so every run starts
// from an empty vault and any earlier run of this harness is stopped first.
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
	assertScratchVault,
	cdpVersion,
	config,
	connect,
	killTree,
	mainWindow,
	paths,
	pidAlive,
	readState,
	removeScratch,
	sleep,
	writeState,
	REPO_ROOT,
} from "./obs.mjs";

const PLUGIN_FILES = ["main.js", "manifest.json", "styles.css"];

function fail(message) {
	console.error(`launch: ${message}`);
	process.exit(1);
}

async function stopRecordedInstance() {
	const state = readState();
	if (!state) return false;
	if (state.pid && pidAlive(state.pid)) {
		console.log(`launch: stopping previous harness instance pid ${state.pid}`);
		killTree(state.pid);
		await sleep(1500);
	}
	return true;
}

const already = await cdpVersion();
const recorded = readState();
if (already && !(recorded?.pid && pidAlive(recorded.pid))) {
	fail(
		`port ${config.port} is already serving CDP and no harness pid owns it; refusing to attach`,
	);
}
if (recorded) {
	await stopRecordedInstance();
	removeScratch();
}

for (const file of PLUGIN_FILES) {
	const source = path.join(REPO_ROOT, file);
	if (!existsSync(source)) fail(`missing ${source}; run "npm run build" first`);
}

mkdirSync(paths.plugin, { recursive: true });
for (const file of PLUGIN_FILES) {
	copyFileSync(path.join(REPO_ROOT, file), path.join(paths.plugin, file));
}

// The isolation hinge: --user-data-dir relocates Obsidian's userData, so the
// vault registry, localStorage and single-instance lock are all scratch-local.
mkdirSync(paths.userdata, { recursive: true });
const registry = {
	vaults: {
		"6f1c2a9b4d3e5a70": {
			path: paths.vault.replace(/\//g, "\\"),
			ts: Date.now(),
			open: true,
		},
	},
};
writeFileSync(path.join(paths.userdata, "obsidian.json"), JSON.stringify(registry));

const args = [
	`--remote-debugging-port=${config.port}`,
	`--user-data-dir=${paths.userdata}`,
	"--no-sandbox",
	"--disable-background-timer-throttling",
];
const child = spawn(config.obsidianExe, args, { detached: true, stdio: "ignore" });
child.unref();
const pid = child.pid;
console.log(`launch: spawned pid ${pid}, cdp port ${config.port}`);

async function abort(message) {
	killTree(pid);
	removeScratch();
	console.error(`launch: ${message}`);
	process.exit(1);
}

const deadline = Date.now() + 90000;
let version = await cdpVersion();
while (!version && Date.now() < deadline) {
	await sleep(1000);
	version = await cdpVersion();
}
if (!version) await abort("CDP never came up; the app may have refused a second instance");

let browser;
try {
	browser = await connect();
	const page = await mainWindow(browser);
	await assertScratchVault(page);
	const vault = await page.evaluate(() => window.app.vault.adapter.getBasePath());
	const appVersion = (await page.title()).split(" ").pop();
	writeState({
		pid,
		port: config.port,
		vault,
		userdata: paths.userdata,
		obsidianExe: config.obsidianExe,
		appVersion,
		startedAt: new Date().toISOString(),
	});
	console.log(
		JSON.stringify(
			{ pid, port: config.port, vault, appVersion, userdata: paths.userdata },
			null,
			2,
		),
	);
} catch (error) {
	await browser?.close().catch(() => {});
	await abort(String(error?.message ?? error));
} finally {
	await browser?.close().catch(() => {});
}