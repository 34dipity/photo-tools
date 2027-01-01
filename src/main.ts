import { zipSync } from "fflate";
import { encodeCanvas, fit } from "./encoding.ts";
import { arrange } from "./layout.ts";

function element(id: string) {
	const node = document.getElementById(id);
	if (!node) throw new Error(`Missing control: ${id}`);
	return node;
}

const picker = document.querySelector("input");
if (!picker) throw new Error("Missing file input");
for (const id of ["choose", "add"]) element(id).onclick = () => picker.click();

type Photo = { name: string; image: HTMLImageElement };
const photos: Photo[] = [];

const form = document.forms[0];
for (const select of form.querySelectorAll("select")) {
	const label = select.labels[0];
	const name = select.previousSibling?.textContent?.trim();
	if (label && name) select.setAttribute("aria-label", name);
}
function set(name: string, v: string) {
	const field = form.elements.namedItem(name);
	if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement)
		field.value = v;
}
const profiles = new Map([
	["blog", [1600, 1000, 90]],
	["compact", [960, 250, 82]],
	["wide", [2400, 2000, 92]],
	["social", [2048, 1000, 85]],
]);
form.oninput = (event) => {
	const field = event.target;
	if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) {
		if (field.name === "preset") {
			const profile = profiles.get(field.value);
			if (profile) {
				const [side, kb, q] = profile;
				set("width", String(side));
				set("height", String(side));
				set("unit", "1000");
				set("limit", String(kb));
				set("quality", String(q));
				set("format", "jpeg");
			}
		} else if (
			field.closest("fieldset") === form.querySelector("fieldset:last-of-type")
		)
			set("preset", "custom");
	}
	render();
};
form.onsubmit = (event) => event.preventDefault();
form.onreset = () => setTimeout(render, 0);

function value(name: string) {
	const field = form.elements.namedItem(name);
	if (
		field instanceof HTMLInputElement ||
		field instanceof HTMLSelectElement ||
		field instanceof RadioNodeList
	)
		return field.value;
	throw new Error(`Missing setting: ${name}`);
}
function number(name: string) {
	return Number(value(name));
}

function paint(items: Photo[]) {
	const plan = arrange(
		items.map(({ image }) => image.naturalWidth / image.naturalHeight),
		{
			layout: value("layout"),
			width: number("width"),
			height: number("height"),
			gap: number("gap"),
			border: number("border"),
			columns: number("columns"),
			cellRatio: number("ratio"),
		},
	);
	const canvas = document.createElement("canvas");
	canvas.width = plan.width;
	canvas.height = plan.height;
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Canvas unavailable.");
	ctx.fillStyle = value("paper");
	ctx.fillRect(0, 0, plan.width, plan.height);
	plan.tiles.forEach(({ x, y, width, height }, i) => {
		const { image } = items[i];
		if (value("layout") !== "grid") {
			ctx.drawImage(image, x, y, width, height);
			return;
		}
		const scale = value("fit") === "cover" ? Math.max : Math.min;
		const k = scale(width / image.naturalWidth, height / image.naturalHeight);
		const w = image.naturalWidth * k;
		const h = image.naturalHeight * k;
		ctx.save();
		ctx.beginPath();
		ctx.rect(x, y, width, height);
		ctx.clip();
		ctx.drawImage(image, x + (width - w) / 2, y + (height - h) / 2, w, h);
		ctx.restore();
	});
	return canvas;
}

