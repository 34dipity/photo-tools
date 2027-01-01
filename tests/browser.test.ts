import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { chromium, type Page } from "playwright";

async function visit(run: (page: Page) => Promise<void>) {
	const url = new URL("../index.html", import.meta.url);
	assert.ok(existsSync(url), "Open the editor from disk");
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage({ offline: true });
		const errors: string[] = [];
		page.on("pageerror", (error) => errors.push(error.message));
		page.setDefaultTimeout(3000);
		await page.goto(url.href);
		await run(page);
		assert.deepEqual(errors, []);
	} finally {
		await browser.close();
	}
}
test("startOffline", async () => {
	await visit(async (page) => {
		assert.equal(
			await page.getByRole("heading", { level: 1 }).textContent(),
			"Arrange photos",
		);
		assert.equal(await page.locator("input[type=file][multiple]").count(), 1);
		assert.equal(
			await page.getByRole("button", { name: "Choose photos" }).count(),
			1,
		);
		assert.equal(await page.locator("a[download]:visible").count(), 0);
	});
});

async function selectPhotos(page: Page) {
	const pictures = await page.evaluate(() =>
		[0.5, 1.5, 1.5].map((ratio, i) => {
			const c = document.createElement("canvas");
			c.width = ratio * 600;
			c.height = 600;
			const brush = c.getContext("2d");
			if (!brush) throw Error("No canvas");
			brush.fillStyle = ["red", "blue", "green"][i];
			brush.fillRect(0, 0, c.width, c.height);
			return c.toDataURL().split(",")[1];
		}),
	);
	await page.locator("input[type=file]").setInputFiles(
		pictures.map((s, i) => ({
			name: `${i}.png`,
			mimeType: "image/png",
			buffer: Buffer.from(s, "base64"),
		})),
	);
}
test("previewSelection", async () => {
	await visit(async (page) => {
		await selectPhotos(page);
		await page
			.locator("#preview")
			.waitFor()
			.catch(() => {});
		assert.equal(await page.locator("#preview").isVisible(), true);
		const size = await page
			.locator("img#preview")
			.evaluate((img: HTMLImageElement) => [
				img.naturalWidth,
				img.naturalHeight,
			]);
		assert.ok(size[0] > 0 && size[0] <= 1600 && size[1] <= 1600);
	});
});

test("savePreview", async () => {
	await visit(async (page) => {
		await selectPhotos(page);
		await page.locator("#preview").waitFor();
		const download = page.locator("#download");
		assert.equal(await download.isVisible(), true);
		const preview = await page.locator("#preview").getAttribute("src");
		assert.equal(await download.getAttribute("href"), preview);
		const saved = page.waitForEvent("download");
		await download.click();
		const file = await saved;
		assert.match(file.suggestedFilename(), /\.jpg$/);
		const fs = await import("node:fs/promises");
		const bytes = await fs.readFile(await file.path());
		assert.equal(bytes.readUInt16BE(), 65496);
		assert.ok(bytes.length <= 1000000);
	});
});

test("layoutChoices", async () => {
	await visit(async (page) => {
		assert.equal(await page.getByRole("radio").count(), 8);
		assert.equal(await page.getByLabel("Max width").inputValue(), "1600");
		assert.equal(await page.getByLabel("Max height").inputValue(), "1600");
		assert.equal(await page.getByLabel("Max file size").inputValue(), "1000");
	});
});

test("respectSettings", async () => {
	await visit(async (page) => {
		await selectPhotos(page);
		const link = page.locator("#download");
		await link.waitFor();
		await page.getByLabel("Max width").fill("311");
		await page.getByLabel("Max height").fill("193");
		await page.getByLabel("Format").selectOption("png");
		await link.waitFor();
		assert.equal(await link.getAttribute("download"), "collage.png");
		const dimensions = await page
			.locator("#preview")
			.evaluate(async (img: HTMLImageElement) => {
				await img.decode();
				return [img.naturalWidth, img.naturalHeight];
			});
		assert.ok(dimensions[0] <= 311 && dimensions[1] <= 193);
		await page.getByLabel("Max file size").fill("0.001");
		assert.equal(await link.isVisible(), false);
		await page.getByText(/Increase the file size/).waitFor();
		await page.getByLabel("Max width").fill("");
		assert.equal(await link.isVisible(), false);
		await page.getByRole("button", { name: "Reset settings" }).click();
		await link.waitFor();
		assert.equal(await link.getAttribute("download"), "collage.jpg");
	});
});

