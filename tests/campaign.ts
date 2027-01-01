import { execFileSync, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { faults } from "./faults.ts";
import { mutate, verdict } from "./mutations.ts";

function run(cwd: string) {
	for (const input of [
		"src",
		"tests",
		"index.html",
		"styles.css",
		"photo-tools",
		"package.json",
		"tsconfig.json",
	])
		fs.cpSync(input, join(cwd, input), { recursive: true });
	fs.symlinkSync(resolve("node_modules"), join(cwd, "node_modules"), "dir");
	const build = () =>
		execFileSync(
			"bun",
			["build", "src/main.ts", "--format=iife", "--outfile=app.js"],
			{ cwd, timeout: 15000 },
		);
	const check = () =>
		execFileSync(
			process.execPath,
			["node_modules/typescript/bin/tsc", "--incremental"],
			{ cwd, timeout: 30000 },
		);
	const tests = fs.readdirSync(join(cwd, "tests"));
	function probe(selection: string) {
		const [suite, name] = selection.split("/");
		const file = tests.find((f) => f.startsWith(`${suite}.test.`));
		if (!file) throw Error(selection);
		const result = spawnSync(
			process.execPath,
			[
				"--test",
				"--test-reporter=tap",
				`--test-name-pattern=^${name}$`,
				`tests/${file}`,
			],
			{ cwd, encoding: "utf8", timeout: 15000 },
		);
		const outcome = verdict(
			name,
			result.error ? null : result.status,
			result.stdout ?? "",
		);
		if (outcome === "inconclusive")
			console.error(result.error ?? result.stderr, result.stdout);
		return outcome;
	}
	check();
	build();
	for (const selection of new Set(faults.map((f) => f[1]))) {
		if (probe(selection) !== "survived")
			throw Error(`Baseline failed for ${selection}`);
	}
	let detected = 0;
	for (const [module, selection, before, after] of faults) {
		const path = join(cwd, "src", `${module}.ts`);
		const original = fs.readFileSync(path, "utf8");
		fs.writeFileSync(path, mutate(original, before, after));
		let outcome = "inconclusive";
		try {
			check();
			if (selection.startsWith("browser/")) build();
			outcome = probe(selection);
		} catch (error) {
			console.error(error);
		} finally {
			fs.writeFileSync(path, original);
		}
		console.log(outcome, module, selection, JSON.stringify([before, after]));
		if (outcome === "detected") detected++;
	}
	console.log(`Detected ${detected} of ${faults.length} mutations.`);
	if (detected !== faults.length) process.exitCode = 1;
}

if (process.argv.includes("--list")) {
	for (const fault of faults) console.log(JSON.stringify(fault));
} else {
	const scratch = fs.mkdtempDisposableSync(join(tmpdir(), "photo-mutants-"));
	try {
		run(scratch.path);
	} finally {
		scratch.remove();
	}
}
