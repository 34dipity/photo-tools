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

test("balancedPortrait", async () => {
	const { arrange } = await import("../src/layout.ts");
	const plan = arrange([0.5, 1.5, 1.5], {
		layout: "auto",
		width: 1250,
		height: 1000,
		border: 0,
		gap: 0,
	});
	assert.deepEqual(plan.tiles, [
		{ x: 0, y: 0, width: 500, height: 1000 },
		{ x: 500, y: 0, width: 750, height: 500 },
		{ x: 500, y: 500, width: 750, height: 500 },
	]);
});

test("gridAndFeature", async () => {
	const { arrange } = await import("../src/layout.ts");
	const settings = {
		layout: "grid",
		columns: 2,
		width: 101,
		height: 101,
		border: 2,
		gap: 3,
	};
	const plan = arrange([1, 2, 2], settings);
	assert.deepEqual(plan.tiles, [
		{ x: 2, y: 2, width: 47, height: 47 },
		{ x: 52, y: 2, width: 47, height: 47 },
		{ x: 27, y: 52, width: 47, height: 47 },
	]);
	for (const layout of ["left", "top"]) {
		const { tiles } = arrange([1, 1, 1], { ...settings, layout });
		assert.ok(
			tiles[0].width * tiles[0].height > tiles[1].width * tiles[1].height,
		);
		assert.equal(
			tiles[1][layout === "left" ? "x" : "y"],
			tiles[2][layout === "left" ? "x" : "y"],
		);
	}
	assert.throws(() => arrange([1, 1], { ...settings, gap: 140 }), RangeError);
});

test("fixedAspect", async () => {
	const { arrange } = await import("../src/layout.ts");
	const s = {
		layout: "auto",
		width: 1600,
		height: 1600,
		border: 10,
		gap: 15,
		aspect: 16 / 9,
	};
	const plan = arrange([1, 0.5, 2], s);
	assert.equal(plan.width, 1600);
	assert.equal(plan.height, 900);
	for (const tile of plan.tiles) {
		assert.ok(tile.x >= 10 && tile.x + tile.width <= 1590);
		assert.ok(tile.y >= 10 && tile.y + tile.height <= 890);
	}
	assert.throws(() => arrange([1], { ...s, columns: 0 }), RangeError);
	assert.throws(() => arrange([1], { ...s, gap: -1 }), RangeError);
});