test("gridFit", async () => {
	await visit(async (page) => {
		await page.getByLabel("Preset").selectOption("compact");
		assert.equal(await page.getByLabel("Max width").inputValue(), "960");
		await page.getByText("Grid", { exact: true }).click();
		await page.getByLabel("Columns").fill("2");
		await selectPhotos(page);
		const pixel = async () => {
			await page.locator("#download").waitFor();
			return await page
				.locator("#preview")
				.evaluate(async (img: HTMLImageElement) => {
					await img.decode();
					const c = document.createElement("canvas");
					const ctx = c.getContext("2d");
					if (!ctx) throw Error("No canvas");
					ctx.drawImage(img, 0, 0);
					return ctx.getImageData(10, 10, 1, 1).data[1];
				});
		};
		assert.ok((await pixel()) > 240);
		await page.getByLabel("Fit", { exact: true }).selectOption("cover");
		assert.ok((await pixel()) < 10);
	});
});

test("batchFiles", async () => {
	await visit(async (page) => {
		await page.getByText("Batch", { exact: true }).click();
		await page.getByLabel("Max file size").fill("5");
		await selectPhotos(page);
		const link = page.locator("#download");
		await link.waitFor();
		assert.equal(await link.getAttribute("download"), "photos.zip");
		const saved = page.waitForEvent("download");
		await link.click();
		const fs = await import("node:fs/promises");
		const { unzipSync } = await import("fflate");
		const entries = unzipSync(await fs.readFile(await (await saved).path()));
		assert.equal(Object.keys(entries).length, 3);
		for (const bytes of Object.values(entries)) {
			assert.ok(bytes.length <= 5000);
			assert.equal(bytes[0], 255);
		}
	});
});

test("photoOrder", async () => {
	await visit(async (page) => {
		await selectPhotos(page);
		await page.locator("#download").waitFor();
		const list = page.locator("#photos");
		assert.equal(await list.locator("img").count(), 3);
		await page
			.getByRole("button", { name: "Move 1.png earlier" })
			.press("Enter");
		assert.match((await list.textContent()) ?? "", /1.png.*0.png/);
		await page.getByRole("button", { name: "Remove 1.png" }).click();
		assert.equal(await list.locator("img").count(), 2);
		await page.getByRole("button", { name: "Remove 2.png" }).click();
		await page.getByRole("button", { name: "Remove 0.png" }).click();
		assert.equal(await page.locator("#download").isVisible(), false);
		assert.ok(await page.locator("#choose").isVisible());
	});
});

test("rotatePhoto", async () => {
	await visit(async (page) => {
		await selectPhotos(page);
		await page.getByRole("button", { name: "Remove 2.png" }).click();
		await page.getByRole("button", { name: "Remove 1.png" }).click();
		const rotate = page.getByRole("button", { name: "Rotate 0.png" });
		assert.equal(await rotate.count(), 1);
		await rotate.click();
		await page.locator("#download").waitFor();
		const size = await page
			.locator("#preview")
			.evaluate(async (img: HTMLImageElement) => {
				await img.decode();
				return [img.naturalWidth, img.naturalHeight];
			});
		assert.deepEqual(size, [600, 300]);
	});
});

test("responsiveControls", async () => {
	await visit(async (page) => {
		const targets =
			"button:visible,select:visible,input:visible,a[download]:visible";
		for (const width of [1440, 810, 320]) {
			await page.setViewportSize({ width, height: 850 });
			assert.equal(
				await page.evaluate(() => document.body.scrollWidth <= innerWidth),
				true,
			);
			const sizes = await page.locator(targets).evaluateAll((nodes) =>
				nodes.map((node) => {
					const rect = node.getBoundingClientRect();
					return Math.min(rect.width, rect.height);
				}),
			);
			assert.ok(Math.min(...sizes) >= 48);
		}
		await page.keyboard.press("Tab");
		assert.equal(
			await page.evaluate(() => document.activeElement?.id),
			"choose",
		);
		await page.keyboard.press("Tab");
		await page.keyboard.press("ArrowRight");
		assert.equal(
			await page.locator(":checked[type=radio]").inputValue(),
			"row",
		);
	});
});

