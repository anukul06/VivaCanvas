import { words } from "./words.js";
import { seasons } from "./sample.js";
const $ = (id) => document.getElementById(id);
const node = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};
const t = (k) => words[k]?.[$("ui").value === "hi" ? 1 : 0] || k;
const btn = (text, fn, cls) => {
  const b = node("button", text, cls);
  b.type = "button";
  b.onclick = fn;
  return b;
};
const status = (msg) => {
  $("status").textContent = msg;
};
let pages = [],
  history = [],
  current = null,
  sourceFile = null,
  pasted = "",
  busy = false,
  speed = 1,
  activeSpeech = null;
const storageKey = "vivacanvas.offline.v1";
const speech = window.speechSynthesis;
const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
const langOf = (text) => (/[\u0900-\u097f]/.test(text) ? "hi" : "en");
const storeRead = () => JSON.parse(localStorage.getItem(storageKey) || "[]");
function localize() {
  document.documentElement.lang = $("ui").value;
  document
    .querySelectorAll("[data-t]")
    .forEach((n) => (n.textContent = t(n.dataset.t)));
  $("size").setAttribute("aria-label", "A+ · " + t("sizeLabel"));
  $("question").placeholder = t("placeholder");
  $("mic").textContent = t(Rec ? "mic" : "micOff");
  $("mic").disabled = !Rec;
  $("submit").title = t("needsConnection");
  $("question").lang = $("language").value;
  drawPages();
  if (current) drawAnswer(false);
  if (!$("shelf").hidden) showSaved(false);
}
$("ui").onchange = () => {
  status("");
  $("language").value = $("ui").value;
  localize();
};
$("size").onclick = () => {
  $("size").setAttribute(
    "aria-pressed",
    document.documentElement.classList.toggle("large"),
  );
};
function reset() {
  speech?.cancel();
  pages = [];
  history = [];
  current = null;
  sourceFile = null;
  pasted = "";
  $("file").value = "";
  $("question").value = "";
  $("paste").value = "";
  $("notes").open = false;
  $("edit").open = false;
  $("result").hidden = true;
  $("shelf").hidden = true;
  drawPages();
}
$("new").onclick = () => {
  reset();
  status(t("reset"));
  $("question").focus();
};
function drawPages() {
  $("pages").replaceChildren();
  $("edit").hidden = !pages.length;
  for (const p of pages) {
    const id = "page-" + p.page,
      label = node(
        "label",
        t("page") +
          " " +
          p.page +
          " · " +
          t(p.method === "ocr" ? "ocr" : "native"),
      );
    const area = node("textarea");
    area.id = id;
    label.htmlFor = id;
    area.lang = langOf(p.text);
    area.value = p.text;
    area.rows = 4;
    area.maxLength = 16000;
    area.oninput = () => {
      p.text = area.value;
      history = [];
      current = null;
      $("result").hidden = true;
      status(t("updated"));
    };
    $("pages").append(
      label,
      area,
      btn(
        t("listen") + " · " + t("page") + " " + p.page,
        () => speak(area.value, langOf(area.value)),
        "link",
      ),
    );
  }
}
function sourceChanged() {
  sourceFile = null;
  pasted = "";
  pages = [];
  history = [];
  current = null;
  $("result").hidden = true;
  drawPages();
}
$("file").onchange = sourceChanged;
$("paste").oninput = sourceChanged;
async function readFile(file) {
  if (file.size > 8 * 1024 * 1024) throw Error("size");
  status(t("extracting"));
  const res = await fetch("/api/extract", {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body: file,
    signal: AbortSignal.timeout(150000),
  });
  if (!res.ok)
    throw Error(
      res.status === 413 ? "size" : res.status === 429 ? "busy" : "unreadable",
    );
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "",
    result;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    let end;
    while ((end = buffer.indexOf("\n")) >= 0) {
      const obj = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      if (obj.error) throw Error(obj.error);
      if (obj.pages) result = obj.pages;
      else
        status(t("reading") + " " + obj.page + " " + t("of") + " " + obj.total);
    }
  }
  if (!result) throw Error("unreadable");
  return result;
}
function setBusy(value) {
  busy = value;
  $("fields").disabled = value;
  for (const id of ["ui", "library", "sample"]) $(id).disabled = value;
  $("result").inert = value;
  $("shelf").inert = value;
}
async function submit(event) {
  event?.preventDefault();
  if (busy) return;
  const file = $("file").files[0],
    paste = $("paste").value.trim(),
    question = $("question").value.trim();
  setBusy(true);
  speech?.cancel();
  let focus = "question";
  try {
    if (!navigator.onLine) throw Error("offline");
    if (file && paste) throw Error("both");
    if (file && sourceFile !== file) {
      focus = "file";
      pages = await readFile(file);
      sourceFile = file;
      drawPages();
    }
    if (paste && pasted !== paste) {
      pages = [{ page: 1, text: paste, method: "text" }];
      pasted = paste;
      drawPages();
    }
    if (!question && !pages.length) throw Error("input");
    if (pages.length && !pages.some((p) => p.text.trim())) {
      focus = "page-1";
      $("edit").open = true;
      throw Error("blank");
    }
    focus = "submit";
    status(t("thinking"));
    let language = $("language").value;
    if (/(?:in (?:simpler? |plain )?hindi|हि[ंन]दी में|हिन्दी में)/i.test(question))
      language = "hi";
    if (/(?:in (?:simpler? |plain )?english|अंग्रेज़?ी में)/i.test(question))
      language = "en";
    $("language").value = language;
    const res = await fetch("/api/answer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pages: pages.map(({ page, text }) => ({ page, text })),
        question,
        history,
        previous: current?.archived ? undefined : current?.data,
        language,
        level: /simpler|सरल|आसान/i.test(question) ? "simple" : $("level").value,
      }),
      signal: AbortSignal.timeout(310000),
    });
    const data = await res.json();
    if (!res.ok) throw Error(data.error || "provider");
    current = {
      data,
      language,
      question: question || data.answer.slice(0, 90),
      origin: ["indexed", "checked"].includes(data.origin)
        ? data.origin
        : "live",
    };
    history = [
      ...history,
      {
        question: question || "Read the notes",
        answer: [data.answer, data.clarification, ...data.steps]
          .filter(Boolean)
          .join(" ")
          .slice(0, 1500),
      },
    ].slice(-6);
    drawAnswer();
    status(
      t(
        data.mode === "clarify"
          ? "detail"
          : data.mode === "choose"
            ? "pick"
            : "ready",
      ),
    );
    focus = "answer-title";
  } catch (e) {
    status(
      t(
        words[e.message]
          ? e.message
          : navigator.onLine
            ? "provider"
            : "offline",
      ),
    );
    if (focus === "file") $("notes").open = true;
  } finally {
    setBusy(false);
    $(focus)?.focus();
  }
}
$("task").onsubmit = submit;
function follow(text = "") {
  $("question").value = text;
  status(t("followHint"));
  $("question").focus();
}
function speakSections(parts) {
  if (!speech) {
    status(t("noVoice"));
    return;
  }
  const queue = parts
    .filter((part) => part.text?.trim())
    .map((part) => {
      const voices = speech
        .getVoices()
        .filter((v) => v.lang.toLowerCase().startsWith(part.lang));
      const voice = voices.find((v) => v.localService) || voices[0];
      if (!voice) return null;
      const u = new SpeechSynthesisUtterance(part.text);
      u.voice = voice;
      u.lang = voice.lang;
      u.rate = speed;
      return u;
    });
  if (queue.some((u) => !u)) {
    status(t("noVoice"));
    return;
  }
  speech.cancel();
  activeSpeech = queue;
  for (const u of queue) {
    u.onerror = (e) => {
      if (!["canceled", "interrupted"].includes(e.error)) status(t("noVoice"));
    };
    speech.speak(u);
  }
}
function speak(text, lang) {
  speakSections([{ text, lang }]);
}
const listen = (text, lang, label) =>
  btn(t("listen") + " · " + label, () => speak(text, lang), "link");
