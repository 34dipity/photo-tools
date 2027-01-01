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

function* splits(ratios: number[]): Generator<number[][]> {
	if (!ratios.length) {
		yield [];
		return;
	}
	for (let count = 1; count <= ratios.length; count++) {
		for (const rest of splits(ratios.slice(count)))
			yield [ratios.slice(0, count), ...rest];
	}
}

function* candidates(values: number[]) {
	if (values.length <= 9) {
		yield* splits(values);
		return;
	}
	for (let n = 1; n <= values.length; n++) {
		const groups: number[][] = [];
		let line: number[] = [];
		let total = 0;
		const target = sum(values) / n;
		for (const value of values) {
			if (line.length && total + value / 2 > target) {
				groups.push(line);
				line = [];
				total = 0;
			}
			line.push(value);
			total += value;
		}
		yield [...groups, line];
	}
}

function transpose(plan: Plan): Plan {
	return {
		width: plan.height,
		height: plan.width,
		tiles: plan.tiles.map(({ x, y, width, height }) => ({
			x: y,
			y: x,
			width: height,
			height: width,
		})),
	};
}

export function arrange(ratios: number[], settings: Settings) {
	if (settings.layout === "row") return rows([ratios], settings);
	if (settings.layout === "column")
		return rows(
			ratios.map((r) => [r]),
			settings,
		);
	let best: Plan | undefined;
	let score = 0;
	for (const flip of [false, true]) {
		const limits = flip
			? { ...settings, width: settings.height, height: settings.width }
			: settings;
		const values = flip ? ratios.map((r) => 1 / r) : ratios;
		for (const groups of candidates(values)) {
			try {
				const plan = rows(groups, limits);
				const value = sum(plan.tiles.map((t) => Math.sqrt(t.width * t.height)));
				if (value > score) {
					score = value;
					best = flip ? transpose(plan) : plan;
				}
			} catch (error) {
				if (!(error instanceof RangeError)) throw error;
			}
		}
	}
	if (!best) throw new RangeError("Reduce spacing or increase the dimensions.");
	return best;
}