test("canvasShape", async () => {
	await visit(async (page) => {
		const shape = page.getByLabel("Canvas shape");
		assert.equal(await shape.count(), 1);
		await shape.selectOption({ label: "16:9" });
		await selectPhotos(page);
		await page.locator("#download").waitFor();
		assert.match(
			(await page.locator("#result").textContent()) ?? "",
			/1600 × 900/,
		);
		await shape.selectOption({ label: "Square" });
		await page.locator("#download").waitFor();
		assert.match(
			(await page.locator("#result").textContent()) ?? "",
			/1600 × 1600/,
		);
	});
});

test("cancelPendingImport", async () => {
	await visit(async (page) => {
		await selectPhotos(page);
		const link = page.locator("#download");
		await link.waitFor();
		await page.evaluate(() => {
			const decode = HTMLImageElement.prototype.decode;
			HTMLImageElement.prototype.decode = async function () {
				await new Promise<void>((resolve) =>
					window.addEventListener("resume", () => resolve(), { once: true }),
				);
				await decode.call(this);
			};
		});
		await selectPhotos(page);
		assert.equal(await link.isVisible(), false);
		await page.getByRole("button", { name: "Clear photos" }).click();
		await page.evaluate(() => window.dispatchEvent(new Event("resume")));
		await page.locator("#choose").waitFor();
		assert.equal(await page.locator(".photo").count(), 0);
	});
});

test("loadedWorkspace", async () => {
	await visit(async (page) => {
		await selectPhotos(page);
		await page.locator("#download").waitFor();
		for (const width of [1440, 320, 800]) {
			await page.setViewportSize({ width, height: 900 });
			if (process.env.CAPTURE)
				await page.screenshot({
					path: `${process.env.CAPTURE}/photos-${width}.png`,
					fullPage: true,
				});
			assert.equal(
				await page.evaluate(
					() => document.documentElement.scrollWidth <= innerWidth,
				),
				true,
			);
		}
		await page.evaluate(() => {
			document.documentElement.style.fontSize = "200%";
			document.body.style.lineHeight = "1.5";
			document.body.style.letterSpacing = "0.12em";
			document.body.style.wordSpacing = "0.16em";
			for (const p of document.querySelectorAll("p"))
				p.style.marginBottom = "2em";
		});
		assert.ok(
			await page.evaluate(
				() => document.documentElement.scrollWidth <= innerWidth,
			),
		);
		assert.match(
			(await page.locator("#preview").getAttribute("alt")) ?? "",
			/0\.png/,
		);
	});
});

test("ignoreHiddenFields", async () => {
	await visit(async (page) => {
		await selectPhotos(page);
		const link = page.locator("#download");
		await link.waitFor();
		await page.getByText("Grid", { exact: true }).click();
		await page.getByLabel("Columns").fill("");
		assert.ok(await link.isHidden());
		await page.getByText("Auto", { exact: true }).click();
		await page.waitForFunction(
			() =>
				!document
					.querySelector("#result")
					?.textContent?.startsWith("Preparing"),
		);
		assert.ok(
			await link.isVisible(),
			(await page.locator("#result").textContent()) ?? "",
		);
		await page.getByText("Grid", { exact: true }).click();
		assert.ok(await link.isHidden());
		await page.getByLabel("Columns").fill("2");
		await page.getByLabel("Gap").fill("-1");
		await page.getByText("Batch", { exact: true }).click();
		await link.waitFor();
		assert.equal(await link.getAttribute("download"), "photos.zip");
	});
});