function section(key, content, text, lang) {
  const details = node("details");
  const summary = node("summary", t(key));
  details.append(summary, content, listen(text, lang, t(key)));
  return details;
}
function renderVisual(v, lang) {
  const box = node("div");
  box.lang = lang;
  box.append(node("h3", v.title));
  if (v.kind === "orbit") {
    const svg = document.querySelector(".paper svg").cloneNode(true);
    const labels =
      lang === "hi" ? ["उत्तर", "सूर्य", "उत्तर"] : ["North", "Sun", "North"];
    [49, 160, 291].forEach((x, i) => {
      const label = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "text",
      );
      label.setAttribute("x", x);
      label.setAttribute("y", i === 1 ? 144 : 46);
      label.setAttribute("text-anchor", "middle");
      label.setAttribute("fill", "#19392a");
      label.setAttribute("font-size", "13");
      label.textContent = labels[i];
      svg.append(label);
    });
    const positions = node("div", undefined, "positions");
    v.rows.forEach((row) => positions.append(node("span", row.join(" · "))));
    box.append(svg, positions);
  }
  if (v.kind === "sequence") {
    const list = node("ol", undefined, "sequence");
    for (const row of v.rows) {
      const item = node("li");
      item.append(node("strong", row[0]));
      if (row.length > 1) item.append(node("p", row.slice(1).join(" · ")));
      list.append(item);
    }
    box.append(list);
    return box;
  }
  const table = node("table");
  const caption = node("caption", v.title, "sr");
  table.append(caption);
  const head = table.createTHead().insertRow();
  v.columns.forEach((label) => {
    const th = node("th", label);
    th.scope = "col";
    head.append(th);
  });
  const body = table.createTBody();
  v.rows.forEach((row) => {
    const tr = body.insertRow();
    row.forEach((value) => (tr.insertCell().textContent = value));
  });
  box.append(table);
  return box;
}
function drawAnswer(focus = true) {
  const { data: a, language: lang, origin } = current,
    root = $("result");
  root.hidden = false;
  root.replaceChildren();
  const badge = node(
    "p",
    current.archived ? t("archived") + " · " + t(origin) : t(origin),
    "overline",
  );
  const heading = node(
    "h2",
    t(
      a.mode === "clarify" ? "detail" : a.mode === "choose" ? "pick" : "answer",
    ),
  );
  heading.id = "answer-title";
  heading.tabIndex = -1;
  const direct = node("p", a.answer, "direct");
  direct.lang = lang;
  root.append(
    badge,
    heading,
    direct,
    listen(a.answer, lang, t("speechSection")),
  );
  if (a.mode === "clarify" && a.clarification && a.clarification !== a.answer) {
    const p = node("p", a.clarification);
    p.lang = lang;
    root.append(p, listen(a.clarification, lang, t("detail")));
  }
  if (a.steps.length || a.refs.length)
    root.append(
      btn(t("listenAll"), () =>
        speakSections([
          { text: a.answer, lang },
          ...a.steps.map((text) => ({ text, lang })),
          ...a.refs.flatMap((r) => [
            {
              text: t("source") + ". " + t("page") + " " + r.page,
              lang: $("ui").value,
            },
            { text: r.quote, lang: langOf(r.quote) },
          ]),
        ]),
      ),
    );
  const controls = node("div", undefined, "controls");
  const rate = node("select");
  for (const v of [0.75, 1, 1.25, 1.5]) {
    const o = node("option", v + "×");
    o.value = v;
    rate.append(o);
  }
  rate.value = speed;
  rate.onchange = () => (speed = Number(rate.value));
  const rateLabel = node("label", t("speed") + " ");
  rateLabel.append(rate);
  controls.append(
    btn(t("pause"), () => speech?.pause()),
    btn(t("resume"), () => speech?.resume()),
    btn(t("stop"), () => speech?.cancel()),
    rateLabel,
  );
  root.append(controls);
  if (a.steps.length) {
    const list = node("ol");
    list.lang = lang;
    a.steps.forEach((x) => list.append(node("li", x)));
    root.append(section("steps", list, a.steps.join(". "), lang));
  }
  if (a.knowledge) {
    const body = node("p", a.knowledge);
    body.lang = lang;
    root.append(section("knowledge", body, a.knowledge, lang));
  }
  if (a.example) {
    const body = node("p", a.example);
    body.lang = lang;
    root.append(section("example", body, a.example, lang));
  }
  if (a.visual.kind !== "none") {
    const v = a.visual,
      details = node("details");
    details.append(node("summary", t("visual")));
    details.ontoggle = () => {
      if (details.open && details.children.length === 1)
        details.append(renderVisual(v, lang));
    };
    const text =
      v.rows
        .map((row) =>
          row.map((cell, i) => v.columns[i] + " — " + cell).join(", "),
        )
        .join(". ") +
      ". " +
      (v.kind === "orbit"
        ? lang === "hi"
          ? "दोनों स्थितियों में उत्तरी ध्रुव ऊपर और दाईं ओर झुका है। सूर्य बीच में है। "
          : "In both positions the north pole points up and right. The Sun is between them. "
        : "") +
      v.description;
    const description = node("p", text);
    description.lang = lang;
    root.append(details, section("describe", description, text, lang));
  }
  if (a.refs.length) {
    root.append(node("h3", t("source")));
    for (const r of a.refs) {
      const quote = node("blockquote", r.quote);
      quote.lang = langOf(r.quote);
      quote.tabIndex = -1;
      const source = btn(t("page") + " " + r.page, () => {
        if (current.archived) {
          quote.focus();
          return;
        }
        $("edit").open = true;
        const area = $("page-" + r.page);
        if (area) {
          area.focus();
          const i = area.value.indexOf(r.quote);
          if (i >= 0) area.setSelectionRange(i, i + r.quote.length);
        } else quote.focus();
      });
      root.append(
        source,
        quote,
        listen(r.quote, quote.lang, t("page") + " " + r.page),
      );
    }
  }
  if (!current.archived) {
    if (a.choices.length) {
      root.append(node("h3", t("choices")));
      const list = node("ol");
      a.choices.forEach((choice) => {
        const item = node("li"),
          b = btn(choice, () => {
            follow(choice);
            submit();
          });
        b.lang = lang;
        item.append(b);
        list.append(item);
      });
      root.append(list);
    }
    root.append(
      btn(t("follow"), () => follow(), "secondary"),
      btn(t("save"), saveAnswer),
    );
  }
  if (focus) heading.focus();
}
function saveAnswer() {
  try {
    const items = storeRead(),
      id = current.id || crypto.randomUUID();
    current.id = id;
    localStorage.setItem(
      storageKey,
      JSON.stringify([{ ...current, id }, ...items.filter((x) => x.id !== id)]),
    );
    status(t("savedOk"));
  } catch {
    status(t("storeError"));
  }
}
function showSaved(focus = true) {
  const root = $("shelf");
  root.hidden = false;
  root.replaceChildren();
  const heading = node("h2", t("saved"));
  heading.tabIndex = -1;
  root.append(heading);
  try {
    const items = storeRead();
    if (!items.length) root.append(node("p", t("empty")));
    for (const item of items) {
      const row = node("div");
      const open = btn(item.question, () => {
        reset();
        current = { ...item, archived: true };
        drawAnswer();
        status(t("ready"));
      });
      open.lang = langOf(item.question);
      row.append(
        open,
        btn(t("delete"), () => {
          localStorage.setItem(
            storageKey,
            JSON.stringify(storeRead().filter((x) => x.id !== item.id)),
          );
          showSaved();
          status(t("removed"));
        }),
      );
      root.append(row);
    }
  } catch {
    status(t("storeError"));
  }
  if (focus) heading.focus();
}
$("library").onclick = () => showSaved();
$("sample").onclick = () => {
  reset();
  const language = $("language").value;
  current = {
    data: seasons(language === "hi"),
    origin: "prepared",
    question: language === "hi" ? words.seasons[1] : words.seasons[0],
    language,
  };
  history = [{ question: current.question, answer: current.data.answer }];
  drawAnswer();
  status(t("prepared"));
};
let recognition;
$("mic").onclick = () => {
  if (!Rec) return;
  if (recognition) {
    recognition.stop();
    return;
  }
  recognition = new Rec();
  recognition.lang = $("language").value === "hi" ? "hi-IN" : "en-US";
  recognition.onresult = (e) => {
    const area = $("question");
    area.value = (area.value + " " + e.results[0][0].transcript)
      .trim()
      .slice(0, 1500);
    status(t("transcript"));
    area.focus();
  };
  recognition.onerror = () => {
    status(t("micError"));
    $("question").focus();
  };
  recognition.onend = () => {
    recognition = null;
    $("submit").disabled = false;
    $("mic").textContent = t("mic");
  };
  try {
    recognition.start();
    $("submit").disabled = true;
    $("mic").textContent = t("stop");
    status(t("listening"));
  } catch {
    recognition = null;
    status(t("micError"));
  }
};
window.addEventListener("offline", () => status(t("offline")));
localize();
if (!navigator.onLine) status(t("offline"));
speech?.getVoices();
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
