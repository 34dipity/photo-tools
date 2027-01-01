import { execFileSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import type { Plan, Size } from "./layout.ts";

export function magick(args: string[], input?: Buffer) {
	return execFileSync("magick", args, {
		input,
		maxBuffer: 160 * 1024 * 1024,
		stdio: ["pipe", "pipe", "pipe"],
	});
}

function first(file: string) {
	return `${resolve(file)}[0]`;
}

export function inspect(file: string): Size {
	if (!statSync(file).isFile()) throw Error(`Choose a file: ${file}`);
	const data = magick([
		"identify",
		"-ping",
		"-format",
		"%w %h %[orientation]",
		first(file),
	]);
	const [w, h, orientation] = data.toString().split(" ");
	const width = Number(w),
		height = Number(h);
	if (!(width > 0 && height > 0))
		throw Error(`Cannot read dimensions: ${file}`);
	return ["LeftTop", "RightTop", "RightBottom", "LeftBottom"].includes(
		orientation,
	)
		? { width: height, height: width }
		: { width, height };
}

export type Style = {
	layout?: string;
	paper: string;
	crop: boolean;
	rotation: number;
};
export function geometry(size: Size) {
	return `${size.width}x${size.height}`;
}

export function compose(files: string[], plan: Plan, style: Style) {
	const { paper, crop, rotation } = style;
	if (plan.width * plan.height > 32000000)
		throw Error("Reduce the output to 32 megapixels or less.");
	const profile = "/System/Library/ColorSync/Profiles/sRGB Profile.icc";
	const color = existsSync(profile) ? ["-profile", profile] : [];
	const args = ["-size", geometry(plan), `xc:${paper}`, "+size"];
	for (const [i, tile] of plan.tiles.entries()) {
		const size = geometry(tile);
		args.push(
			"(",
			first(files[i]),
			"-auto-orient",
			...color,
			"-colorspace",
			"sRGB",
			"-rotate",
			String(rotation),
			"-resize",
			style.layout === "grid" ? (crop ? `${size}^` : size) : `${size}!`,
			"-gravity",
			"center",
			"-background",
			paper,
			"-extent",
			size,
			"+repage",
			")",
			"-gravity",
			"NorthWest",
			"-geometry",
			`+${tile.x}+${tile.y}`,
			"-composite",
		);
	}
	return magick([...args, "-strip", "-depth", "8", "rgb:-"]);
}
