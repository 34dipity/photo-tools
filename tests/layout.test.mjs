import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";

test("horizontalStrip", async () => {
	const source = new URL("../src/layout.ts", import.meta.url);
	assert.ok(existsSync(source), "Provide the photo layout module");
	const { arrange } = await import(source);
	const plan = arrange([0.5, 1.5], {
		layout: "row",
		width: 1030,
		height: 800,
		gap: 10,
		border: 10,
	});
	assert.deepEqual(plan, {
		width: 1030,
		height: 520,
		tiles: [
			{ x: 10, y: 10, width: 250, height: 500 },
			{ x: 270, y: 10, width: 750, height: 500 },
		],
	});
});