test("resetInvalidatesPreview", async () => {
	await visit(async (page) => {
		await selectPhotos(page);
		const link = page.locator("#download");
		await link.waitFor();
		await page.getByLabel("Format").selectOption("png");
		await link.waitFor();
		const stale = await page.evaluate(() => {
			const form = document.forms[0];
			HTMLFormElement.prototype.reset.call(form);
			return document.querySelector("#download")?.hasAttribute("href");
		});
		assert.equal(stale, false);
		await link.waitFor();
		assert.equal(await link.getAttribute("download"), "collage.jpg");
		const peak = await page.evaluate(async () => {
			Object.defineProperty(window, "Worker", { value: undefined });
			const original = HTMLCanvasElement.prototype.toBlob;
			let active = 0,
				highest = 0;
			HTMLCanvasElement.prototype.toBlob = function (cb, type, q) {
				highest = Math.max(highest, ++active);
				original.call(
					this,
					(blob) => {
						--active;
						cb(blob);
					},
					type,
					q,
				);
			};
			const field = document.querySelector<HTMLInputElement>("[name=width]");
			if (!field) throw Error("Missing width");
			for (const w of [800, 900, 600, 480]) {
				field.value = String(w);
				field.dispatchEvent(new Event("input", { bubbles: true }));
				await new Promise((resolve) => setTimeout(resolve, 0));
			}
			for (
				let i = 0;
				i < 200 && !document.querySelector("#download[href]");
				i++
			)
				await new Promise((resolve) => setTimeout(resolve, 10));
			return highest;
		});
		assert.equal(peak, 1);
		await link.waitFor();
		const width = await page
			.locator("#preview")
			.evaluate(async (img: HTMLImageElement) => {
				await img.decode();
				return img.naturalWidth;
			});
		assert.ok(width <= 480);
	});
});

test("frameControls", async () => {
	await visit(async (page) => {
		const gallery = page.getByRole("button", { name: "Gallery", exact: true });
		assert.equal(await gallery.count(), 1);
		await page.getByText("Grid", { exact: true }).click();
		await page.getByLabel("Max width").fill("800");
		await page.getByLabel("Max height").fill("800");
		await selectPhotos(page);
		const save = page.locator("#download");
		const border = page.getByLabel("Border (px)");
		const gap = page.getByLabel("Gap (px)");
		await save.waitFor();
		assert.equal(await border.inputValue(), "8");
		await gallery.click();
		await save.waitFor();
		assert.equal(await gap.inputValue(), "12");
		assert.equal(await border.inputValue(), "32");
		assert.equal(await gallery.getAttribute("aria-pressed"), "true");
		await gap.fill("7");
		await save.waitFor();
		assert.equal(await gallery.getAttribute("aria-pressed"), "false");
		assert.equal(await border.inputValue(), "32");
		await border.fill("");
		await page.getByRole("button", { name: "Flush" }).click();
		await save.waitFor();
		assert.equal(await gap.inputValue(), "0");
		assert.equal(await border.inputValue(), "0");
		await page.getByRole("button", { name: "Reset settings" }).click();
		await save.waitFor();
		assert.equal(
			await page
				.getByRole("button", { name: "Balanced" })
				.getAttribute("aria-pressed"),
			"true",
		);
	});
});

test("editorColumns", async () => {
	await visit(async (page) => {
		await page.getByText("Grid", { exact: true }).click();
		const auto = page.getByRole("button", { name: "Auto columns" });
		assert.equal(await auto.count(), 1);
		const width = page.getByLabel("Max width");
		const height = page.getByLabel("Max height");
		await width.fill("900");
		await height.fill("300");
		await selectPhotos(page);
		const link = page.locator("#download");
		const columns = page.getByLabel("Columns", { exact: true });
		await link.waitFor();
		assert.equal(await columns.inputValue(), "3");
		await columns.fill("2");
		await link.waitFor();
		assert.equal(await auto.getAttribute("aria-pressed"), "false");
		await width.fill("300");
		await height.fill("900");
		await link.waitFor();
		assert.equal(await columns.inputValue(), "2");
		await auto.click();
		await link.waitFor();
		assert.equal(await columns.inputValue(), "1");
		await page.getByRole("button", { name: "Remove 0.png" }).click();
		await link.waitFor();
		const ratio = await page
			.locator("#preview")
			.evaluate(async (img: HTMLImageElement) => {
				await img.decode();
				return img.naturalWidth / img.naturalHeight;
			});
		assert.ok(Math.abs(ratio - 0.75) < 0.02);
	});
});

