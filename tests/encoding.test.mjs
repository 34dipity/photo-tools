import assert from "node:assert/strict";
import test from "node:test";

test("fitEncodedFile", async () => {
	const { fit } = await import("../src/encoding.ts");
	/** @type {Parameters<typeof fit>[1]} */
	const encode = async (w, h, q = 1) =>
		new Blob([new Uint8Array(w * h * q + 100)]);
	const spec = { width: 100, height: 50, quality: 90, bytes: 350100 };
	const exact = await fit(spec, encode);
	assert.equal(exact.quality, 70);
	assert.equal(exact.blob.size, 350100);
	const small = await fit({ ...spec, bytes: 10000 }, encode);
	assert.ok(small.blob.size <= 10000 && small.width < 100 && small.height < 50);
	assert.ok(Math.abs(small.width - small.height * 2) <= 1);
	await assert.rejects(fit({ ...spec, bytes: 1 }, encode), /limit/);
	const lossless = await fit(
		{ ...spec, quality: undefined, bytes: 10 },
		async (w, h) => new Blob([new Uint8Array(w * h)]),
	);
	assert.ok(lossless.blob.size <= 10);
});

test("nonMonotoneSizes", async () => {
	const { fit } = await import("../src/encoding.ts");
	const spec = { width: 16, height: 16, bytes: 286, quality: 85 };
	const result = await fit(
		spec,
		async (_w, _h, q) =>
			new Blob([new Uint8Array(q === 60 ? 286 : q === 48 ? 287 : 288)]),
	).catch(() => null);
	assert.ok(result, "An intermediate quality fits at the original dimensions");
	assert.equal(result.width, 16);
	assert.equal(result.quality, 60);
	assert.equal(result.blob.size, 286);
});
