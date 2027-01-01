#!/usr/bin/env node
import { existsSync, writeFileSync } from "node:fs";
import { fit } from "./encoding.ts";
import { arrange, type Settings } from "./layout.ts";
import { compose, geometry, inspect, magick, type Style } from "./magick.ts";

type Options = Settings &
	Style & { bytes: number; quality: number; format: string };

async function save(files: string[], output: string, options: Options) {
	if (existsSync(output))
		throw Error(`${output} exists. Choose a different output path.`);
	const sizes = files.map((file) => {
		const size = inspect(file);
		return options.rotation % 180
			? { width: size.height, height: size.width }
			: size;
	});
	const box = { ...options };
	if (files.length === 1 && box.layout !== "grid") {
		box.width = Math.min(box.width, sizes[0].width + 2 * box.border);
		box.height = Math.min(box.height, sizes[0].height + 2 * box.border);
	}
	const plan = arrange(
		sizes.map((s) => s.width / s.height),
		box,
	);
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

try {
	const files = process.argv.slice(2);
	if (!files.length) throw Error("Usage: photo-tools PHOTO...");
	await save(files, "collage.jpg", {
		layout: "auto",
		width: 1600,
		height: 1600,
		gap: 12,
		border: 0,
		paper: "white",
		rotation: 0,
		crop: false,
		bytes: 1000000,
		quality: 90,
		format: "jpeg",
	});
} catch (error) {
	console.error(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
}
