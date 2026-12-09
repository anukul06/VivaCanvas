import assert from "node:assert/strict";
import { once } from "node:events";
import { chromium } from "playwright-core";
import { app } from "../server.js";

const browser = await chromium.launch(
  process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" },
);
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("http://127.0.0.1:" + server.address().port + "/viva/");
    const sample = page.getByRole("button", { name: "Load sample answer" });
    const check = page.getByRole("button", { name: "Check my explanation" });
    const input = page.getByRole("textbox");
    await sample.click();
    const first = await input.inputValue();
    await page.route("**/api/feedback", (route) => route.abort(), { times: 1 });
    await check.click();
    await page
      .getByText("Could not check your answer.", { exact: false })
      .waitFor();
    assert.equal(await input.inputValue(), first);
    await page.getByRole("button", { name: /^Try again/ }).click();
    await page
      .getByRole("heading", { name: "Try your explanation again" })
      .waitFor();
    assert.equal(await input.inputValue(), "");
    assert.equal(await page.locator(".focused").count(), 2);
    assert.deepEqual(await page.locator(".focused small").allTextContents(), [
      "LAYER 04",
      "LAYER 03",
    ]);
    assert.equal(await page.locator(".answer p").textContent(), first);
    await sample.click();
    const second = await input.inputValue();
    await page.reload();
    assert.equal(await input.inputValue(), second);
    await check.click();
    await page
      .getByRole("heading", { name: "Review your reasoning" })
      .waitFor();
    assert.deepEqual(await page.locator(".compare p").allTextContents(), [
      first,
      second,
    ]);
    assert.match(await page.locator(".result").textContent(), /corrected/);
    assert.match(
      await page.locator(".reference p").textContent(),
      /acknowledgments/,
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.getByRole("button", { name: "Start over" }).click();
    assert.equal(await input.inputValue(), "");
    await input.fill("IP does not retransmit; TCP does");
    await check.click();
    await page
      .getByRole("heading", { name: "Review your reasoning" })
      .waitFor();
    assert.equal(await page.locator(".answer").count(), 1);
    assert.deepEqual(errors, []);
    console.log(
      width +
        "px passed: network retry, focus layers, draft restore, comparison, reset, direct review",
    );
    await page.close();
  }
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
