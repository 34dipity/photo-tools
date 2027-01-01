import assert from "node:assert/strict";
import test from "node:test";

test("fitEncodedFile", async () => {
	const source = new URL("../src/encoding.ts", import.meta.url);
	await assert.doesNotReject(import(source));
	const { fit } = await import(source);
	const encode = async (w, h, q) => ({ size: w * h * q + 100 });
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
		async (w, h) => ({ size: w * h }),
	);
	assert.ok(lossless.blob.size <= 10);
});
