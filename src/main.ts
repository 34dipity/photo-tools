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
form.oninput = () => render();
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

function paint() {
	const plan = arrange(
		photos.map(({ image }) => image.naturalWidth / image.naturalHeight),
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
		ctx.drawImage(photos[i].image, x, y, width, height);
	});
	return canvas;
}

let revision = 0;
async function render() {
	const current = ++revision;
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
		const canvas = paint();
		const result = await fit(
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
		if (current !== revision) return;
		const { width, height, blob } = result;
		download.href = preview.src = URL.createObjectURL(blob);
		download.download = `collage.${format === "jpeg" ? "jpg" : format}`;
		preview.hidden = download.hidden = false;
		status.textContent = `${width} × ${height} px · ${blob.size.toLocaleString("en")} bytes`;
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
