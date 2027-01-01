import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";

test("horizontalStrip", async () => {
	const source = new URL("../src/layout.ts", import.meta.url);
	assert.ok(existsSync(source), "Provide the photo layout module");
	const { arrange } = await import("../src/layout.ts");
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

test("pixelBounds", async () => {
	const { arrange } = await import("../src/layout.ts");
	for (const n of [1, 2, 3, 5, 8, 10, 17]) {
		for (const layout of [
			"row",
			"column",
			"rows",
			"auto",
			"grid",
			"top",
			"left",
		]) {
			const ratios = Array.from(
				{ length: n },
				(_, i) => [0.5, 1.25, 2, 0.75][i % 4],
			);
			const plan = arrange(ratios, {
				layout,
				width: 997,
				height: 803,
				gap: 7,
				border: 13,
				columns: 3,
			});
			assert.ok(plan.width <= 997 && plan.height <= 803);
			assert.equal(plan.tiles.length, n);
			for (const [i, t] of plan.tiles.entries()) {
				assert.ok(t.x >= 13 && t.y >= 13 && t.width > 0 && t.height > 0);
				assert.ok(
					t.x + t.width <= plan.width - 13 &&
						t.y + t.height <= plan.height - 13,
				);
				for (const u of plan.tiles.slice(i + 1)) {
					assert.ok(
						t.x + t.width + 7 <= u.x ||
							t.y + t.height + 7 <= u.y ||
							u.x + u.width + 7 <= t.x ||
							u.y + u.height + 7 <= t.y,
					);
				}
			}
		}
	}
});

test("balanceWideCover", async () => {
	const { arrange } = await import("../src/layout.ts");
	const plan = arrange([0.5, 1.5, 1.5], {
		layout: "auto",
		width: 1600,
		height: 1600,
		aspect: 16 / 9,
		gap: 12,
		border: 0,
	});
	const areas = plan.tiles.map((tile) => tile.width * tile.height);
	assert.ok(
		Math.max(...areas) <= 2 * Math.min(...areas),
		`Cover tile areas: ${areas}`,
	);
	assert.equal(
		arrange([1], { layout: "auto", width: 1, height: 1, gap: 0, border: 0 })
			.tiles.length,
		1,
	);
});

test("roundedEdges", async () => {
	const { arrange } = await import("../src/layout.ts");
	const limits = {
		layout: "column",
		width: 379,
		height: 1600,
		gap: 12,
		border: 0,
	};
	const plan = arrange([2, 1.5, 0.75], limits);
	for (const columns of [1, 2, 3, 4]) {
		for (const width of [379, 380, 381, 382]) {
			const packed = arrange([2, 1.5, 0.75, 2, 1, 1.5, 1, 2], {
				...limits,
				width,
				layout: "rows",
				columns,
			});
			let bottom = 0;
			for (let i = 0; i < packed.tiles.length; i += columns) {
				const line = packed.tiles.slice(i, i + columns);
				let right = 0;
				for (const t of line) {
					assert.equal(t.x, right);
					assert.equal(t.y, bottom);
					assert.equal(t.height, line[0].height);
					right += t.width + limits.gap;
				}
				assert.equal(right - limits.gap, packed.width);
				bottom += line[0].height + limits.gap;
			}
			assert.equal(bottom - limits.gap, packed.height);
		}
	}
	const last = plan.tiles[2];
	assert.equal(last.y + last.height, plan.height);
	for (const width of [379, 387, 391, 405]) {
		for (const border of [0, 1, 3]) {
			const p = arrange([2, 1.5, 0.75, 2], { ...limits, width, border });
			let bottom = border;
			for (const tile of p.tiles) {
				assert.equal(tile.y, bottom);
				bottom = tile.y + tile.height + limits.gap;
			}
			assert.equal(bottom - limits.gap + border, p.height);
		}
	}
});

test("largeSets", async () => {
	const { arrange } = await import("../src/layout.ts");
	const s = {
		layout: "auto",
		width: 1600,
		height: 1600,
		border: 0,
		gap: 12,
		aspect: 1,
	};
	const photos = Array(10).fill(1);
	const p = arrange(photos, s);
	const covered = p.tiles.reduce((a, t) => a + t.width * t.height, 0);
	assert.ok(
		covered / (p.width * p.height) > 0.85,
		`Covered ${covered} of ${p.width * p.height} pixels`,
	);
	const tight = arrange(photos, { ...s, width: 360, height: 360, gap: 100 });
	assert.equal(tight.tiles.length, 10);
	assert.ok(tight.tiles.every((t) => t.width > 0 && t.height > 0));
});

test("transposedStrips", async () => {
	const { arrange } = await import("../src/layout.ts");
	for (const [width, height, count] of [
		[1600, 1600, 124],
		[211, 407, 5],
		[379, 1600, 3],
		[128, 128, 6],
	]) {
		const ratios = Array.from({ length: count }, (_, i) =>
			count === 124 ? 2 / 3 : [2, 1.5, 0.75][i % 3],
		);
		const gap = 12,
			border = 0;
		const row = arrange(
			ratios.map((r) => 1 / r),
			{ layout: "row", width: height, height: width, border, gap },
		);
		const column = () =>
			arrange(ratios, { layout: "column", width, height, border, gap });
		assert.doesNotThrow(column);
		assert.deepEqual(column(), {
			width: row.height,
			height: row.width,
			tiles: row.tiles.map((t) => ({
				x: t.y,
				y: t.x,
				width: t.height,
				height: t.width,
			})),
		});
	}
});

test("proportionalSpacing", async () => {
	const { arrangePhotos } = await import("../src/layout.ts");
	const photos = Array(4).fill({ width: 800, height: 800 });
	const settings = {
		layout: "grid",
		gap: 12,
		border: 0,
		width: 1600,
		height: 1600,
		columns: 2,
	};
	for (const [spacing, gap, border] of [
		["auto", 12, 16],
		["tight", 6, 8],
		["gallery", 24, 64],
		["flush", 0, 0],
	]) {
		const p = arrangePhotos(photos, { ...settings, spacing: String(spacing) });
		assert.equal(p.tiles[0].x, border);
		assert.equal(p.tiles[0].y, border);
		assert.equal(p.tiles[1].x - p.tiles[0].x - p.tiles[0].width, gap);
		assert.equal(p.width - p.tiles[1].x - p.tiles[1].width, border);
	}
	const small = arrangePhotos(photos, {
		...settings,
		spacing: "auto",
		width: 800,
		height: 800,
	});
	assert.equal(small.tiles[0].x, 8);
	for (const layout of ["auto", "top", "left", "row", "column", "rows"]) {
		const p = arrangePhotos(photos, { ...settings, layout, spacing: "auto" });
		assert.ok(p.tiles[0].x > 0 && p.tiles[0].x === p.tiles[0].y);
		assert.ok(p.width <= 1600 && p.height <= 1600);
	}
	const single = { ...settings, layout: "auto", spacing: "auto" };
	assert.equal(arrangePhotos(photos.slice(0, 1), single).width, 800);
	const framed = arrangePhotos(photos.slice(0, 1), {
		...single,
		spacing: "gallery",
	});
	assert.equal(framed.tiles[0].width, 800);
	assert.ok(framed.tiles[0].x >= 32);
});

test("automaticGrid", async () => {
	const { arrangePhotos } = await import("../src/layout.ts");
	const grid = { layout: "grid", gap: 12, border: 0, width: 1600, height: 900 };
	const photos = Array(6).fill({ width: 400, height: 400 });
	const wide = arrangePhotos(photos, grid);
	assert.equal(wide.tiles.filter((t) => t.y === 0).length, 3);
	assert.equal(wide.tiles[0].width, 444);
	assert.equal(wide.columns, 3);
	const tall = arrangePhotos(photos, { ...grid, width: 900, height: 1600 });
	assert.equal(tall.columns, 2);
	const pair = Array(2).fill({ width: 200, height: 300 });
	const portraits = arrangePhotos(pair, grid);
	assert.deepEqual(
		photos.map((_, i) => wide.tiles[i].height),
		Array(6).fill(444),
	);
	assert.equal(portraits.tiles[0].width, 600);
	assert.equal(portraits.tiles[0].height, 900);
	const fixed = arrangePhotos(pair, { ...grid, columns: 1, cellRatio: 1 });
	assert.equal(fixed.tiles[0].width, 444);
	assert.equal(fixed.tiles[1].x, 0);
	assert.equal(fixed.columns, 1);
});

test("balancedLead", async () => {
	const { arrange } = await import("../src/layout.ts");
	for (const layout of ["left", "top"]) {
		for (const count of [5, 7, 10, 17]) {
			const plan = arrange(Array(count).fill(1), {
				width: 1600,
				height: 1600,
				gap: 12,
				border: 16,
				layout,
			});
			const [hero, ...others] = plan.tiles;
			const sizes = others.map((t) => t.width * t.height);
			assert.ok(
				(hero.width * hero.height) / Math.min(...sizes) <= Math.max(10, count),
				String(count),
			);
			assert.ok(hero.width * hero.height > Math.max(...sizes));
			assert.ok(
				others.every((t) =>
					layout === "left"
						? t.x >= hero.x + hero.width + 12
						: t.y >= hero.y + hero.height + 12,
				),
			);
			assert.ok(
				others.every(
					(t) =>
						t.x + t.width <= plan.width - 16 &&
						t.y + t.height <= plan.height - 16,
				),
			);
		}
	}
});

test("evenGutters", async () => {
	const { arrangePhotos } = await import("../src/layout.ts");
	const photos = Array(4).fill({ width: 600, height: 600 });
	for (const side of [800, 960, 1080, 1200, 1280, 1600, 2048]) {
		const p = arrangePhotos(photos, {
			layout: "grid",
			spacing: "auto",
			width: side,
			height: side,
			border: 0,
			gap: 12,
		});
		assert.equal(p.width, side);
		assert.equal(p.height, side);
		assert.equal(p.border % 2, 0);
		assert.equal(p.gap % 2, 0);
		assert.ok(p.gap < p.border && p.gap > 0);
		assert.ok(Math.abs(p.border - side * 0.01) < 2);
	}
});

test("portraitTriptych", async () => {
	const { arrangePhotos } = await import("../src/layout.ts");
	for (const edge of [640, 960, 1600, 2048]) {
		for (const tall of [true, false]) {
			const photos = [
				[2, 3],
				[3, 2],
				[3, 2],
			].map(([w, h]) => ({ width: tall ? w : h, height: tall ? h : w }));
			const p = arrangePhotos(photos, {
				width: edge,
				height: edge,
				gap: 12,
				border: 0,
				layout: "auto",
				spacing: "auto",
			});
			const [first, ...rest] = p.tiles;
			const areas = p.tiles.map((t) => t.width * t.height);
			assert.ok(
				Math.max(...areas) / Math.min(...areas) < 2,
				`Tile areas ${areas}`,
			);
			assert.ok(
				rest.every((t) =>
					tall
						? t.x >= first.x + first.width + p.gap
						: t.y >= first.y + first.height + p.gap,
				),
			);
			assert.ok(p.width * p.height > edge * edge * 0.64);
		}
	}
});
