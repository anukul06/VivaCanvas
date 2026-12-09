// Exercises the real server and model in Chrome. Only synthetic / licensed demo material is sent.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { once } from "node:events";
import { chromium } from "playwright-core";
import { AxeBuilder } from "@axe-core/playwright";
import { app } from "../server.js";
import { modelConfig } from "../lib/answer.js";

if (!modelConfig())
  throw Error("Configure the model in .env before running this check.");
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const browser = await chromium.launch(
  process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" },
);
const context = await browser.newContext({
  viewport: { width: 1024, height: 800 },
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const base = "http://127.0.0.1:" + server.address().port;
const numbers = (s) =>
  s.replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 2406));
async function run(action) {
  const wait = page.waitForResponse(
    (res) => res.url().endsWith("/api/answer"),
    { timeout: 310000 },
  );
  await action();
  const res = await wait,
    a = await res.json();
  assert.equal(res.status(), 200, JSON.stringify(a));
  await page.waitForFunction(
    () => document.activeElement.id === "answer-title",
  );
  return a;
}
async function start() {
  await page.goto(base);
  await page.locator("#submit").waitFor();
}
async function upload(f, q = "", lang = "en") {
  await start();
  await page.locator("#notes summary").click();
  await page.locator("#file").setInputFiles("demo/" + f);
  await page.locator("#language").selectOption(lang);
  await page.locator("#question").fill(q);
  return run(() => page.locator("#submit").click());
}
async function next(question, language) {
  await page
    .getByRole("button", { name: "Ask a follow-up", exact: true })
    .click();
  await page.locator("#question").fill(question);
  if (language) await page.locator("#language").selectOption(language);
  return run(() => page.locator("#submit").click());
}
async function tabTo(selector) {
  for (let i = 0; i < 65; i++) {
    if (
      await page
        .locator(selector)
        .first()
        .evaluate((n) => n === document.activeElement)
    )
      return;
    await page.keyboard.press("Tab");
  }
  throw Error("Keyboard could not reach " + selector);
}
async function checkAxe() {
  const scan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  assert.deepEqual(
    scan.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
    [],
  );
}
const tests = {
  async A() {
    for (const [distance, expected] of [
      [120, 15],
      [160, 20],
    ]) {
      const a = await upload(
        "worksheet-" + distance + ".pdf",
        "प्रश्न 2 का उत्तर क्या है?",
        "hi",
      );
      assert.match(numbers(a.answer), new RegExp("\\b" + expected + "\\b"));
      assert.match(a.answer, /[\u0900-\u097f]/);
      assert.match(numbers(a.steps.join(" ")), /8/);
      assert.match(a.answer, /सेकंड|सेकण्ड|m\s*\/\s*s|मी.*से/);
      assert.ok(
        a.refs.some((r) => r.page === 2 && r.quote.includes(String(distance))),
      );
      await page
        .getByRole("button", { name: "Page 2", exact: true })
        .first()
        .click();
      assert.equal(
        await page.evaluate(() => document.activeElement.id),
        "page-2",
      );
      console.log("Worksheet", distance, "→", a.answer);
    }
  },
  async B() {
    const single = await upload("exercise.jpg");
    assert.match(numbers(single.answer), /15/);
    const multi = await upload("two-exercises.jpg");
    assert.equal(multi.mode, "choose");
    assert.equal(multi.choices.length, 2);
    assert.match(multi.choices[0], /3/);
    assert.match(multi.choices[1], /7/);
    const selected = await run(() =>
      page.getByRole("button", { name: multi.choices[1], exact: true }).click(),
    );
    assert.match(selected.answer, /12/);
    const obscure = await upload("covered-time.jpg");
    assert.equal(obscure.mode, "clarify");
    assert.match(obscure.clarification, /time|seconds/i);
    const corrected = await next("The time is 8 seconds.");
    assert.match(corrected.answer, /15/);
    assert.match(corrected.steps.join(" "), /120/);
    console.log("Covered time:", obscure.clarification, "→", corrected.answer);
  },
  async C() {
    await start();
    await page.locator("#question").fill("Why do the seasons change?");
    const a = await run(() => page.locator("#submit").click());
    assert.equal(a.visual.kind, "orbit");
    assert.match(a.visual.description, /tilt|axis|axes/i);
    await page.getByText("Show a visual", { exact: true }).click();
    await page.locator("#result svg").waitFor();
    await page.getByText("Show a visual", { exact: true }).click();
    await page.getByText("Describe this visual", { exact: true }).click();
    assert.match(await page.locator("#result").innerText(), /Northern|north/i);
    const hi = await next("Explain that in simpler Hindi.");
    assert.match(hi.answer, /पृथ्वी/);
    assert.match(hi.answer + hi.steps.join(""), /झुक|झुका|झुकी/);
    console.log(
      "Seasons description:",
      a.visual.description,
      "Hindi follow-up:",
      hi.answer,
    );
  },
  async N() {
    await start();
    await page.locator("#notes summary").click();
    await page
      .locator("#paste")
      .fill(
        "A shadow forms when an opaque object blocks light from a source. The shadow appears on the side away from the light.",
      );
    const a = await run(() => page.locator("#submit").click());
    assert.equal(a.mode, "answer");
    assert.match(a.answer, /shadow/i);
    assert.ok(a.choices.length);
    await page
      .getByRole("button", { name: "Save for offline reading" })
      .click();
    await page.evaluate(() => navigator.serviceWorker.ready);
    await context.setOffline(true);
    try {
      await page.reload();
      await page.locator("#library").click();
      await page.locator("#shelf button").first().click();
      assert.equal(await page.locator(".direct").textContent(), a.answer);
    } finally {
      await context.setOffline(false);
    }
    console.log("Explanatory notes and offline live answer:", a.answer);
  },
  async V() {
    await start();
    await page
      .locator("#question")
      .fill(
        "Compare evaporation and boiling. Where in the liquid does each change occur?",
      );
    const a = await run(() => page.locator("#submit").click());
    assert.equal(a.visual.kind, "comparison");
    await page.getByText("Show a visual", { exact: true }).click();
    await page.locator("#result table").waitFor();
    console.log("Comparison:", a.answer, JSON.stringify(a.visual.rows));
    assert.match(a.answer, /surface/i);
    assert.match(a.answer, /throughout|within|bulk|inside|interior/i);
  },
  async D() {
    await start();
    await tabTo("#question");
    await page.keyboard.type("Solve question 2.");
    await tabTo("#notes summary");
    await page.keyboard.press("Enter");
    await tabTo("#file");
    const chooser = page.waitForEvent("filechooser");
    await page.keyboard.press("Enter");
    await (await chooser).setFiles("demo/worksheet-120.pdf");
    await tabTo("#submit");
    const a = await run(() => page.keyboard.press("Enter"));
    assert.match(a.answer, /15/);
    await checkAxe();
    await tabTo("#result button");
    await page.keyboard.press("Enter");
    await page.waitForFunction(
      () =>
        speechSynthesis.speaking ||
        document.querySelector("#status").textContent.includes("voice"),
    );
    console.log(
      "English playback:",
      await page.evaluate(() =>
        speechSynthesis.speaking ? "synthesis started" : "text fallback",
      ),
    );
    for (const label of ["Pause", "Resume", "Stop"]) {
      const control = page.getByRole("button", { name: label, exact: true });
      for (
        let i = 0;
        i < 65 &&
        !(await control.evaluate((n) => n === document.activeElement));
        i++
      )
        await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
    }
    const source = page
      .getByRole("button", { name: "Page 2", exact: true })
      .first();
    for (
      let i = 0;
      i < 65 && !(await source.evaluate((n) => n === document.activeElement));
      i++
    )
      await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    assert.equal(
      await page.evaluate(() => document.activeElement.id),
      "page-2",
    );
  },
  async F() {
    await start();
    await page.locator("#notes summary").click();
    await page
      .locator("#paste")
      .fill(await readFile("demo/hindi-course.txt", "utf8"));
    await page.locator("#question").fill("मॉनिटर किस काम आता है?");
    await page.locator("#language").selectOption("hi");
    const a = await run(() => page.locator("#submit").click());
    assert.match(a.answer, /दिखा|प्रदर्शित/);
    assert.ok(
      a.refs.some(
        (r) => r.quote.includes("मॉनिटर") || r.quote.includes("प्रदर्शित"),
      ),
    );
    console.log("Hindi course:", a.answer);
  },
};
try {
  for (const [key, fn] of Object.entries(tests)) {
    if (process.argv[2] && !process.argv[2].includes(key)) continue;
    try {
      await fn();
      console.log("PASS journey " + key);
    } catch (e) {
      console.error("FAIL journey " + key, e.message);
      process.exitCode = 1;
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await new Promise((r) => server.close(r));
}
