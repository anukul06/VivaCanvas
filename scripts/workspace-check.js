// Checks the notebook workspace without requiring a language model.
import assert from "node:assert/strict";
import { once } from "node:events";
import { chromium } from "playwright-core";
import { app } from "../server.js";
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const browser = await chromium.launch(
  process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" },
);
try {
  const ctx = await browser.newContext({
    viewport: { width: 360, height: 800 },
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:" + server.address().port);
  assert.equal(await page.locator("#homeView").isVisible(), true);
  assert.equal(await page.locator("#workspaceView").isVisible(), false);
  await page.locator("#newNote").click();
  assert.equal(await page.locator("#workspaceView").isVisible(), true);
  assert.equal(await page.locator("#homeView").isVisible(), false);
  await page.locator("#pasteResource summary").click();
  await page.locator("#paste").fill("A shadow forms when an opaque object blocks light from a source.");
  await page.locator("#attachPaste").click();
  assert.equal(await page.locator("#resourceCount").innerText(), "1");
  assert.match(await page.locator("#resourceList").innerText(), /Page 1/);
  await page.locator("[data-question]").first().click();
  assert.equal(await page.locator("#question").inputValue(), "What is the main idea in my notes?");
  await page.locator("#backHome").click();
  assert.equal(await page.locator("#homeView").isVisible(), true);
  assert.equal(await page.locator(".note-card").count(), 1);
  assert.match(await page.locator(".note-card").innerText(), /1 resources/);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.locator(".sample-note").click();
  assert.equal(await page.locator("#workspaceView").isVisible(), true);
  assert.equal(await page.locator("#question").inputValue(), "Why do the seasons change?");
  assert.deepEqual(errors, []);
  console.log(
    "PASS: notebook home, new note, pasted resource, suggestion, persistence and sample note.",
  );
} finally {
  await browser.close();
  await new Promise((r) => server.close(r));
}
