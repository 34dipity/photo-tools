import { checkCanvas, type Size } from "./layout.ts";

const units: Record<string, number> = {
	b: 1,
	kb: 1000,
	mb: 1000000,
	kib: 1024,
	mib: 1048576,
};

export function limit(input: string, unit = 1): number {
	const match = /^(\d*\.?\d+)(?:e([+-]?\d+))?\s*(b|kb|mb|kib|mib)?$/i.exec(
		input,
	);
	if (match && input.length <= 64) {
		const [, digits, exponent, suffix] = match;
		const [whole, fraction = ""] = digits.split(".");
		const scale = Number(exponent ?? 0) - fraction.length;
		if (scale >= -80 && scale <= 16) {
			const multiplier = suffix ? units[suffix.toLowerCase()] : unit;
			const raw = BigInt(whole + fraction) * BigInt(multiplier);
			const power = 10n ** BigInt(Math.abs(scale));
			const bytes = Number(scale < 0 ? raw / power : raw * power);
			if (Number.isSafeInteger(bytes) && bytes > 0) return bytes;
		}
	}
	throw new RangeError(
		"Increase the file size limit to at least one byte and use a valid unit.",
	);
}

type Limits = Size & { quality?: number; bytes: number };
type Encode = (
	width: number,
	height: number,
	quality?: number,
) => Promise<Blob>;

export async function fit(spec: Limits, encoder: Encode) {
	const { quality, bytes } = spec;
	checkCanvas(spec);
	if (!Number.isSafeInteger(bytes) || bytes < 1)
		throw new RangeError("Use a positive byte limit.");
	if (
		quality !== undefined &&
		(!Number.isInteger(quality) || quality < 1 || quality > 100)
	)
		throw new RangeError("Choose an integer quality from 1 to 100.");
	const encode: Encode = async (w, h, q) => {
		const blob = await encoder(w, h, q);
		if (!blob.size) throw Error("The encoder returned an empty image.");
		return blob;
	};
	const longest = Math.max(spec.width, spec.height);
	let side = longest;
	let retriedNearLimit = false;
	while (side >= 1) {
		const width = Math.max(1, Math.round((spec.width * side) / longest));
		const height = Math.max(1, Math.round((spec.height * side) / longest));
		let blob = await encode(width, height, quality);
		if (blob.size <= bytes) return { width, height, quality, blob };
		if (quality !== undefined && quality > 48) {
			let low = 48;
			let high = quality - 1;
			blob = await encode(width, height, low);
			if (blob.size <= bytes) {
				while (low < high) {
					const q = Math.ceil((low + high) / 2);
					const candidate = await encode(width, height, q);
					if (candidate.size <= bytes) {
						blob = candidate;
						low = q;
					} else high = q - 1;
				}
				return { width, height, quality: low, blob };
			}
			const nearLimit =
				!retriedNearLimit && width * height <= 65536 && blob.size - bytes <= 64;
			if (side === 1 || nearLimit) {
				retriedNearLimit = true;
				for (let q = quality - 1; q > 48; q--) {
					const trial = await encode(width, height, q);
					if (trial.size <= bytes)
						return { width, height, quality: q, blob: trial };
				}
			}
		}
		if (side === 1) break;
		side = Math.max(1, Math.floor(side * 0.94 * Math.sqrt(bytes / blob.size)));
	}
	throw new RangeError("Increase the file size limit or try another format.");
}

function encodeInWorker() {
	self.onmessage = async ({
		data,
	}: MessageEvent<{ bitmap: ImageBitmap; options: ImageEncodeOptions }>) => {
		try {
			const { bitmap, options } = data;
			const target = new OffscreenCanvas(bitmap.width, bitmap.height);
			const ctx = target.getContext("2d");
			if (!ctx) throw Error("Canvas unavailable.");
			ctx.drawImage(bitmap, 0, 0);
			bitmap.close();
			self.postMessage(await target.convertToBlob(options));
		} catch {
			self.postMessage(null);
		}
	};
}

async function backgroundBlob(
	canvas: HTMLCanvasElement,
	options: ImageEncodeOptions,
) {
	const script = new Blob(["(", encodeInWorker.toString(), ")()"], {
		type: "text/javascript",
	});
	const url = URL.createObjectURL(script);
	let worker: Worker | undefined;
	let bitmap: ImageBitmap | undefined;
	try {
		const image = await createImageBitmap(canvas);
		bitmap = image;
		const channel = new Worker(url);
		worker = channel;
		return await new Promise<Blob | null>((resolve) => {
			channel.onmessage = ({ data }) =>
				resolve(data instanceof Blob ? data : null);
			channel.onmessageerror = () => resolve(null);
			channel.onerror = (error) => {
				error.preventDefault();
				resolve(null);
			};
			channel.postMessage({ bitmap: image, options }, [image]);
		});
	} finally {
		worker?.terminate();
		bitmap?.close();
		URL.revokeObjectURL(url);
	}
}

export async function encodeCanvas(
	canvas: HTMLCanvasElement,
	format: string,
	quality?: number,
) {
	if (typeof Worker === "function" && typeof OffscreenCanvas === "function") {
		const blob = await backgroundBlob(canvas, {
			type: format,
			quality: quality === undefined ? undefined : quality / 100,
		}).catch(() => null);
		if (blob?.size && blob.type === format) return blob;
	}
	return new Promise<Blob>((resolve, reject) => {
		canvas.toBlob(
			(blob) => {
				if (!blob?.size)
					reject(new Error("Reduce the image dimensions and try again."));
				else if (blob.type !== format)
					reject(new Error("Choose a format supported by your browser."));
				else resolve(blob);
			},
			format,
			quality === undefined ? undefined : quality / 100,
		);
	});
}
