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
