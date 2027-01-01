import { basename } from "node:path";
import { createInterface } from "node:readline";
import {
	type arrangePhotos,
	type Plan,
	type Settings,
	type Size,
	spacingModes,
} from "./layout.ts";

export const layouts = ["auto", "row", "column", "rows", "grid", "left", "top"];

export function sketch(
	plan: Plan,
	columns = Math.min(80, Math.max(1, (process.stdout.columns || 80) - 2)),
	rows = Math.min(18, Math.max(1, (process.stdout.rows || 30) - 12)),
) {
	const scale = Math.min(columns / plan.width, (2 * rows) / plan.height);
	const width = Math.min(columns, Math.ceil(plan.width * scale));
	const height = Math.min(rows, Math.ceil((plan.height * scale) / 2));
	const lines = Array.from({ length: height }, () =>
		Array<string>(width).fill(" "),
	);
	function interval(
		start: number,
		span: number,
		factor: number,
		length: number,
	) {
		const a = Math.min(length - 1, Math.ceil(start * factor));
		return [
			a,
			Math.max(a, Math.min(length, Math.floor((start + span) * factor)) - 1),
		];
	}
	for (const [i, t] of plan.tiles.entries()) {
		const [l, r] = interval(t.x, t.width, scale, width);
		const [top, bottom] = interval(t.y, t.height, scale / 2, height);
		for (let y = top; y <= bottom; y++) {
			const line = lines[y];
			line[l] = line[r] = "│";
			if (y === top || y === bottom) {
				line.fill("─", l + 1, r);
				line[l] = y === top ? "╭" : "╰";
				line[r] = y === top ? "╮" : "╯";
			}
		}
		const id = String(i + 1);
		if (id.length <= r - l + 1)
			lines[Math.floor((top + bottom) / 2)].splice(
				Math.floor((l + r + 1 - id.length) / 2),
				id.length,
				...id,
			);
	}
	return lines.map((line) => line.join("")).join("\n");
}

export async function choose(
	settings: Settings & {
		bytes: number;
		paper: string;
		radius: number;
		keyline: number;
	},
	plan: () => ReturnType<typeof arrangePhotos>,
	files: string[],
	sizes: Size[],
	limit: (input: string) => number,
) {
	const prompt = createInterface({
		input: process.stdin,
		output: process.stdout,
	});
	function show() {
		const p = plan();
		console.log(
			files
				.map((f, i) => `${i + 1}. ${basename(f).replace(/\p{Cc}/gu, "")}`)
				.join("   "),
		);
		console.log(
			`Limit ${settings.bytes} bytes   Gap ${p.gap} px   Border ${p.border} px`,
		);
		console.log(
			`\n${settings.layout}  ${p.width}x${p.height} px before compression\n${sketch(p)}`,
		);
		const columns =
			settings.layout === "grid" || settings.layout === "rows"
				? `   Columns ${p.columns ?? 2}`
				: "";
		console.log(
			`Spacing ${settings.spacing}   Background ${settings.paper}${columns}`,
		);
		console.log(
			`Radius ${settings.radius} px   Keyline ${settings.keyline} px`,
		);
		if (!process.stdin.isTTY) return;
		console.log(`Spacing: ${spacingModes.join(" / ")}`);
		console.log(
			"Examples: spacing gallery / background black / columns auto / radius 16 / keyline 1",
		);
		console.log(`Layout: ${layouts.join(" / ")}`);
		console.log(
			"Examples: swap 1 2 / size 500KB / edge 1600 / gap 8 / border 20",
		);
		process.stdout.write(
			"Enter a layout or command, s to save, or q to quit > ",
		);
	}
	try {
		show();
		for await (const line of prompt) {
			const answer = line.trim().toLowerCase();
			if (answer === "q") return false;
			if (answer === "s") return true;
			const parts = answer.split(/\s+/);
			const [command, arg = "", other = ""] = parts;
			const backup = { ...settings };
			const i = Number(arg) - 1,
				j = Number(other) - 1;
			const swap = () => {
				[files[i], files[j]] = [files[j], files[i]];
				[sizes[i], sizes[j]] = [sizes[j], sizes[i]];
			};
			let swapped = false;
			try {
				const n = Number(arg);
				if (
					command === "spacing" ||
					command === "background" ||
					(command === "columns" && arg === "auto")
				) {
					if (parts.length !== 2) throw Error("Enter a single value.");
					if (command === "spacing") {
						if (!spacingModes.includes(arg))
							throw Error(`Choose spacing from ${spacingModes.join(", ")}.`);
						settings.spacing = arg;
					} else if (command === "background") {
						if (arg !== "black" && arg !== "white")
							throw Error("Choose black or white.");
						settings.paper = arg;
					} else settings.columns = undefined;
					show();
					continue;
				}
				if (command !== "size" && !layouts.includes(answer)) {
					const count = command === "swap" ? 3 : 2;
					if (
						parts.length !== count ||
						!parts.slice(1).every((part) => /^\d+$/.test(part))
					)
						throw Error(
							"Check the number of arguments and use decimal integers.",
						);
				}
				if (layouts.includes(answer)) settings.layout = answer;
				else if (
					(command === "keyline" || command === "radius") &&
					n <= (command === "keyline" ? 32 : 512)
				)
					settings[command] = n;
				else if (command === "columns" && n >= 1 && n <= 128)
					settings.columns = n;
				else if (command === "size")
					settings.bytes = limit(parts.slice(1).join(" "));
				else if (
					command === "edge" &&
					Number.isInteger(n) &&
					n > 0 &&
					n <= 8192
				)
					settings.width = settings.height = n;
				else if (
					(command === "gap" || command === "border") &&
					arg &&
					Number.isInteger(n) &&
					n >= 0 &&
					n <= 512
				) {
					settings.spacing = "custom";
					settings[command] = n;
				} else if (command === "swap" && files[i] && files[j]) {
					swap();
					swapped = true;
				} else throw Error("Choose a listed command and check the values.");
				show();
			} catch (error) {
				if (swapped) swap();
				Object.assign(settings, backup);
				console.log(error instanceof Error ? error.message : String(error));
				show();
			}
		}
		return false;
	} finally {
		prompt.close();
	}
}
