import assert from "node:assert/strict";
import test from "node:test";
import { arrange } from "../src/layout.ts";

function* grids() {
	for (let width = 3; width <= 12; width++)
		for (let height = 3; height <= 12; height++)
			for (const border of [0, 1])
				for (const gap of [0, 1, 2])
					for (let count = 1; count <= 5; count++)
						for (let columns = 1; columns <= count; columns++)
							yield { width, height, border, gap, count, columns };
}

test("finiteGrid", () => {
	let checked = 0;
	for (const { width, height, border, gap, count, columns } of grids()) {
		const rows = Math.ceil(count / columns);
		const pack = () =>
			arrange(Array(count).fill(1), {
				layout: "grid",
				width,
				height,
				border,
				gap,
				columns,
			});
		const span = (side: number, n: number) =>
			side * n + (n - 1) * gap + 2 * border;
		let side = 0;
		for (let trial = 1; trial <= 12; trial++) {
			if (span(trial, columns) <= width && span(trial, rows) <= height)
				side = trial;
		}
		checked++;
		if (!side) {
			assert.throws(pack, RangeError);
			continue;
		}
		const p = pack();
		assert.deepEqual(
			[p.width, p.height, p.tiles.length],
			[span(side, columns), span(side, rows), count],
		);
		for (let row = 0; row < rows; row++) {
			const tiles = p.tiles.slice(row * columns, (row + 1) * columns);
			const left = tiles[0].x;
			const right = p.width - tiles[tiles.length - 1].x - side;
			assert.ok(
				left >= border && right >= border && Math.abs(left - right) <= 1,
			);
			for (const [i, tile] of tiles.entries())
				assert.deepEqual(tile, {
					width: side,
					height: side,
					x: left + i * (side + gap),
					y: border + row * (side + gap),
				});
		}
	}
	assert.equal(checked, 9000);
});

test("allQualityThresholds", async () => {
	const { fit } = await import("../src/encoding.ts");
	const images = Array.from(
		{ length: 101 },
		(_, size) => new Blob([new Uint8Array(size)]),
	);
	for (let quality = 1; quality <= 100; quality++) {
		for (let bytes = 1; bytes <= 100; bytes++) {
			const offered = new Set<number>();
			const result = await fit(
				{ width: 1, height: 1, bytes, quality },
				async (w, h, q) => {
					assert.equal(w * h, 1);
					assert.ok(
						q !== undefined && q >= Math.min(48, quality) && q <= quality,
					);
					assert.ok(!offered.has(q));
					offered.add(q);
					return images[q];
				},
			).catch((error) => {
				if (error instanceof RangeError) return null;
				throw error;
			});
			const expected = Math.min(quality, bytes);
			if (expected < Math.min(48, quality)) {
				assert.equal(result, null);
				assert.equal(offered.size, quality - Math.min(48, quality) + 1);
			} else {
				assert.equal(result?.quality, expected);
				assert.equal(result?.blob, images[expected]);
			}
		}
	}
});

test("shrinkProgress", async () => {
	const { fit } = await import("../src/encoding.ts");
	const tooBig = new Blob(["xx"]);
	const small = new Blob(["x"]);
	for (let length = 1; length <= 8192; length++) {
		for (const [width, height] of [
			[length, 1],
			[1, length],
		]) {
			let previous = length + 1;
			const result = await fit({ width, height, bytes: 1 }, async (w, h, q) => {
				assert.equal(q, undefined);
				assert.ok(Number.isInteger(w) && w > 0 && w <= width);
				assert.ok(Number.isInteger(h) && h > 0 && h <= height);
				const side = Math.max(w, h);
				assert.ok(side < previous);
				previous = side;
				return side === 1 ? small : tooBig;
			});
			assert.equal(result.blob, small);
			assert.deepEqual([result.width, result.height], [1, 1]);
		}
	}
});

test("photoEdges", async () => {
	const module = await import("../src/layout.ts");
	assert.equal(typeof module.finishPhotos, "function");
	const data = new Uint8Array(60 * 40 * 3).fill(100);
	const plan = {
		width: 60,
		height: 40,
		tiles: [{ x: 10, y: 0, width: 40, height: 40 }],
	};
	const sizes = [{ width: 2, height: 1 }];
	const style = {
		paper: "white",
		radius: 8,
		keyline: 2,
		layout: "grid",
		crop: false,
	};
	const pixel = (x: number, y: number) => data[3 * (60 * y + x)];
	module.finishPhotos(data, plan, sizes, style);
	assert.equal(pixel(10, 10), 255);
	assert.equal(pixel(10, 9), 100);
	assert.equal(pixel(30, 10), 0);
	assert.equal(pixel(30, 11), 0);
	assert.equal(pixel(30, 12), 100);
	assert.equal(pixel(30, 20), 100);
	for (let y = 0; y < 40; y++)
		for (let x = 0; x < 60; x++) {
			assert.equal(pixel(x, y), pixel(59 - x, 39 - y));
		}
	data.fill(100);
	module.finishPhotos(data, plan, sizes, {
		...style,
		crop: true,
		paper: "black",
	});
	assert.equal(pixel(10, 0), 0);
	assert.equal(pixel(30, 0), 255);
	assert.equal(pixel(30, 3), 100);
	assert.ok(data.some((c) => c > 100 && c < 255));
});
