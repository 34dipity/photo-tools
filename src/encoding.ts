import type { Size } from "./layout.ts";

type Limits = Size & { quality?: number; bytes: number };
type Encode = (
	width: number,
	height: number,
	quality?: number,
) => Promise<Blob>;

export async function fit(spec: Limits, encode: Encode) {
	const { quality, bytes } = spec;
	const longest = Math.max(spec.width, spec.height);
	let side = longest;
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
		}
		if (side === 1) break;
		side = Math.max(1, Math.floor(side * 0.94 * Math.sqrt(bytes / blob.size)));
	}
	throw new RangeError("Increase the file size limit or try another format.");
}

export function encodeCanvas(
	canvas: HTMLCanvasElement,
	format: string,
	quality?: number,
) {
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
