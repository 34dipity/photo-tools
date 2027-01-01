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
