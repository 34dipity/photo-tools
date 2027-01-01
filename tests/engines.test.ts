import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { chromium, firefox, webkit } from "playwright";

test("engineExports", async () => {
	const plain = execFileSync("magick", [
		"-size",
		"80x40",
		"xc:red",
		"-fill",
		"blue",
		"-draw",
		"rectangle 40,0 79,39",
		"-set",
		"comment",
		"private-location",
		"jpeg:-",
	]);
	const exif = Buffer.from(
		"ffe1002245786966000049492a0008000000010012010300010000000600000000000000",
		"hex",
	);
	const jpeg = Buffer.concat([plain.subarray(0, 2), exif, plain.subarray(2)]);
	assert.ok(jpeg.includes("private-location"));
	function inspect(file: Buffer) {
		return execFileSync(
			"magick",
			["identify", "-format", "%w %h %[orientation]", "jpeg:-"],
			{ input: file },
		).toString();
	}
	assert.equal(inspect(jpeg), "80 40 RightTop");
	function check(file: Buffer, engine: string) {
		assert.match(inspect(file), /^40 80 (Undefined|TopLeft)$/, engine);
		assert.ok(!file.includes("private-location"), engine);
		const rgb = execFileSync("magick", ["jpeg:-", "-depth", "8", "rgb:-"], {
			input: file,
		});
		const sample = (y: number) => 3 * (40 * y + 20);
		assert.ok(rgb[sample(10)] > 230 && rgb[sample(10) + 2] < 25, engine);
		assert.ok(rgb[sample(70)] < 25 && rgb[sample(70) + 2] > 230, engine);
	}
	const scratch = mkdtempDisposableSync(join(tmpdir(), "photo-turn-"));
	try {
		const source = join(scratch.path, "turn.jpg");
		const target = join(scratch.path, "post.jpg");
		writeFileSync(source, jpeg);
		execFileSync(process.execPath, ["src/cli.ts", source, "-o", target]);
		check(readFileSync(target), "cli");
		assert.deepEqual(readFileSync(source), jpeg);
	} finally {
		scratch.remove();
	}
	for (const engine of [chromium, firefox, webkit]) {
		const browser = await engine.launch();
		try {
			const page = await browser.newPage({ offline: true });
			page.setDefaultTimeout(7000);
			await page.goto(new URL("../index.html", import.meta.url).href);
			await page.locator("input[type=file]").setInputFiles({
				name: "turn.jpg",
				mimeType: "image/jpeg",
				buffer: jpeg,
			});
			const [download] = await Promise.all([
				page.waitForEvent("download"),
				page.locator("#download").click(),
			]);
			check(readFileSync(await download.path()), engine.name());
		} finally {
			await browser.close();
		}
	}
});
