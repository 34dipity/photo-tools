import { basename } from "node:path";
import { createInterface } from "node:readline";
import type { Plan, Settings, Size } from "./layout.ts";

export const layouts = ["auto", "row", "column", "rows", "grid", "left", "top"];

function sketch(plan: Plan) {
	const scale = Math.min(56 / plan.width, 26 / plan.height);
	const lines = Array.from(
		{ length: Math.ceil((plan.height * scale) / 2) },
		() => Array<string>(Math.ceil(plan.width * scale)).fill(" "),
	);
	for (const [i, t] of plan.tiles.entries()) {
		const l = Math.floor(t.x * scale),
			r = Math.ceil((t.x + t.width) * scale) - 1;
		const top = Math.floor((t.y * scale) / 2),
			bottom = Math.ceil(((t.y + t.height) * scale) / 2) - 1;
		for (let y = top; y <= bottom; y++) {
			for (let x = l; x <= r; x++)
				lines[y][x] =
					y === top || y === bottom ? "-" : x === l || x === r ? "|" : " ";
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
	settings: Settings & { bytes: number },
	plan: () => Plan,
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
			`Limit ${settings.bytes} bytes   Gap ${settings.gap} px   Border ${settings.border} px`,
		);
		console.log(
			`\n${settings.layout}  ${p.width}x${p.height} px before compression\n${sketch(p)}`,
		);
		if (!process.stdin.isTTY) return;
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
