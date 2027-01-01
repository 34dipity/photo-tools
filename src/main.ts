import { zipSync } from "fflate";
import { encodeCanvas, fit, limit } from "./encoding.ts";
import { arrangePhotos, finishPhotos } from "./layout.ts";
import { profiles } from "./profiles.ts";

function element(id: string) {
	const node = document.getElementById(id);
	if (!node) throw new Error(`Missing control: ${id}`);
	return node;
}

const picker = document.querySelector("input");
if (!picker) throw new Error("Missing file input");
for (const id of ["choose", "add"]) element(id).onclick = () => picker.click();

type Photo = { turns: number; name: string; image: HTMLImageElement };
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

let spacing = "auto";
let autoColumns = true;
const automatic = element("automatic");
automatic.onclick = () => {
	autoColumns = !autoColumns;
	if (autoColumns) set("columns", "2");
	render();
};
const frames = form.querySelectorAll<HTMLButtonElement>(".frames button");
for (const button of frames)
	button.onclick = () => {
		spacing = spacing === button.value ? "custom" : button.value;
		if (spacing !== "custom") {
			set("gap", "0");
			set("border", "0");
		}
		render();
	};

form.oninput = (event) => {
	const field = event.target;
	if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) {
		if (field.name === "columns") autoColumns = false;
		if (field.name === "layout" && field.value === "rows" && autoColumns)
			set("columns", "2");
		if (field.name === "gap" || field.name === "border") spacing = "custom";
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
form.onreset = () => {
	autoColumns = true;
	spacing = "auto";
	invalidate();
	setTimeout(render, 0);
};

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
	const field = form.elements.namedItem(name);
	if (field instanceof HTMLInputElement && field.disabled)
		return Number(field.defaultValue);
	return Number(value(name));
}

function paint(items: Photo[]) {
	const sizes = items.map(({ image, turns }) => {
		const { naturalWidth: w, naturalHeight: h } = image;
		return turns % 2 ? { width: h, height: w } : { width: w, height: h };
	});
	const plan = arrangePhotos(sizes, {
		layout: value("layout"),
		spacing,
		width: number("width"),
		height: number("height"),
		gap: number("gap"),
		border: number("border"),
		columns:
			autoColumns && value("layout") === "grid" ? undefined : number("columns"),
		cellRatio: number("ratio") || undefined,
		aspect: number("aspect"),
	});
	if (autoColumns && value("layout") === "grid")
		set("columns", String(plan.columns));
	if (spacing !== "custom" && items[0] === photos[0]) {
		set("gap", String(plan.gap));
		set("border", String(plan.border));
	}
	const canvas = document.createElement("canvas");
	canvas.width = plan.width;
	canvas.height = plan.height;
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Canvas unavailable.");
	ctx.fillStyle = value("paper");
	ctx.fillRect(0, 0, plan.width, plan.height);
	plan.tiles.forEach(({ x, y, width, height }, i) => {
		const { image, turns } = items[i];
		const { width: w, height: h } = sizes[i];
		const scale = value("fit") === "cover" ? Math.max : Math.min;
		const k = scale(width / w, height / h);
		const grid = value("layout") === "grid";
		const dw = grid ? w * k : width;
		const dh = grid ? h * k : height;
		ctx.save();
		ctx.beginPath();
		ctx.rect(x, y, width, height);
		ctx.clip();
		ctx.translate(x + width / 2, y + height / 2);
		ctx.rotate((turns * Math.PI) / 2);
		const [a, b] = turns % 2 ? [dh, dw] : [dw, dh];
		ctx.drawImage(image, -a / 2, -b / 2, a, b);
		ctx.restore();
	});
	const radius = number("radius"),
		keyline = number("keyline");
	if (radius || keyline) {
		const pixels = ctx.getImageData(0, 0, plan.width, plan.height);
		finishPhotos(pixels.data, plan, sizes, {
			radius,
			keyline,
			paper: value("paper"),
			layout: value("layout"),
			crop: value("fit") === "cover",
		});
		ctx.putImageData(pixels, 0, 0);
	}
	return canvas;
}

