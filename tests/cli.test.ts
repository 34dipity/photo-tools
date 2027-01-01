import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempDisposableSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { after } from "node:test";

const scratch = mkdtempDisposableSync(join(tmpdir(), "photo-tools-"));
after(() => scratch.remove());

function fixture() {
	const dir = mkdtempSync(join(scratch.path, "case-"));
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

test("defaultCommand", async () => {
	const { dir, image } = fixture();
	const { spawnSync } = await import("node:child_process");
	const cli = new URL("../src/cli.ts", import.meta.url).pathname;
	const run = () =>
		spawnSync(process.execPath, [cli, image, image], {
			cwd: dir,
			encoding: "utf8",
		});
	const result = run();
	assert.equal(result.status, 0, result.stderr);
	const output = join(dir, "collage.jpg");
	const { statSync } = await import("node:fs");
	assert.ok(statSync(output).size <= 1000000);
	assert.match(result.stdout, /collage\.jpg/);
	const collision = run();
	assert.notEqual(collision.status, 0);
	assert.match(collision.stderr, /exists/);
});

test("commandLimits", async () => {
	const { dir, image } = fixture();
	const { spawnSync } = await import("node:child_process");
	const cli = new URL("../src/cli.ts", import.meta.url).pathname;
	const run = (size: string) =>
		spawnSync(
			process.execPath,
			[
				cli,
				image,
				image,
				"-o",
				"page.webp",
				"--max-width",
				"423",
				"--max-height",
				"301",
				"--max-bytes",
				size,
			],
			{ cwd: dir, encoding: "utf8" },
		);
	const tiny = run("1");
	assert.notEqual(tiny.status, 0);
	assert.match(tiny.stderr, /limit/);
	const result = run("2KiB");
	assert.equal(result.status, 0, result.stderr);
	const { statSync } = await import("node:fs");
	const file = join(dir, "page.webp");
	assert.ok(statSync(file).size <= 2048);
	const { inspect } = await import("../src/magick.ts");
	const { width, height } = inspect(file);
	assert.ok(width <= 423 && height <= 301);
});

test("commandLayout", async () => {
	const { dir, image } = fixture();
	const { spawnSync } = await import("node:child_process");
	const run = (layout: string) =>
		spawnSync(
			process.execPath,
			[
				new URL("../src/cli.ts", import.meta.url).pathname,
				"--layout",
				layout,
				"--gap",
				"10",
				"--border",
				"5",
				"--max-edge",
				"640",
				"--aspect",
				"16:9",
				"--background",
				"black",
				"--crop",
				"--rotate",
				"90",
				"-o",
				"blog.png",
				image,
				image,
			],
			{ cwd: dir, encoding: "utf8" },
		);
	const bad = run("missing");
	assert.match(bad.stderr, /layout.*auto/);
	const result = run("grid");
	assert.equal(result.status, 0, result.stderr);
	assert.match(result.stdout, /640x360/);
	const { inspect } = await import("../src/magick.ts");
	assert.deepEqual(inspect(join(dir, "blog.png")), { width: 640, height: 360 });
});

test("individualFiles", async () => {
	const { dir, image } = fixture();
	const { spawnSync } = await import("node:child_process");
	const { copyFileSync, readdirSync } = await import("node:fs");
	const second = join(dir, "photo two.tif");
	copyFileSync(image, second);
	const args = [
		new URL("../src/cli.ts", import.meta.url).pathname,
		"--batch",
		"-o",
		"posts",
		"--format",
		"png",
		"--preset",
		"compact",
		image,
		second,
	];
	const run = () =>
		spawnSync(process.execPath, args, { cwd: dir, encoding: "utf8" });
	const result = run();
	assert.equal(result.status, 0, result.stderr);
	assert.deepEqual(readdirSync(join(dir, "posts")).sort(), [
		"photo two.png",
		"portrait photo.png",
	]);
	assert.match(run().stderr, /exists/);
});

test("showUsage", async () => {
	const { spawnSync } = await import("node:child_process");
	const { dir } = fixture();
	const run = spawnSync(
		process.execPath,
		[new URL("../src/cli.ts", import.meta.url).pathname, "--help"],
		{ cwd: dir, encoding: "utf8" },
	);
	assert.equal(run.status, 0, run.stderr);
	assert.match(run.stdout, /--max-bytes/);
	assert.match(run.stdout, /--layout/);
	assert.match(run.stdout, /--batch/);
});

test("interactiveChoice", async () => {
	const { dir, image } = fixture();
	const { spawnSync } = await import("node:child_process");
	const cli = new URL("../src/cli.ts", import.meta.url).pathname;
	const run = (input: string) =>
		spawnSync(process.execPath, [cli, "-i", image, image], {
			input,
			cwd: dir,
			encoding: "utf8",
		});
	const canceled = run("row\nq\n");
	assert.equal(canceled.status, 0, canceled.stderr);
	assert.match(canceled.stdout, /row/);
	const saved = run("column\ns\n");
	assert.equal(saved.status, 0, saved.stderr);
	const { inspect } = await import("../src/magick.ts");
	const size = inspect(join(dir, "collage.jpg"));
	assert.ok(size.height > size.width);
});

test("launchFromPhotoFolder", async () => {
	const { dir } = fixture();
	const { spawnSync } = await import("node:child_process");
	const file = join(dir, "busy landscape.png");
	execFileSync("magick", [
		"-seed",
		"27",
		"-size",
		"840x560",
		"plasma:fractal",
		file,
	]);
	const command = new URL("../photo-tools", import.meta.url).pathname;
	const result = spawnSync(
		command,
		[file, "-o", "post.jpg", "--max-bytes", "7KB", "--max-edge", "720"],
		{ cwd: dir, encoding: "utf8" },
	);
	assert.equal(result.status, 0, result.stderr ?? String(result.error));
	const { statSync } = await import("node:fs");
	const output = join(dir, "post.jpg");
	assert.ok(statSync(output).size <= 7000);
	const { inspect } = await import("../src/magick.ts");
	const size = inspect(output);
	assert.ok(size.width <= 720 && size.height <= 480);
	assert.ok(size.width >= 150);
});

test("interactiveLimits", async () => {
	const { dir, image } = fixture();
	const { spawnSync } = await import("node:child_process");
	const other = join(dir, "second.png");
	execFileSync("magick", ["-size", "100x200", "xc:red", other]);
	const cmd = new URL("../photo-tools", import.meta.url).pathname;
	const input = "size bad\nsize 8KB\nedge 320\nswap 1 2\nrow\ns\n";
	const result = spawnSync(cmd, ["-i", image, other], {
		input,
		cwd: dir,
		encoding: "utf8",
	});
	assert.equal(result.status, 0, result.stderr);
	assert.match(result.stdout, /8000 bytes/);
	assert.match(result.stdout, /1\. second.png/);
	const file = join(dir, "collage.jpg");
	const { inspect } = await import("../src/magick.ts");
	assert.equal(inspect(file).width, 320);
	const color = execFileSync("magick", [
		file,
		"-crop",
		"1x1+10+10",
		"-depth",
		"8",
		"rgb:-",
	]);
	assert.ok(color[0] > 240 && color[2] < 10);
});

test("padSinglePhoto", async () => {
	const { dir, image } = fixture();
	const command = new URL("../photo-tools", import.meta.url).pathname;
	const output = join(dir, "framed.png");
	execFileSync(command, [
		image,
		"--aspect",
		"1:1",
		"--border",
		"10",
		"-o",
		output,
	]);
	const { inspect } = await import("../src/magick.ts");
	assert.deepEqual(inspect(output), { width: 200, height: 200 });
});

test("scriptedPreview", async () => {
	const { dir, image } = fixture();
	const { spawnSync } = await import("node:child_process");
	const run = spawnSync(
		new URL("../photo-tools", import.meta.url).pathname,
		["-i", image],
		{ input: "q\n", cwd: dir, encoding: "utf8" },
	);
	assert.equal(run.status, 0, run.stderr);
	assert.doesNotMatch(run.stdout, /Enter a layout/);
	assert.match(run.stdout, /portrait photo.tiff/);
});

test("mixedFormats", async () => {
	const { dir, image } = fixture();
	const portrait = join(dir, "portrait.png");
	execFileSync("magick", ["-size", "90x180", "xc:red", portrait]);
	const out = join(dir, "blog.webp");
	execFileSync(new URL("../photo-tools", import.meta.url).pathname, [
		portrait,
		image,
		image,
		"--max-width",
		"401",
		"--max-height",
		"301",
		"--max-bytes",
		"10KB",
		"-o",
		out,
	]);
	const info = execFileSync(
		"magick",
		["identify", "-format", "%m %w %h %B", out],
		{ encoding: "utf8" },
	);
	const [format, width, height, bytes] = info.split(" ");
	assert.equal(format, "WEBP");
	assert.ok(
		Number(width) <= 401 && Number(height) <= 301 && Number(bytes) <= 10000,
	);
});

test("cmykColor", async () => {
	const { dir } = fixture();
	const file = join(dir, "orange.jpg");
	execFileSync("magick", [
		"-size",
		"50x30",
		"xc:orange",
		"-colorspace",
		"CMYK",
		"-strip",
		file,
	]);
	const output = join(dir, "post.png");
	execFileSync(new URL("../photo-tools", import.meta.url).pathname, [
		file,
		"-o",
		output,
	]);
	const pixel = execFileSync("magick", [
		output,
		"-crop",
		"1x1+25+15",
		"-depth",
		"8",
		"rgb:-",
	]);
	const [r, g, b] = pixel;
	assert.ok(
		r >= 245 && g >= 155 && g <= 175 && b <= 10,
		`Expected orange, got ${[r, g, b]}`,
	);
});

test("seamlessStrip", async () => {
	const { dir } = fixture();
	const files = ["red", "blue"].map((color) => {
		const path = join(dir, `${color}.png`);
		execFileSync("magick", ["-size", "150x100", `xc:${color}`, path]);
		return path;
	});
	const out = join(dir, "pair.png");
	execFileSync(new URL("../photo-tools", import.meta.url).pathname, [
		...files,
		"-l",
		"row",
		"--gap",
		"0",
		"--max-width",
		"199",
		"-o",
		out,
	]);
	const rgb = execFileSync("magick", [out, "-depth", "8", "rgb:-"]);
	assert.equal(rgb.length, 199 * 66 * 3);
	for (let i = 0; i < rgb.length; i += 3) {
		const red = (i / 3) % 199 < 100;
		assert.equal(rgb[i + 1], 0, `Unexpected background at pixel ${i / 3}`);
		assert.equal(rgb[i], red ? 255 : 0);
		assert.equal(rgb[i + 2], red ? 0 : 255);
	}
});

test("exactDecimalBytes", async () => {
	const { dir, image } = fixture();
	const { spawnSync } = await import("node:child_process");
	const cli = new URL("../photo-tools", import.meta.url).pathname;
	for (const [input, expected] of [
		["1.001KB", 1001],
		["1.234567MB", 1234567],
		["0.5KiB", 512],
		["1.5MiB", 1572864],
		["19.99", 19],
		["47B", 47],
	]) {
		const r = spawnSync(cli, ["-i", image, "--max-bytes", String(input)], {
			cwd: dir,
			encoding: "utf8",
			input: "q\n",
		});
		assert.equal(r.status, 0, r.stderr);
		assert.ok(r.stdout.includes(`Limit ${expected} bytes`), String(input));
	}
});

test("rejectBrokenArguments", async () => {
	const { dir, image } = fixture();
	const { spawnSync } = await import("node:child_process");
	const { readdirSync } = await import("node:fs");
	const cmd = new URL("../photo-tools", import.meta.url).pathname;
	for (const option of [
		"--gap=",
		"--border= ",
		"--aspect=",
		"--max-width=8e2",
		"--columns=0x10",
		"--max-height=8193",
		"--quality=100.01",
		"--max-bytes=1EB",
		"--max-bytes=-1",
		"--max-bytes=0.99B",
		"--max-bytes=1e9999",
		"--max-bytes=0",
	]) {
		const run = spawnSync(cmd, [option, image], { cwd: dir, encoding: "utf8" });
		assert.equal(run.status, 1, option);
		assert.ok(run.stderr.trim().length > 0);
		assert.deepEqual(readdirSync(dir), ["portrait photo.tiff"]);
	}
});

test("batchPreflight", async () => {
	const { dir, image } = fixture();
	const { spawnSync } = await import("node:child_process");
	const {
		copyFileSync,
		mkdirSync,
		existsSync,
		writeFileSync,
		readFileSync,
		readdirSync,
	} = await import("node:fs");
	const cmd = new URL("../photo-tools", import.meta.url).pathname;
	const output = join(dir, "output");
	const run = (other: string) =>
		spawnSync(cmd, ["--batch", image, other, "-o", output], {
			cwd: dir,
			encoding: "utf8",
		});
	const same = join(dir, "PORTRAIT PHOTO.tif");
	copyFileSync(image, same);
	const duplicate = run(same);
	assert.match(duplicate.stderr, /distinct/);
	assert.equal(duplicate.status, 1);
	assert.ok(!existsSync(output));
	const later = join(dir, "later.tif");
	copyFileSync(image, later);
	mkdirSync(output);
	const protectedFile = join(output, "later.jpg");
	writeFileSync(protectedFile, "original");
	const collision = run(later);
	assert.equal(collision.status, 1);
	assert.deepEqual(readdirSync(output), ["later.jpg"]);
	assert.equal(readFileSync(protectedFile, "utf8"), "original");
	const bad = join(dir, "broken.jpg");
	writeFileSync(bad, "incomplete");
	const failed = run(bad);
	assert.equal(failed.status, 1);
	assert.deepEqual(readdirSync(output).sort(), [
		"later.jpg",
		"portrait photo.jpg",
	]);
	assert.deepEqual(readFileSync(image), readFileSync(same));
});

test("interactiveRollback", async () => {
	const { dir, image } = fixture();
	const { spawnSync } = await import("node:child_process");
	const cmd = new URL("../photo-tools", import.meta.url).pathname;
	const input =
		"row\nedge 200\ngap 8\nborder 2\nedge 2\nborder 0x10\ngap 70 px\ngap 70 80\nsize 1KB extra\ns\n";
	const run = spawnSync(cmd, ["-i", image, image], {
		cwd: dir,
		input,
		encoding: "utf8",
	});
	assert.equal(run.status, 0, run.stderr);
	const beforeSave = run.stdout.split("Limit ").at(-1) ?? "";
	assert.match(beforeSave, /^1000000 bytes\s+Gap 8 px\s+Border 2 px/);
	assert.match(beforeSave, /row\s+200x51 px/);
	assert.match(run.stdout, /collage.jpg\s+200x51 px/);
});

test("interruptedExport", async () => {
	const { dir, image } = fixture();
	const { spawnSync } = await import("node:child_process");
	const { readFileSync, readdirSync } = await import("node:fs");
	const input = readFileSync(image);
	const cli = new URL("../src/cli.ts", import.meta.url).pathname;
	function simulate(mode: "partial" | "collision") {
		const setup = `
import fs from "node:fs";
import {syncBuiltinESMExports} from "node:module";
const write=fs.writeFileSync;
fs.writeFileSync=(file,bytes,options)=>{
if ("${mode}"==="partial") {
write(file,bytes.subarray(0,8),options);
throw Error("Interrupted after eight bytes");
}
write("post.jpg","concurrent",{flag:"wx"});
return write(file,bytes,options);
};
syncBuiltinESMExports();
`;
		return spawnSync(
			process.execPath,
			[
				"--import",
				`data:text/javascript,${encodeURIComponent(setup)}`,
				cli,
				image,
				"-o",
				"post.jpg",
			],
			{ cwd: dir, encoding: "utf8" },
		);
	}
	const partial = simulate("partial");
	assert.match(partial.stderr, /Interrupted after eight bytes/);
	assert.equal(partial.status, 1);
	assert.deepEqual(readdirSync(dir), ["portrait photo.tiff"]);
	const collision = simulate("collision");
	assert.equal(collision.status, 1);
	assert.deepEqual(readdirSync(dir).sort(), [
		"portrait photo.tiff",
		"post.jpg",
	]);
	assert.equal(readFileSync(join(dir, "post.jpg"), "utf8"), "concurrent");
	assert.deepEqual(readFileSync(image), input);
});

test("exclusiveCopy", async () => {
	const { dir, image } = fixture();
	const { spawnSync } = await import("node:child_process");
	const { readFileSync, readdirSync } = await import("node:fs");
	const cli = new URL("../src/cli.ts", import.meta.url).pathname;
	const setup = `
import fs from "node:fs";
import {syncBuiltinESMExports} from "node:module";
fs.linkSync=(_source,output)=>{
if(output==="busy.jpg")fs.writeFileSync(output,"concurrent",{flag:"wx"});
throw Object.assign(Error("No hard links"),{code:"ENOTSUP"});
};
syncBuiltinESMExports();
`;
	const run = (target: string) =>
		spawnSync(
			process.execPath,
			[
				"--import",
				`data:text/javascript,${encodeURIComponent(setup)}`,
				cli,
				image,
				"-o",
				target,
			],
			{ cwd: dir, encoding: "utf8" },
		);
	const result = run("post.jpg");
	assert.equal(result.status, 0, result.stderr);
	assert.equal(readFileSync(join(dir, "post.jpg")).readUInt16BE(), 65496);
	const collision = run("busy.jpg");
	assert.equal(collision.status, 1);
	assert.equal(readFileSync(join(dir, "busy.jpg"), "utf8"), "concurrent");
	assert.deepEqual(readdirSync(dir).sort(), [
		"busy.jpg",
		"portrait photo.tiff",
		"post.jpg",
	]);
});

test("printSpacing", async () => {
	const { dir } = fixture();
	const command = new URL("../photo-tools", import.meta.url).pathname;
	const source = join(dir, "square.png");
	execFileSync("magick", ["-size", "200x200", "xc:red", source]);
	for (const [args, border, gap] of [
		[[], 8, 6],
		[["--spacing", "tight"], 4, 3],
		[["--spacing", "gallery"], 32, 12],
		[["--spacing", "flush"], 0, 0],
		[["--gap", "10", "--border", "7"], 7, 10],
	] as const) {
		const out = join(dir, `grid-${border}.png`);
		execFileSync(command, [
			source,
			source,
			source,
			source,
			"--layout",
			"grid",
			"--max-edge",
			"800",
			"--background",
			"black",
			...args,
			"-o",
			out,
		]);
		const pixels = execFileSync("magick", [
			out,
			"-crop",
			"800x1+0+150",
			"-depth",
			"8",
			"rgb:-",
		]);
		let red = 0;
		for (let x = 0; x < pixels.length; x += 3) if (pixels[x] > 240) red++;
		assert.equal(pixels.findIndex((c) => c > 240) / 3, border);
		assert.equal(red, pixels.length / 3 - 2 * border - gap);
	}
	const out = join(dir, "six.png");
	execFileSync(command, [
		...Array(6).fill(source),
		"-l",
		"grid",
		"--max-width",
		"800",
		"--max-height",
		"450",
		"--spacing",
		"flush",
		"-o",
		out,
	]);
	const { inspect } = await import("../src/magick.ts");
	assert.deepEqual(inspect(out), { width: 675, height: 450 });
});

test("stylePreview", async () => {
	const { dir } = fixture();
	const file = join(dir, "blue.png");
	execFileSync("magick", ["-size", "100x100", "xc:blue", file]);
	const { spawnSync } = await import("node:child_process");
	const run = spawnSync(
		new URL("../photo-tools", import.meta.url).pathname,
		["-i", "--layout", "grid", file, file, file, file, "-o", "preview.png"],
		{
			cwd: dir,
			encoding: "utf8",
			input:
				"edge 800\nspacing gallery\ncolumns 4\ncolumns auto\nbackground black\nspacing bad\ns\n",
		},
	);
	assert.equal(run.status, 0, run.stderr);
	assert.match(run.stdout, /Gap 6 px\s+Border 8 px/);
	assert.match(run.stdout, /Columns 4/);
	assert.match(run.stdout, /Spacing gallery\s+Background black\s+Columns 2/);
	assert.match(run.stdout, /Gap 12 px\s+Border 32 px/);
	const row = execFileSync("magick", [
		join(dir, "preview.png"),
		"-crop",
		"800x1+0+100",
		"-depth",
		"8",
		"rgb:-",
	]);
	assert.equal(
		row.findIndex((c) => c > 240),
		32 * 3 + 2,
	);
	assert.ok(row.subarray(0, 32 * 3).every((v) => v === 0));
});

test("framedSketch", async () => {
	const { sketch } = await import("../src/terminal.ts");
	assert.equal(typeof sketch, "function");
	const p = {
		width: 400,
		height: 200,
		tiles: [
			{ x: 10, y: 10, width: 180, height: 180 },
			{ x: 210, y: 10, width: 180, height: 180 },
		],
	};
	const lines = sketch(p, 40, 10).split("\n");
	assert.equal(lines.length, 10);
	assert.ok(lines.every((line: string) => line.length <= 40));
	assert.ok(lines.some((line: string) => /╭─+╮\s+╭─+╮/.test(line)));
	assert.ok(lines.some((line: string) => /│\s+1\s+│\s+│\s+2\s+│/.test(line)));
	assert.ok(lines.some((line: string) => /╰─+╯\s+╰─+╯/.test(line)));
	for (let width = 5; width <= 75; width++) {
		const rows = sketch(p, width, 5).split("\n");
		assert.ok(
			rows.length <= 5 && rows.every((line: string) => line.length <= width),
		);
	}
});

test("edgeExport", async () => {
	const { dir, image } = fixture();
	const cmd = new URL("../photo-tools", import.meta.url).pathname;
	const { spawnSync } = await import("node:child_process");
	for (const interactive of [false, true]) {
		const file = join(dir, interactive ? "terminal.png" : "cli.png");
		const options = interactive ? ["-i"] : ["--radius", "15", "--keyline", "2"];
		const run = spawnSync(
			cmd,
			[
				image,
				"--layout",
				"grid",
				"--tile",
				"1:1",
				"--max-edge",
				"200",
				...options,
				"-o",
				file,
			],
			{ cwd: dir, encoding: "utf8", input: "radius 15\nkeyline 2\ns\n" },
		);
		assert.equal(run.status, 0, run.stderr);
		const pixels = execFileSync("magick", [file, "-depth", "8", "rgb:-"]);
		const pixel = (x: number, y: number) => [
			...pixels.subarray((200 * y + x) * 3, (200 * y + x) * 3 + 3),
		];
		assert.deepEqual(pixel(0, 50), [255, 255, 255]);
		assert.deepEqual(pixel(100, 50), [0, 0, 0]);
		assert.deepEqual(pixel(100, 51), [0, 0, 0]);
		assert.deepEqual(pixel(100, 52), [0, 0, 255]);
		assert.deepEqual(pixel(100, 149), [0, 0, 0]);
		assert.deepEqual(pixel(100, 150), [255, 255, 255]);
	}
});