test("stableWorkspace", async () => {
	await visit(async (page) => {
		await page.setViewportSize({ width: 1440, height: 900 });
		await selectPhotos(page);
		const link = page.locator("#download");
		await link.waitFor();
		const top = async () => Math.round((await link.boundingBox())?.y ?? 0);
		const first = await top();
		assert.ok(first > 0 && first < 840);
		for (const name of ["Row", "Stack", "Lead left", "Lead top"]) {
			await page.getByText(name, { exact: true }).click();
			await link.waitFor();
			assert.equal(await top(), first, name);
		}
		for (const width of [800, 390, 320]) {
			await page.setViewportSize({ width, height: 780 });
			const locations = await page.evaluate(() =>
				["#stage", "#download", "#options", "#photos"].map(
					(id) => document.querySelector(id)?.getBoundingClientRect().y ?? 0,
				),
			);
			assert.deepEqual(
				locations,
				[...locations].sort((a, b) => a - b),
			);
			const tiles = await page
				.locator(".layouts label")
				.evaluateAll((nodes) =>
					nodes.map((n) => n.getBoundingClientRect().top),
				);
			assert.ok([2, 4].includes(new Set(tiles).size));
		}
	});
});

test("previewEdges", async () => {
	await visit(async (page) => {
		const radius = page.getByLabel("Corner radius");
		assert.equal(await radius.count(), 1);
		await page.getByLabel("Format").selectOption("png");
		await radius.fill("24");
		await page.getByLabel("Keyline").fill("2");
		await page.getByLabel("Background").selectOption("Black");
		await selectPhotos(page);
		for (const i of [2, 1])
			await page.getByRole("button", { name: `Remove ${i}.png` }).click();
		await page.locator("#download").waitFor();
		const pixels = await page
			.locator("#preview")
			.evaluate(async (img: HTMLImageElement) => {
				await img.decode();
				const c = document.createElement("canvas");
				const ctx = c.getContext("2d");
				if (!ctx) throw Error("Canvas unavailable");
				ctx.drawImage(img, 0, 0);
				return [
					[0, 0],
					[100, 0],
					[100, 1],
					[100, 2],
				].map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data]);
			});
		assert.deepEqual(pixels, [
			[0, 0, 0, 255],
			[255, 255, 255, 255],
			[255, 255, 255, 255],
			[255, 0, 0, 255],
		]);
		await radius.fill("513");
		assert.ok(await page.locator("#download").isHidden());
	});
});

test("mobileNavigation", async () => {
	await visit(async (page) => {
		await page.setViewportSize({ width: 320, height: 780 });
		if (process.env.CAPTURE)
			await page.screenshot({ path: `${process.env.CAPTURE}/start.png` });
		await selectPhotos(page);
		await page.locator("#download").waitFor();
		const stage = await page.locator("#stage").boundingBox();
		assert.ok(stage && stage.height <= 320 && stage.height >= 220);
		await page.locator("#order").press("Enter");
		assert.equal(
			await page.evaluate(() => document.activeElement?.id),
			"photos",
		);
		const back = page.getByRole("link", { name: "Back to preview" });
		assert.equal(await back.count(), 1);
		await back.press("Enter");
		assert.equal(
			await page.evaluate(() => document.activeElement?.id),
			"workspace",
		);
		assert.ok(await page.locator("#preview").isVisible());
		await page.getByRole("button", { name: "Clear photos" }).click();
		assert.ok(await back.isHidden());
		assert.ok(await page.locator("#order").isHidden());
		assert.equal(
			await page.evaluate(() => document.activeElement?.id),
			"choose",
		);
	});
});

test("backgroundExport", async () => {
	await visit(async (page) => {
		await page.evaluate(() => {
			HTMLCanvasElement.prototype.toBlob = () => {
				document.body.dataset.pending = "main";
			};
		});
		await selectPhotos(page);
		for (const name of ["Auto", "Row", "Stack", "Lead left", "Lead top"]) {
			if (name !== "Auto") await page.getByText(name, { exact: true }).click();
			await page.locator("#download[href], body[data-pending]").waitFor();
			assert.equal(
				await page.locator("body").getAttribute("data-pending"),
				null,
				"Export cannot depend on main thread idle time",
			);
			const preview = page.locator("#preview");
			assert.match(
				(await preview.getAttribute("alt")) ?? "",
				new RegExp(`^${name} layout`),
			);
			assert.equal(
				await page.locator("#download").getAttribute("href"),
				await preview.getAttribute("src"),
			);
			assert.ok(
				await preview.evaluate(async (image: HTMLImageElement) => {
					await image.decode();
					return image.naturalWidth > 0 && image.naturalHeight > 0;
				}),
			);
		}
	});
});
