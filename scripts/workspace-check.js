// Checks that don't require a model, including browser-level failure and offline recovery.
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
  await page.getByRole("button", { name: "Open sample lesson" }).click();
  await page.getByText("Describe this visual", { exact: true }).click();
  assert.match(
    await page.locator("#result").innerText(),
    /north poles point up and right/,
  );
  await page.getByText("Show a visual", { exact: true }).click();
  await page.getByRole("table").waitFor();
  await page.getByRole("button", { name: "Save for offline reading" }).click();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((r) =>
        navigator.serviceWorker.addEventListener("controllerchange", r, {
          once: true,
        }),
      );
  });
  await ctx.setOffline(true);
  await page.reload();
  await page.getByRole("button", { name: "Saved answers" }).click();
  await page
    .getByRole("button", { name: "Why do the seasons change?" })
    .click();
  assert.match(
    await page.locator("#result").innerText(),
    /Earth’s axis is tilted/,
  );
  await page.getByText("Describe this visual", { exact: true }).click();
  assert.match(await page.locator("#result").innerText(), /direct light/);
  await page.getByRole("button", { name: "Saved answers" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  assert.match(await page.locator("#shelf").innerText(), /No saved answers/);
  await ctx.setOffline(false);
  await page.getByRole("button", { name: "New task" }).click();
  await page.locator("#question").fill("Draft with a failed request");
  await page.route("**/api/answer", (r) =>
    r.fulfill({ status: 502, json: { error: "provider" } }),
  );
  await page.locator("#submit").click();
  await page.waitForFunction(
    () =>
      document.activeElement.id === "submit" &&
      document
        .querySelector("#status")
        .textContent.includes("could not answer"),
  );
  assert.equal(
    await page.locator("#question").inputValue(),
    "Draft with a failed request",
  );
  await page.locator("#ui").selectOption("hi");
  assert.equal(await page.locator("html").getAttribute("lang"), "hi");
  await page.evaluate(() => (document.documentElement.style.zoom = "200%"));
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.evaluate(() => (document.documentElement.style.zoom = ""));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Browser.setPermission", {
    permission: { name: "microphone" },
    setting: "denied",
    origin: new URL(page.url()).origin,
  });
  await page.locator("#mic").click();
  await page.waitForFunction(() =>
    document.querySelector("#status").textContent.includes("माइक्रोफ़ोन"),
  );
  assert.equal(
    await page.locator("#question").inputValue(),
    "Draft with a failed request",
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS: 360px workspace, Hindi controls, 200% zoom reflow, denied microphone, failed request and draft recovery, offline reload, saved visual description and deletion.",
  );
} finally {
  await browser.close();
  await new Promise((r) => server.close(r));
}
