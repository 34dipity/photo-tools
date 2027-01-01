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
