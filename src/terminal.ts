import { createInterface } from "node:readline";
import type { Plan, Settings } from "./layout.ts";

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

export async function choose(settings: Settings, plan: () => Plan) {
	const prompt = createInterface({
		input: process.stdin,
		output: process.stdout,
	});
	function show() {
		const p = plan();
		console.log(
			`\n${settings.layout}  ${p.width}x${p.height} px before compression\n${sketch(p)}`,
		);
		console.log(`Layout: ${layouts.join(" / ")}`);
		process.stdout.write("Enter a layout, s to save, or q to quit > ");
	}
	try {
		show();
		for await (const line of prompt) {
			const answer = line.trim().toLowerCase();
			if (answer === "q") return false;
			if (answer === "s") return true;
			if (layouts.includes(answer)) settings.layout = answer;
			else console.log("Choose a listed layout.");
			show();
		}
		return false;
	} finally {
		prompt.close();
	}
}
