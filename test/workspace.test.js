import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { extract } from "../lib/extract.js";
import { task, verify, modelConfig, generate } from "../lib/answer.js";
import { seasons } from "../public/sample.js";

test("seasons samples validate in both languages", () => {
  for (const hi of [true, false])
    assert.equal(verify(seasons(hi), []).visual.kind, "orbit");
});
test("refuses invented page, altered source, missing source, invalid visual and ambiguous clarification", () => {
  const pages = [{ page: 1, text: "First line\nSecond line" }];
  const a = seasons(false);
  assert.throws(() => verify(a, pages));
  for (const ref of [
    { page: 2, quote: "First" },
    { page: 1, quote: "False" },
  ])
    assert.throws(() => verify({ ...a, refs: [ref] }, pages));
  assert.doesNotThrow(() =>
    verify(
      { ...a, refs: [{ page: 1, quote: "First line Second line" }] },
      pages,
    ),
  );
  assert.throws(() =>
    verify({ ...a, visual: { ...a.visual, rows: [["June"]] } }, []),
  );
  assert.throws(() => verify({ ...a, mode: "clarify" }, []));
});
test("rejects empty, noncontiguous, and oversized tasks", () => {
  const base = {
    question: "",
    language: "en",
    level: "simple",
    history: [],
    pages: [],
  };
  for (const pages of [
    [],
    [{ page: 3, text: "example" }],
    [{ page: 1, text: "a".repeat(16001) }],
  ])
    assert.equal(task.safeParse({ ...base, pages }).success, false);
});
test("missing model remains an explicit setup error", async () => {
  assert.equal(modelConfig({}), null);
  await assert.rejects(generate({}, null), /setup/);
  assert.equal(
    modelConfig({
      MODEL_BASE_URL: "http://example.com",
      MODEL_API_KEY: "example",
      MODEL_NAME: "mock",
    }),
    null,
  );
});
test("native and scanned pages retain page identity and text", async () => {
  const progress = [];
  const pages = await extract(
    await readFile("demo/mixed-worksheet.pdf"),
    (...p) => progress.push(p),
  );
  assert.deepEqual(progress, [
    [1, 2],
    [2, 2],
  ]);
  assert.equal(pages[0].method, "text");
  assert.equal(pages[1].method, "ocr");
  assert.match(pages[1].text, /120 metres in 8 seconds/);
});
test("OCR extracts the visible distance while covered time stays unknown", async () => {
  const [page] = await extract(
    await readFile("demo/covered-time.jpg"),
    () => {},
  );
  assert.match(page.text, /120 metres/);
  assert.doesNotMatch(page.text, /in \d+ seconds/);
});
test("resolves Hindi references to original exercise numbers and computes given SI values", async () => {
  const { resolveExercise, speedFact } = await import("../lib/exercises.js");
  const input = {
    pages: [
      { page: 1, text: "3. Define mass." },
      {
        page: 2,
        text: "7. A cyclist travels 160 metres in 8 seconds. Find the average speed.",
      },
    ],
    history: [],
    question: "प्रश्न ७ का उत्तर क्या है?",
  };
  const exercise = resolveExercise(input);
  assert.equal(exercise.page, 2);
  assert.equal(exercise.number, "7");
  assert.equal(speedFact(exercise, input.question).speed, 20);
  const missing = {
    ...exercise,
    quote: exercise.quote.replace("8 seconds", "[?] seconds"),
  };
  assert.equal(speedFact(missing, "").missing, "time in seconds");
  assert.equal(speedFact(missing, "The time is 8 seconds.").correction, true);
});
test("numbered explanatory statements stay available to summarize", async () => {
  const { exercises } = await import("../lib/exercises.js");
  assert.deepEqual(
    exercises([
      {
        page: 1,
        text: "1. Light moves through space.\n2. A mirror reflects light.",
      },
    ]),
    [],
  );
});
