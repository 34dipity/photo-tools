export type Size = { width: number; height: number };
export type Tile = Size & { x: number; y: number };
export type Plan = Size & { tiles: Tile[] };
export type Settings = Size & {
	layout: string;
	spacing?: string;
	columns?: number;
	cellRatio?: number;
	aspect?: number;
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
	let y = border;
	for (const [i, group] of groups.entries()) {
		const scale = (inner - spaces[i]) / totals[i];
		top += scale;
		const bottom = Math.round(top);
		let x = border;
		let left = border;
		for (const ratio of group) {
			left += ratio * scale;
			const right = Math.round(left);
			const tile = {
				x,
				y,
				width: right - x,
				height: bottom - y,
			};
			if (tile.width < 1 || tile.height < 1)
				throw new RangeError("Reduce spacing or increase the dimensions.");
			tiles.push(tile);
			x = right + gap;
			left += gap;
		}
		y = bottom + gap;
		top += gap;
	}
	return {
		width: inner + 2 * border,
		height: y - gap + border,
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
	const totalRatio = sum(values);
	for (let n = 1; n <= values.length; n++) {
		const boundary = (i: number) => Math.round((i * values.length) / n);
		yield Array.from({ length: n }, (_, i) =>
			values.slice(boundary(i), boundary(i + 1)),
		);
		const groups: number[][] = [];
		let line: number[] = [];
		let total = 0;
		const target = totalRatio / n;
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

function grid(count: number, settings: Settings): Plan {
	const { width, height, border, gap, cellRatio = 1 } = settings;
	const room = (limit: number, n: number) =>
		(limit - 2 * border - gap * (n - 1)) / n;
	const capacity = (n: number) =>
		Math.min(room(height, Math.ceil(count / n)), room(width, n) / cellRatio);
	let across = Math.min(count, settings.columns ?? 1);
	if (settings.columns === undefined) {
		const slots = (n: number) => n * Math.ceil(count / n);
		for (let n = 2; n <= count; n++) {
			const candidate = capacity(n);
			const best = capacity(across);
			if (candidate > best || (candidate === best && slots(n) <= slots(across)))
				across = n;
		}
	}
	const down = Math.ceil(count / across);
	const h = capacity(across);
	const w = Math.floor(h * cellRatio);
	const side = Math.floor(h);
	if (w < 1 || side < 1)
		throw new RangeError("Use fewer columns or reduce spacing.");
	const span = (size: number, n: number) => (size + gap) * n - gap + 2 * border;
	return {
		width: span(w, across),
		height: span(side, down),
		tiles: Array.from({ length: count }, (_, i) => {
			const col = i % across;
			const empty = Math.max(0, across - (count - i + col));
			return {
				x: border + Math.round((col + empty / 2) * (w + gap)),
				y: border + Math.floor(i / across) * (side + gap),
				width: w,
				height: side,
			};
		}),
	};
}

export function arrange(ratios: number[], settings: Settings): Plan {
	const {
		width,
		height,
		border,
		gap,
		columns = 2,
		cellRatio = 1,
		aspect = 0,
	} = settings;
	if (
		![width, height, border, gap, columns].every(Number.isSafeInteger) ||
		gap < 0 ||
		border < 0 ||
		columns < 1 ||
		width <= 2 * border ||
		height <= 2 * border ||
		!Number.isFinite(cellRatio) ||
		cellRatio <= 0 ||
		!Number.isFinite(aspect) ||
		aspect < 0
	)
		throw new RangeError("Check the dimensions, spacing, and column count.");
	if (!aspect) return pack(ratios, settings);
	const w = Math.min(width, Math.round(height * aspect));
	const h = Math.min(height, Math.round(width / aspect));
	const content = pack(ratios, { ...settings, width: w, height: h });
	const dx = Math.floor((w - content.width) / 2);
	const dy = Math.floor((h - content.height) / 2);
	return {
		width: w,
		height: h,
		tiles: content.tiles.map((t) => ({ ...t, x: t.x + dx, y: t.y + dy })),
	};
}

function feature(ratios: number[], settings: Settings) {
	let best: Plan | undefined;
	let score = -Infinity;
	for (const rest of candidates(ratios.slice(1))) {
		try {
			const plan = rows([[ratios[0]], ...rest], settings);
			const [lead, ...areas] = plan.tiles.map((t) => t.width * t.height);
			const smallest = areas.reduce((a, b) => Math.min(a, b));
			const largest = areas.reduce((a, b) => Math.max(a, b));
			const imbalance = Math.max(
				0,
				Math.log(lead / smallest / 6),
				Math.log((2 * largest) / lead),
			);
			const merit =
				sum(areas.map((a) => Math.log(a))) / areas.length - imbalance;
			if (merit > score) {
				score = merit;
				best = plan;
			}
		} catch (error) {
			if (!(error instanceof RangeError)) throw error;
		}
	}
	if (!best) throw new RangeError("Reduce spacing or increase the dimensions.");
	return best;
}

function pack(ratios: number[], settings: Settings): Plan {
	const { layout } = settings;
	if (!ratios.length || ratios.some((r) => !(r > 0 && Number.isFinite(r))))
		throw new RangeError("Choose photos with valid dimensions.");
	if (layout === "grid") return grid(ratios.length, settings);
	if (ratios.length > 1 && layout === "top") return feature(ratios, settings);
	if ((ratios.length > 1 && layout === "left") || layout === "column") {
		const values = ratios.map((r) => 1 / r);
		const limits = {
			...settings,
			width: settings.height,
			height: settings.width,
		};
		return transpose(
			layout === "column" ? rows([values], limits) : feature(values, limits),
		);
	}
	if (layout === "rows") {
		const groups: number[][] = [];
		const n = settings.columns ?? 2;
		for (let i = 0; i < ratios.length; i += n)
			groups.push(ratios.slice(i, i + n));
		return rows(groups, settings);
	}
	if (settings.layout === "row") return rows([ratios], settings);
	let best: Plan | undefined;
	let score = -Infinity;
	for (const flip of [false, true]) {
		const limits = flip
			? { ...settings, width: settings.height, height: settings.width }
			: settings;
		const values = flip ? ratios.map((r) => 1 / r) : ratios;
		for (const groups of candidates(values)) {
			try {
				const plan = rows(groups, limits);
				const value =
					plan.tiles.length /
					sum(plan.tiles.map((t) => 1 / (t.width * t.height)));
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

export function checkCanvas({ width, height }: Size) {
	if (![width, height].every((n) => Number.isInteger(n) && n > 0 && n <= 8192))
		throw new RangeError("Choose dimensions from 1 to 8192 pixels.");
	if (width * height > 32000000)
		throw new RangeError("Reduce the output to 32 megapixels or less.");
}

function composePlan(sizes: Size[], settings: Settings) {
	const box = { ...settings };
	if (sizes.length === 1 && box.layout !== "grid") {
		const w = sizes[0].width + 2 * box.border;
		const h = sizes[0].height + 2 * box.border;
		const aspect = box.aspect || w / h;
		box.width = Math.min(box.width, Math.round(Math.max(w, h * aspect)));
		box.height = Math.min(box.height, Math.round(Math.max(h, w / aspect)));
	}
	const ratios = sizes.map((s) => s.width / s.height);
	if (box.layout === "grid" && box.cellRatio === undefined) {
		const ordered = [...ratios].sort((a, b) => a - b);
		const middle = Math.floor(ordered.length / 2);
		box.cellRatio =
			ordered[0] < 1 && ordered[ordered.length - 1] > 1
				? 1
				: Math.sqrt(ordered[middle] * ordered[ordered.length - 1 - middle]);
	}
	const plan = arrange(ratios, box);
	const columns =
		box.layout === "grid"
			? plan.tiles.filter((t) => t.y === plan.tiles[0].y).length
			: box.columns;
	return {
		...plan,
		columns,
		gap: sizes.length < 2 ? 0 : box.gap,
		border: box.border,
	};
}

export const spacingModes = ["auto", "tight", "gallery", "flush", "custom"];

export function arrangePhotos(sizes: Size[], settings: Settings) {
	const mode = settings.spacing ?? "custom";
	if (!spacingModes.includes(mode))
		throw new RangeError("Choose a spacing option.");
	const plan =
		mode === "custom"
			? composePlan(sizes, settings)
			: spacePhotos(sizes, settings, mode);
	checkCanvas(plan);
	return plan;
}

function spacePhotos(sizes: Size[], settings: Settings, mode: string) {
	const plain = composePlan(sizes, { ...settings, border: 0, gap: 0 });
	if (mode === "flush" || (mode === "auto" && sizes.length < 2)) return plain;
	const shortest = plain.tiles.reduce(
		(n, t) => Math.min(n, t.width, t.height),
		Infinity,
	);
	const scale =
		Math.min(Math.sqrt(plain.width * plain.height), 8 * shortest) / 1600;
	const gallery = mode === "gallery";
	const unit = scale * (mode === "tight" ? 0.5 : 1);
	const pixels = (base: number) =>
		unit >= 0.5 ? 2 * Math.floor((unit * base) / 2) : Math.round(unit * base);
	const gap = sizes.length < 2 ? 0 : pixels(gallery ? 24 : 12);
	const border = pixels(gallery ? 64 : 16);
	for (let divisor = 1; divisor <= Math.max(gap, border); divisor *= 2) {
		try {
			return composePlan(sizes, {
				...settings,
				gap: Math.floor(gap / divisor),
				border: Math.floor(border / divisor),
			});
		} catch (error) {
			if (!(error instanceof RangeError)) throw error;
		}
	}
	return plain;
}

export type Finish = {
	radius: number;
	keyline: number;
	paper: string;
	layout?: string;
	crop: boolean;
};

function photoBounds(tile: Tile, size: Size, style: Finish) {
	if (style.layout !== "grid" || style.crop) return tile;
	const k = Math.min(tile.width / size.width, tile.height / size.height);
	const width = Math.max(1, Math.round(size.width * k));
	const height = Math.max(1, Math.round(size.height * k));
	return {
		width,
		height,
		x: tile.x + Math.floor((tile.width - width) / 2),
		y: tile.y + Math.floor((tile.height - height) / 2),
	};
}

export function finishPhotos(
	pixels: Uint8Array | Uint8ClampedArray,
	plan: Plan,
	sizes: Size[],
	style: Finish,
) {
	if (!style.radius && !style.keyline) return;
	const paper = style.paper.toLowerCase() === "black" ? 0 : 255;
	const ink = 255 - paper;
	const channels = pixels.length / (plan.width * plan.height);
	const coverage = (d: number) => Math.min(1, Math.max(0, d + 0.5));
	for (const [i, tile] of plan.tiles.entries()) {
		const { width, height, x, y } = photoBounds(tile, sizes[i], style);
		const shortest = Math.min(width, height);
		const radius = Math.min(style.radius, shortest / 2);
		const stroke = Math.min(style.keyline, Math.floor(shortest / 4));
		const reach = Math.ceil(Math.max(radius, stroke));
		for (let row = 0; row < height; row++) {
			const dy = Math.min(row, height - row - 1) + 0.5;
			const count = dy >= reach ? Math.min(width, 2 * reach) : width;
			for (let j = 0; j < count; j++) {
				const col = j < reach ? j : j + width - count;
				const dx = Math.min(col, width - col - 1) + 0.5;
				const distance =
					dx < radius && dy < radius
						? radius - Math.hypot(radius - dx, radius - dy)
						: Math.min(dx, dy);
				const outer = coverage(distance);
				const inside = coverage(distance - stroke);
				const paint = paper * (1 - outer) + ink * (outer - inside);
				const start = ((y + row) * plan.width + x + col) * channels;
				for (let c = start; c < start + 3; c++)
					pixels[c] = Math.round(pixels[c] * inside + paint);
			}
		}
	}
}
