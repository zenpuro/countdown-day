// Tear down the instance this harness started. Removes only the scratch vault
// and profile recorded in state.json; never touches the user's vaults, and
// never removes evidence (that lives under the skill dir).
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import {
	EVIDENCE_ROOT,
	config,
	killTree,
	paths,
	pidAlive,
	readState,
	removeScratch,
	sleep,
	withTimeout,
	focusScratchWindow as _unused,
} from "./obs.mjs";

const state = readState();
if (state?.pid && pidAlive(state.pid)) {
	console.log(`stop: killing harness pid ${state.pid}`);
	killTree(state.pid);
	for (let i = 0; i < 20 && pidAlive(state.pid); i++) await sleep(250);
	if (pidAlive(state.pid)) {
		console.error(`stop: pid ${state.pid} survived taskkill; clean up by hand`);
		process.exit(1);
	}
	console.log("stop: process tree gone");
} else {
	console.log("stop: no live harness pid recorded");
}

removeScratch();
for (const dir of [paths.vault, paths.userdata, paths.state]) {
	if (existsSync(dir)) {
		console.error(`stop: scratch path still present: ${dir}`);
		process.exit(1);
	}
}
console.log(`stop: scratch dirs removed (${config.tempRoot})`);

if (!existsSync(EVIDENCE_ROOT)) {
	console.log("stop: no evidence dir yet");
} else {
	const runs = readdirSync(EVIDENCE_ROOT, { withFileTypes: true }).filter((e) => e.isDirectory());
	console.log(
		`stop: evidence kept at ${EVIDENCE_ROOT} (${runs.length} run dir(s), ${runs
			.map((r) => r.name)
			.slice(-3)
			.join(", ")})`,
	);
}
