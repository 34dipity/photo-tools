import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { chromium } from "playwright";

test("monochromeControls", async () => {
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage({ offline: true });
		await page.goto(new URL("../index.html", import.meta.url).href);
		await page.locator("#choose").hover();
		await page.keyboard.press("Tab");
		const css = await readFile(
			new URL("../styles.css", import.meta.url),
			"utf8",
		);
		const checks = await page.evaluate((text) => {
			const plain = (style: CSSStyleDeclaration, computed = false) => {
				const color = (s: string) =>
					[
						"",
						"none",
						"currentcolor",
						"black",
						"white",
						"rgb(0, 0, 0)",
						"rgb(255, 255, 255)",
						"rgba(0, 0, 0, 0)",
					].includes(s);
				const properties = computed
					? [
							"color",
							"background-color",
							"border-top-color",
							"border-left-color",
							"border-right-color",
							"border-bottom-color",
							"fill",
							"stroke",
							"outline-color",
						]
					: [...style].filter(
							(k) => k.endsWith("color") || k === "fill" || k === "stroke",
						);
				return (
					properties.every((k) => color(style.getPropertyValue(k))) &&
					[style.opacity, style.fillOpacity, style.strokeOpacity].every(
						(v) => !v || v === "1",
					) &&
					[
						style.boxShadow,
						style.textShadow,
						style.filter,
						style.backdropFilter,
						style.backgroundImage,
					].every((v) => !v || v === "none") &&
					[style.mixBlendMode, style.backgroundBlendMode].every(
						(v) => !v || v === "normal",
					)
				);
			};
			function inspect(rules: CSSRuleList): boolean {
				return [...rules].every((r) => {
					if (r instanceof CSSStyleRule && !plain(r.style)) return false;
					return !(r instanceof CSSGroupingRule) || inspect(r.cssRules);
				});
			}
			function accepts(content: string) {
				const sheet = new CSSStyleSheet();
				sheet.replaceSync(content);
				return sheet.cssRules.length > 0 && inspect(sheet.cssRules);
			}
			const bad = [
				"color:red",
				"background:#eee",
				"opacity:.4",
				"box-shadow:0 0 1px black",
				"filter:blur(2px)",
				"mix-blend-mode:multiply",
				"background:linear-gradient(white,black)",
				"text-shadow:1px 1px black",
			];
			const elements = [...document.querySelectorAll("body,body *")].filter(
				(e) => e.getClientRects().length,
			);
			return {
				authored: accepts(text),
				valid: accepts("a{color:black;background:white}"),
				missed: bad.filter((d) =>
					accepts(`@media screen{a:hover::before{${d}}}`),
				),
				computed: elements
					.filter((e) =>
						["", "::before", "::after"].some(
							(p) => !plain(getComputedStyle(e, p), true),
						),
					)
					.map((e) => e.outerHTML.slice(0, 80)),
			};
		}, css);
		assert.deepEqual(checks, {
			authored: true,
			valid: true,
			missed: [],
			computed: [],
		});
		assert.equal(
			await page
				.locator(".hint")
				.evaluate((e) => parseFloat(getComputedStyle(e).marginBottom) > 0),
			true,
		);
	} finally {
		await browser.close();
	}
});

test("spacingSwatches", async () => {
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage({ offline: true });
		await page.goto(new URL("../index.html", import.meta.url).href);
		const choices = page.locator(".frames button");
		assert.equal(await choices.count(), 4);
		const areas = await choices.locator("path").evaluateAll((paths) =>
			paths.map((p) => {
				const box = (p as SVGPathElement).getBBox();
				return box.width * box.height;
			}),
		);
		assert.ok(areas.every((area, i) => !i || area < areas[i - 1]));
		await choices.last().focus();
		await page.keyboard.press("Space");
		const selected = page.locator('.frames [aria-pressed="true"]');
		assert.equal(await selected.textContent(), "Gallery");
		assert.ok(
			await selected.evaluate((button) =>
				getComputedStyle(button, "::after").content.includes("✓"),
			),
		);
	} finally {
		await browser.close();
	}
});
