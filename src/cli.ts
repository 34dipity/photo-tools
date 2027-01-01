#!/usr/bin/env node
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { extname, join, parse } from "node:path";
import { parseArgs } from "node:util";
import { fit } from "./encoding.ts";
import { help } from "./help.ts";
import { arrange, type Settings } from "./layout.ts";
import { compose, geometry, inspect, magick, type Style } from "./magick.ts";
import { profiles } from "./profiles.ts";
import { choose, layouts } from "./terminal.ts";

type Options = Settings &
	Style & {
		bytes: number;
		quality: number;
		format: string;
		interactive?: boolean;
	};

async function save(files: string[], output: string, options: Options) {
	if (existsSync(output))
		throw Error(`${output} exists. Choose a different output path.`);
	const sizes = files.map((file) => {
		const size = inspect(file);
		return options.rotation % 180
			? { width: size.height, height: size.width }
			: size;
	});
	const preview = () => {
		const box = { ...options };
		if (files.length === 1 && box.layout !== "grid") {
			box.width = Math.min(box.width, sizes[0].width + 2 * box.border);
			box.height = Math.min(box.height, sizes[0].height + 2 * box.border);
		}
		return arrange(
			sizes.map((s) => s.width / s.height),
			box,
		);
	};
	if (
		options.interactive &&
		!(await choose(options, preview, files, sizes, limit))
	)
		return;
	const plan = preview();
	const rgb = compose(files, plan, options);
	const { format, quality, bytes } = options;
	const result = await fit(
		{ ...plan, bytes, quality: format === "png" ? undefined : quality },
		async (width, height, q) => {
			const args = ["-size", geometry(plan), "-depth", "8", "rgb:-"];
			if (width !== plan.width || height !== plan.height)
				args.push("-resize", `${width}x${height}!`);
			if (q !== undefined) args.push("-quality", String(q));
			const encoded = magick([...args, "-strip", `${format}:-`], rgb);
			return new Blob([new Uint8Array(encoded)]);
		},
	);
	writeFileSync(output, new Uint8Array(await result.blob.arrayBuffer()), {
		flag: "wx",
	});
	console.log(`${output}  ${geometry(result)} px  ${result.blob.size} bytes`);
}

function integer(
	input: string | undefined,
	fallback: number,
	max = 8192,
	min = 1,
) {
	if (input === undefined) return fallback;
	const n = Number(input);
	if (!Number.isInteger(n) || n < min || n > max)
		throw Error(`Expected an integer from ${min} to ${max}. Got "${input}".`);
	return n;
}

function limit(input: string) {
	const match = /^(\d+(?:\.\d+)?)\s*(b|kb|mb|kib|mib)?$/i.exec(input);
	const units: Record<string, number> = {
		b: 1,
		kb: 1000,
		mb: 1000000,
		kib: 1024,
		mib: 1048576,
	};
	if (match) {
		const n = Math.floor(
			Number(match[1]) * units[(match[2] ?? "b").toLowerCase()],
		);
		if (Number.isSafeInteger(n) && n > 0) return n;
	}
	throw Error("Use a positive byte limit such as 500KB or 2MiB.");
}

function ratio(input: string) {
	const match = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(input);
	const r = match ? Number(match[1]) / Number(match[2]) : 0;
	if (!(r >= 0.01 && r <= 100))
		throw Error("Choose an aspect ratio such as 16:9.");
	return r;
}

function choice(name: string, input: string | undefined, choices: string[]) {
	if (input === undefined) return choices[0];
	if (!choices.includes(input))
		throw Error(`Choose --${name} from ${choices.join(", ")}.`);
	return input;
}

const text = { type: "string" } as const;

try {
	const { values: v, positionals: files } = parseArgs({
		allowPositionals: true,
		options: {
			interactive: { type: "boolean", short: "i" },
			help: { type: "boolean", short: "h" },
			output: { ...text, short: "o" },
			"max-width": text,
			"max-height": text,
			"max-edge": text,
			"max-bytes": text,
			quality: text,
			batch: { type: "boolean", short: "b" },
			preset: text,
			format: text,
			layout: { ...text, short: "l" },
			gap: text,
			border: text,
			columns: text,
			background: text,
			aspect: text,
			tile: text,
			rotate: text,
			crop: { type: "boolean" },
		},
	});
	if (v.help || process.argv.length === 2) {
		console.log(help);
		process.exit(0);
	}
	const selected = profiles.get(v.preset ?? "blog");
	if (!selected)
		throw Error("Choose a preset: blog, compact, wide, or social.");
	const [side, kb, q] = selected;
	const output =
		v.output ?? (v.batch ? "exports" : `collage.${v.format ?? "jpg"}`);
	const ext = v.batch
		? (v.format ?? "jpg")
		: extname(output).toLowerCase().slice(1);
	const format = ext === "jpg" ? "jpeg" : ext;
	if (v.format && format !== (v.format === "jpg" ? "jpeg" : v.format))
		throw Error("Match the output extension to --format.");
	if (!["jpeg", "png", "webp"].includes(format))
		throw Error("Choose a .jpg, .png or .webp file.");
	const edge = integer(v["max-edge"], 8192);
	if (!files.length) throw Error("Usage: photo-tools PHOTO...");
	const layout = choice(
		"layout",
		v.layout ?? (v.crop || v.tile ? "grid" : undefined),
		layouts,
	);
	if (layout !== "grid" && (v.crop || v.tile))
		throw Error("Use --layout grid with --crop or --tile.");
	if (v.batch && v.interactive)
		throw Error("Use interactive mode for a single collage.");
	const options = {
		interactive: v.interactive,
		layout,
		columns: integer(v.columns, 2, 128),
		aspect: v.aspect ? ratio(v.aspect) : 0,
		cellRatio: ratio(v.tile ?? "1:1"),
		width: Math.min(edge, integer(v["max-width"], v["max-edge"] ? edge : side)),
		height: Math.min(
			edge,
			integer(v["max-height"], v["max-edge"] ? edge : side),
		),
		gap: integer(v.gap, 12, 512, 0),
		border: integer(v.border, 0, 512, 0),
		paper: choice("background", v.background, ["white", "black"]),
		rotation: Number(choice("rotate", v.rotate, ["0", "90", "180", "270"])),
		crop: !!v.crop,
		bytes: limit(v["max-bytes"] ?? `${kb}KB`),
		quality: integer(v.quality, q, 100),
		format,
	};
	if (v.batch) {
		const targets = files.map((file) =>
			join(output, `${parse(file).name}.${ext}`),
		);
		if (
			new Set(targets.map((t) => t.normalize().toLowerCase())).size !==
			targets.length
		)
			throw Error("Choose photos with distinct names for batch export.");
		const existing = targets.find((file) => existsSync(file));
		if (existing)
			throw Error(`${existing} exists. Choose a different output directory.`);
		mkdirSync(output, { recursive: true });
		for (const [i, file] of files.entries())
			await save([file], targets[i], options);
	} else await save(files, output, options);
} catch (error) {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
}
