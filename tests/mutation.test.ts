import assert from "node:assert/strict";
import test from "node:test";

test("mutationVerdicts", async () => {
	const tools = await import("./mutations.ts").catch(() => null);
	assert.ok(
		tools,
		"Check one isolated source replacement and distinguish test outcomes",
	);
	const { mutate, verdict } = tools;
	assert.equal(mutate("x > 0", ">", ">="), "x >= 0");
	for (const src of ["x", "x > 0 && y > 0"])
		assert.throws(() => mutate(src, ">", ">="));
	assert.throws(() => mutate("x", "x", "x"));
	const ok = "ok 1 - size\n# tests 1\n# pass 1\n# fail 0\n";
	const failure =
		"not ok 1 - size\n  code: 'ERR_ASSERTION'\n# tests 1\n# pass 0\n# fail 1\n";
	assert.equal(verdict("size", 0, ok), "survived");
	assert.equal(verdict("size", 1, failure), "detected");
	assert.equal(verdict("size", null, failure), "inconclusive");
	assert.equal(verdict("size", 0, "# tests 0\n"), "inconclusive");
	assert.equal(
		verdict("size", 0, ok.replace("pass 1", "pass 0")),
		"inconclusive",
	);
	assert.equal(
		verdict("size", 1, failure.replace("ASSERTION", "MODULE_NOT_FOUND")),
		"inconclusive",
	);
	assert.equal(verdict("other", 1, failure), "inconclusive");
});

test("mutationInventory", async () => {
	const { readdirSync, readFileSync } = await import("node:fs");
	const { mutate } = await import("./mutations.ts");
	const catalog = await import("./faults.ts").catch(() => null);
	assert.ok(catalog, "Select faults for all production modules");
	const covered = new Set<string>();
	const faults = new Set<string>();
	for (const [module, selection, before, after] of catalog.faults) {
		const source = `${module}.ts`;
		covered.add(source);
		const changed = mutate(
			readFileSync(`src/${source}`, "utf8"),
			before,
			after,
		);
		assert.ok(!faults.has(changed));
		faults.add(changed);
		assert.match(selection, /^[a-z]+\/[a-zA-Z]+$/);
		const [suite, name] = selection.split("/");

		const file = readdirSync("tests").find((f) =>
			f.startsWith(`${suite}.test.`),
		);
		assert.ok(file, selection);
		assert.ok(
			readFileSync(`tests/${file}`, "utf8").includes(`test("${name}",`),
			selection,
		);
	}
	assert.deepEqual(
		[...covered].sort(),
		readdirSync("src", { recursive: true, encoding: "utf8" })
			.filter((f) => f.endsWith(".ts"))
			.sort(),
	);
});

test("mutationCoverage", async () => {
	const { faults } = await import("./faults.ts");
	for (const module of [
		"layout",
		"encoding",
		"cli",
		"terminal",
		"magick",
		"main",
	]) {
		const targets = faults.filter((f) => f[0] === module);
		assert.ok(targets.length >= 3, module);
	}
	const families = new Set(faults.map((f) => f[1].split("/")[0]));
	assert.deepEqual([...families].sort(), [
		"browser",
		"cli",
		"contracts",
		"encoding",
		"layout",
	]);
});

test("listMutations", async () => {
	const { spawnSync } = await import("node:child_process");
	const { faults } = await import("./faults.ts");
	const list = spawnSync(process.execPath, ["tests/campaign.ts", "--list"], {
		encoding: "utf8",
		timeout: 5000,
	});
	assert.equal(list.status, 0, list.stderr);
	assert.deepEqual(
		list.stdout
			.trim()
			.split("\n")
			.map((line) => JSON.parse(line)),
		faults,
	);
});

test("presentationCoverage", async () => {
	const { faults } = await import("./faults.ts");
	for (const testName of [
		"proportionalSpacing",
		"automaticGrid",
		"balancedLead",
		"portraitTriptych",
		"photoEdges",
		"frameControls",
		"editorColumns",
		"previewEdges",
		"stylePreview",
		"edgeExport",
		"framedSketch",
	]) {
		assert.ok(
			faults.some(([, selection]) => selection.endsWith(`/${testName}`)),
			testName,
		);
	}
});
