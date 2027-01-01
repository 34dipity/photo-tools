import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
	cpSync,
	mkdirSync,
	mkdtempDisposableSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("freshBundle", async () => {
	const checkout = mkdtempDisposableSync(join(tmpdir(), "photo tools #"));
	try {
		const cwd = checkout.path;
		cpSync("package.json", join(cwd, "package.json"));
		mkdirSync(join(cwd, "src"));
		mkdirSync(join(cwd, "tests"));
		writeFileSync(join(cwd, "src/main.ts"), 'console.log("current bundle");');
		writeFileSync(join(cwd, "app.js"), 'console.log("stale bundle");');
		writeFileSync(join(cwd, "tests/browser.test.mjs"), 'import "../app.js";');
		writeFileSync(join(cwd, "tests/cli.test.ts"), 'import "../app.js";');
		const env = { ...process.env };
		delete env.NODE_TEST_CONTEXT;
		const result = spawnSync("npm", ["test"], { cwd, env, encoding: "utf8" });
		assert.equal(result.status, 0, result.stderr || result.stdout);
		assert.match(result.stdout, /current bundle/);
		assert.doesNotMatch(result.stdout, /stale bundle/);
	} finally {
		checkout.remove();
	}
});

test("checkoutWithSpaces", async () => {
	const checkout = mkdtempDisposableSync(join(tmpdir(), "photo tools #"));
	try {
		const cwd = checkout.path;
		for (const path of [
			"src",
			"photo-tools",
			"package.json",
			"tests/cli.test.ts",
		])
			cpSync(path, join(cwd, path), { recursive: true });
		const env = { ...process.env };
		delete env.NODE_TEST_CONTEXT;
		const result = spawnSync(
			process.execPath,
			[
				"--test",
				"--test-name-pattern=showUsage|launchFromPhotoFolder",
				"tests/cli.test.ts",
			],
			{ cwd, env, encoding: "utf8" },
		);
		assert.equal(result.status, 0, result.stdout + result.stderr);
		assert.match(result.stdout, /launchFromPhotoFolder/);
		assert.match(result.stdout, /showUsage/);
	} finally {
		checkout.remove();
	}
});
