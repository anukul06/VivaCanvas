import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { app } from "../server.js";
import { lesson } from "../lesson.js";

let server, base;
before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = "http://127.0.0.1:" + server.address().port;
});
after(() => new Promise((resolve) => server.close(resolve)));
const payload = {
  lessonId: lesson.id,
  attempt: 1,
  answer: "TCP retransmits missing data.",
};
const post = (body) =>
  fetch(base + "/api/feedback", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

for (const [answer, verdict] of [
  [
    "IP handles retransmission because the network layer guarantees delivery.",
    "misconception",
  ],
  [
    "TCP retransmits missing data. IP is best-effort and does not guarantee delivery.",
    "correct",
  ],
  ["IP does not retransmit; TCP does", "correct"],
  ["TCP handles retransmission because it uses acknowledgments.", "correct"],
  ["TCP retransmits, but IP does not.", "correct"],
  ["TCP retransmits because IP uses acknowledgments.", "unclear"],
  ["TCP", "unclear"],
  ["TCP does not retransmit", "unclear"],
  ["TCP retransmits missing data but IP guarantees delivery.", "unclear"],
  ["TCP retransmits and TCP does not retransmit", "unclear"],
  ["Maybe TCP retransmits, or maybe IP does.", "unclear"],
]) {
  test(answer, async () => {
    for (const attempt of [1, 2]) {
      const res = await post({ ...payload, answer, attempt });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.verdict, verdict);
      assert.deepEqual(data.highlightLayers, [3, 4]);
      if (attempt === 1 && verdict !== "correct") {
        assert.equal(
          data.message,
          "Which protocol can detect that data is missing and resend it?",
        );
        assert.equal("explanation" in data, false);
      } else assert.match(data.explanation, /acknowledgments/);
    }
  });
}
test("validates the JSON body, fields, types and length boundary", async () => {
  for (const change of [
    { answer: "" },
    { answer: "  " },
    { answer: null },
    { answer: 7 },
    { answer: "a".repeat(1001) },
    { lessonId: "other" },
    { attempt: 0 },
    { attempt: 3 },
    { attempt: "1" },
  ]) {
    assert.equal((await post({ ...payload, ...change })).status, 400);
  }
  assert.equal((await post({})).status, 400);
  assert.equal(
    (await post({ ...payload, answer: "a".repeat(1000) })).status,
    200,
  );
  assert.equal(
    (
      await fetch(base + "/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{",
      })
    ).status,
    400,
  );
});
test("lesson response exposes only prompt and diagram metadata", async () => {
  const data = await (await fetch(base + "/api/lesson")).json();
  assert.deepEqual(Object.keys(data).sort(), [
    "id",
    "layers",
    "question",
    "title",
  ]);
  assert.deepEqual(data.layers, [
    "Application",
    "Presentation",
    "Session",
    "Transport",
    "Network",
    "Data Link",
    "Physical",
  ]);
});
test("loads page, script and stylesheet", async () => {
  for (const [path, type] of [
    ["/", /html/],
    ["/app.js", /javascript/],
    ["/style.css", /css/],
  ]) {
    const res = await fetch(base + path);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("Content-Type"), type);
  }
});