let revision = 0;
let pending: File[] | undefined;
let queue = Promise.resolve();
function invalidate() {
	const preview = element("preview");
	const download = element("download");
	if (
		!(
			preview instanceof HTMLImageElement &&
			download instanceof HTMLAnchorElement
		)
	)
		throw Error("Missing export controls.");
	URL.revokeObjectURL(download.href);
	URL.revokeObjectURL(preview.src);
	download.removeAttribute("href");
	preview.removeAttribute("src");
	download.hidden = preview.hidden = true;
	return { preview, download, current: ++revision };
}
function render() {
	const { preview, download, current } = invalidate();
	const layout = value("layout");
	automatic.hidden = layout !== "grid";
	automatic.setAttribute("aria-pressed", String(autoColumns));
	for (const button of frames)
		button.setAttribute("aria-pressed", String(button.value === spacing));
	element("manual").hidden = spacing !== "custom";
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
	const status = element("result");
	for (const output of document.querySelectorAll(".photo small"))
		output.textContent = "";
	element("empty").hidden = !!photos.length;
	element("add").hidden = !photos.length;
	if (pending) {
		status.textContent = `Reading photos… ${pending.length} remaining`;
		return;
	}
	if (!photos.length) {
		status.textContent = "";
		return;
	}
	status.textContent = "Preparing preview…";
	queue = queue.then(() => update());
	async function update() {
		if (current !== revision) return;
		await prepare(current, layout, preview, download, status);
	}
}
async function prepare(
	current: number,
	layout: string,
	preview: HTMLImageElement,
	download: HTMLAnchorElement,
	status: HTMLElement,
) {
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
					bytes: limit(value("limit"), number("unit")),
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
				if (current !== revision) return;
				const detail = photo.image.parentElement?.querySelector("small");
				if (detail)
					detail.textContent = `${encoded.width} × ${encoded.height} px · ${encoded.blob.size.toLocaleString("en")} bytes`;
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
		const caption =
			form.querySelector("input:checked")?.parentElement?.textContent;
		preview.alt = batch
			? `First photo: ${photos[0].name}`
			: `${caption} layout: ${photos.map((photo) => photo.name).join(", ")}`;
		download.lastChild?.replaceWith(
			batch ? "Download ZIP" : `Download ${extension.toUpperCase()}`,
		);
		preview.src = URL.createObjectURL(blob);
		if (!batch) download.href = preview.src;
		preview.hidden = download.hidden = false;
	} catch (error) {
		if (current === revision)
			status.textContent =
				error instanceof Error ? error.message : String(error);
	}
}

function action(title: string, path: string, run: () => void) {
	const button = document.createElement("button");
	button.type = "button";
	button.title = title;
	button.setAttribute("aria-label", title);
	const ns = "http://www.w3.org/2000/svg";
	const icon = document.createElementNS(ns, "svg");
	icon.setAttribute("viewBox", "0 0 24 24");
	icon.setAttribute("aria-hidden", "true");
	const line = document.createElementNS(ns, "path");
	line.setAttribute("d", path);
	icon.append(line);
	button.append(icon);
	button.onclick = run;
	return button;
}

function refresh(focus?: number) {
	const list = element("photos");
	list.replaceChildren();
	if (photos.length || pending) {
		const bar = document.createElement("div");
		bar.className = "bar";
		const title = document.createElement("h2");
		title.textContent = `Photos (${photos.length})`;
		const clear = action(
			"Clear photos",
			"M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15",
			() => {
				for (const photo of photos) URL.revokeObjectURL(photo.image.src);
				pending = undefined;
				element("errors").textContent = "";
				photos.length = 0;
				refresh(0);
			},
		);
		clear.append("Clear photos");
		bar.append(title, clear);
		list.append(bar);
	}
	for (const [i, photo] of photos.entries()) {
		const { name, image } = photo;
		const row = document.createElement("div");
		row.className = "photo";
		const label = document.createElement("span");
		label.textContent = name;
		label.append(document.createElement("small"));
		image.alt = "";
		function move(to: number) {
			photos.splice(i, 1);
			photos.splice(to, 0, photo);
			refresh(to);
		}
		const up = action(`Move ${name} earlier`, "M12 21V3m-7 7 7-7 7 7", () =>
			move(i - 1),
		);
		const down = action(`Move ${name} later`, "M12 3v18m-7-7 7 7 7-7", () =>
			move(i + 1),
		);
		up.disabled = i === 0;
		down.disabled = i === photos.length - 1;
		const remove = action(`Remove ${name}`, "M5 5l14 14M19 5 5 19", () => {
			URL.revokeObjectURL(image.src);
			photos.splice(i, 1);
			refresh(Math.min(i, photos.length - 1));
		});
		const rotate = action(
			`Rotate ${name} clockwise`,
			"M20 4v7h-7M19 9a8 8 0 1 0 0 7",
			() => {
				photo.turns = (photo.turns + 1) % 4;
				image.dataset.turns = String(photo.turns);
				render();
			},
		);
		row.append(image, label, up, down, rotate, remove);
		list.append(row);
		if (focus === i)
			(up.disabled ? (down.disabled ? remove : down) : up).focus();
	}
	render();
	if (!photos.length && !pending) element("choose").focus();
}

async function add(files: File[]) {
	if (!files.length) return;
	if (pending) {
		pending.push(...files);
		return;
	}
	const errors = element("errors");
	errors.textContent = "";
	pending = files;
	refresh();
	while (files.length) {
		const file = files[0];
		const image = new Image();
		image.src = URL.createObjectURL(file);
		try {
			await image.decode();
			if (pending !== files) {
				URL.revokeObjectURL(image.src);
				return;
			}
			photos.push({ turns: 0, image, name: file.name });
		} catch {
			URL.revokeObjectURL(image.src);
			if (pending !== files) return;
			errors.textContent += `Cannot open ${file.name}. Try a JPEG or PNG file. `;
		}
		files.shift();
		element("result").textContent = `Reading photos… ${files.length} remaining`;
	}
	pending = undefined;
	refresh();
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