let revision = 0;
async function render() {
	const current = ++revision;
	const layout = value("layout");
	for (const [name, visible] of Object.entries({
		columns: layout === "grid" || layout === "rows",
		gap: layout !== "batch",
		ratio: layout === "grid",
		fit: layout === "grid",
		quality: value("format") !== "png",
	})) {
		element(`${name}Field`).hidden = !visible;
		const field = form.elements.namedItem(name);
		if (field instanceof HTMLInputElement) field.disabled = !visible;
	}
	const preview = element("preview");
	const download = element("download");
	if (
		!(
			preview instanceof HTMLImageElement &&
			download instanceof HTMLAnchorElement
		)
	)
		return;
	const status = element("result");
	URL.revokeObjectURL(download.href);
	URL.revokeObjectURL(preview.src);
	download.removeAttribute("href");
	download.hidden = preview.hidden = true;
	element("empty").hidden = !!photos.length;
	element("add").hidden = !photos.length;
	if (!photos.length) {
		status.textContent = "";
		return;
	}
	status.textContent = "Preparing preview…";
	try {
		if (!form.checkValidity()) {
			const invalid = form.querySelector("input:invalid");
			if (invalid instanceof HTMLInputElement)
				status.textContent = `${invalid.labels?.[0].textContent} — ${invalid.validationMessage}`;
			return;
		}
		const format = value("format");
		const mime = `image/${format}`;
		const encode = (items: Photo[]) => {
			const canvas = paint(items);
			return fit(
				{
					width: canvas.width,
					height: canvas.height,
					quality: format === "png" ? undefined : number("quality"),
					bytes: Math.floor(number("limit") * number("unit")),
				},
				async (w, h, q) => {
					if (current !== revision) throw new Error("Settings changed.");
					if (w === canvas.width && h === canvas.height)
						return encodeCanvas(canvas, mime, q);
					const scaled = document.createElement("canvas");
					scaled.width = w;
					scaled.height = h;
					const ctx = scaled.getContext("2d");
					if (!ctx) throw new Error("Canvas unavailable.");
					ctx.imageSmoothingQuality = "high";
					ctx.drawImage(canvas, 0, 0, w, h);
					return encodeCanvas(scaled, mime, q);
				},
			);
		};
		const extension = format === "jpeg" ? "jpg" : format;
		const batch = layout === "batch";
		const result = await encode(batch ? [photos[0]] : photos);
		if (current !== revision) return;
		const { width, height, blob } = result;
		if (batch) {
			const files: Record<string, Uint8Array> = {};
			for (const [i, photo] of photos.entries()) {
				status.textContent = `Preparing photo ${i + 1} of ${photos.length}…`;
				const encoded = i ? await encode([photo]) : result;
				const stem = photo.name
					.replace(/\.[^.]+$/, "")
					.replace(/[^\p{L}\p{N} _-]/gu, "_");
				files[`${i + 1}-${stem}.${extension}`] = new Uint8Array(
					await encoded.blob.arrayBuffer(),
				);
				if (current !== revision) return;
			}
			const archive = new Blob([new Uint8Array(zipSync(files, { level: 0 }))], {
				type: "application/zip",
			});
			download.href = URL.createObjectURL(archive);
			download.download = "photos.zip";
			status.textContent = `${photos.length} files · First photo shown`;
		} else {
			download.download = `collage.${extension}`;
			status.textContent = `${width} × ${height} px · ${blob.size.toLocaleString("en")} bytes`;
		}
		preview.src = URL.createObjectURL(blob);
		if (!batch) download.href = preview.src;
		preview.hidden = download.hidden = false;
	} catch (error) {
		if (current === revision)
			status.textContent =
				error instanceof Error ? error.message : String(error);
	}
}

async function add(files: File[]) {
	const errors = element("errors");
	errors.textContent = "";
	for (const file of files) {
		const image = new Image();
		image.src = URL.createObjectURL(file);
		try {
			await image.decode();
			photos.push({ image, name: file.name });
		} catch {
			URL.revokeObjectURL(image.src);
			errors.textContent += `Cannot open ${file.name}. Try a JPEG or PNG file. `;
		}
	}
	if (photos.length) render();
}

picker.onchange = () => {
	if (picker.files) void add([...picker.files]);
	picker.value = "";
};
document.ondragover = (event) => event.preventDefault();
document.ondrop = (event) => {
	event.preventDefault();
	if (event.dataTransfer) void add([...event.dataTransfer.files]);
};
