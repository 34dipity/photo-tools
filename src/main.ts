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

function render() {
	const preview = element("preview");
	if (!(preview instanceof HTMLImageElement)) return;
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
	preview.src = canvas.toDataURL();
	preview.hidden = false;
	element("empty").hidden = true;
	element("add").hidden = false;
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
