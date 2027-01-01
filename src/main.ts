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

function paint() {
	const plan = arrange(
		photos.map(({ image }) => image.naturalWidth / image.naturalHeight),
		{ layout: "auto", width: 1600, height: 1600, gap: 12, border: 0 },
	);
	const canvas = document.createElement("canvas");
	canvas.width = plan.width;
	canvas.height = plan.height;
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Canvas unavailable.");
	ctx.fillStyle = "white";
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
		const canvas = paint();
		const result = await fit(
			{
				width: canvas.width,
				height: canvas.height,
				quality: 90,
				bytes: 1000000,
			},
			async (w, h, q) => {
				if (current !== revision) throw new Error("Settings changed.");
				if (w === canvas.width && h === canvas.height)
					return encodeCanvas(canvas, "image/jpeg", q);
				const scaled = document.createElement("canvas");
				scaled.width = w;
				scaled.height = h;
				const ctx = scaled.getContext("2d");
				if (!ctx) throw new Error("Canvas unavailable.");
				ctx.imageSmoothingQuality = "high";
				ctx.drawImage(canvas, 0, 0, w, h);
				return encodeCanvas(scaled, "image/jpeg", q);
			},
		);
		if (current !== revision) return;
		const { width, height, blob } = result;
		download.href = preview.src = URL.createObjectURL(blob);
		download.download = "collage.jpg";
		preview.hidden = download.hidden = false;
		status.textContent = `${width} × ${height} px · ${blob.size.toLocaleString("en")} bytes`;
	} catch (error) {
		if (current === revision) status.textContent = String(error);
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
