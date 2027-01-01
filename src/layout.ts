export type Size = { width: number; height: number };
export type Tile = Size & { x: number; y: number };
export type Plan = Size & { tiles: Tile[] };
export type Settings = Size & {
	layout: string;
	gap: number;
	border: number;
};

function sum(numbers: number[]) {
	return numbers.reduce((total, n) => total + n, 0);
}

function rows(groups: number[][], settings: Settings): Plan {
	const { border, gap, width, height } = settings;
	const totals = groups.map(sum);
	const spaces = groups.map((group) => (group.length - 1) * gap);
	const available = height - 2 * border - gap * (groups.length - 1);
	const offset = sum(spaces.map((space, i) => space / totals[i]));
	const inner = Math.min(
		width - 2 * border,
		Math.floor(
			(available + offset) / sum(totals.map((total) => 1 / total)) + 1e-8,
		),
	);
	const tiles: Tile[] = [];
	let top = border;
	for (const [i, group] of groups.entries()) {
		const scale = (inner - spaces[i]) / totals[i];
		const y = Math.round(top);
		let left = border;
		for (const ratio of group) {
			const x = Math.round(left);
			left += ratio * scale;
			const tile = {
				x,
				y,
				width: Math.round(left) - x,
				height: Math.round(top + scale) - y,
			};
			if (tile.width < 1 || tile.height < 1)
				throw new RangeError("Reduce spacing or increase the dimensions.");
			tiles.push(tile);
			left += gap;
		}
		top += scale + gap;
	}
	return {
		width: inner + 2 * border,
		height: Math.round(top) - gap + border,
		tiles,
	};
}

export function arrange(ratios: number[], settings: Settings) {
	return rows([ratios], settings);
}
