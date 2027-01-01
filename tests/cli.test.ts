import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

function fixture() {
	const dir = mkdtempSync(join(tmpdir(), "photo-tools-"));
	const image = join(dir, "portrait photo.tiff");
	execFileSync("magick", [
		"-size",
		"90x180",
		"xc:blue",
		"-orient",
		"RightTop",
		image,
	]);
	return { dir, image };
}

test("orientAndComposite", async () => {
	const { image } = fixture();
	const tool = await import("../src/magick.ts").catch(() => null);
	assert.ok(tool, "Read local photos with ImageMagick");
	const size = tool.inspect(image);
	assert.deepEqual(size, { width: 180, height: 90 });
	const pixels = tool.compose(
		[image],
		{ width: 200, height: 110, tiles: [{ x: 10, y: 10, ...size }] },
		{ paper: "white", crop: false, rotation: 0 },
	);
	assert.equal(pixels.length, 200 * 110 * 3);
	assert.deepEqual([...pixels.subarray(0, 3)], [255, 255, 255]);
	const center = (55 * 200 + 100) * 3;
	assert.deepEqual([...pixels.subarray(center, center + 3)], [0, 0, 255]);
});
