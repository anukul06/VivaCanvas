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
  activeNote = null,
  busy = false,
  speed = 1,
  activeSpeech = null;
const storageKey = "vivacanvas.offline.v1";
const notesKey = "vivacanvas.notes.v1";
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
  document.querySelectorAll("[data-t-placeholder]").forEach((n) => (n.placeholder = t(n.dataset.tPlaceholder)));
  $("question").placeholder = t("placeholder");
  $("mic").innerHTML = `<span aria-hidden="true">🎙</span>`;
  $("mic").setAttribute("aria-label", t(Rec ? "mic" : "micOff"));
  $("mic").disabled = false;
  $("submit").title = t("needsConnection");
  $("question").lang = $("language").value;
  drawPages();
  if (current) drawAnswer(false);
  if (!$("shelf").hidden) showSaved(false);
  renderNotes();
  renderCommunity();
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
  $("chatEmpty").hidden = false;
  renderTools(null);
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
  renderResources();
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
$("file").onchange = async () => {
  const file = $("file").files?.[0];
  if (!file) return;
  sourceChanged();
  try {
    setBusy(true);
    pages = await readFile(file);
    sourceFile = file;
    drawPages();
    status(`${file.name} added · ${pages.length} ${pages.length === 1 ? "page" : "pages"}.`);
  } catch (e) {
    status(t(words[e.message] ? e.message : "unreadable"));
  } finally {
    setBusy(false);
  }
};
$("paste").oninput = sourceChanged;
$("attachPaste").onclick = () => {
  const text = $("paste").value.trim();
  if (!text) return;
  pages = [{ page: 1, text, method: "text" }];
  pasted = text;
  $("pasteResource").open = false;
  drawPages();
  status(t("attached"));
};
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
  for (const id of ["ui", "backHome", "newNote"]) if ($(id)) $(id).disabled = value;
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
    persistNote();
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
      const u = new SpeechSynthesisUtterance(part.text);
      const voices = speech.getVoices().filter((v) => v.lang.toLowerCase().startsWith(part.lang));
      const voice = voices.find((v) => v.localService) || voices[0];
      // Some browsers populate voices asynchronously. A default voice is still
      // valid, so do not reject speech just because the list is temporarily empty.
      if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = part.lang === "hi" ? "hi-IN" : "en-US";
      u.rate = speed;
      return u;
    });
  if (!queue.length) return;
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
  $("chatEmpty").hidden = true;
  renderTools(a);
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
  const detailParagraph = a.knowledge || a.example ? node("p", a.knowledge || a.example, "answer-detail") : null;
  if (detailParagraph) detailParagraph.lang = lang;
  const talk = btn("🔊 Talk me through it", () =>
    speakSections([
      { text: a.answer, lang },
      ...a.steps.map((text) => ({ text, lang })),
    ]), "link");
  talk.className += " talk-answer";
  root.append(
    badge,
    heading,
    direct,
    ...(detailParagraph ? [detailParagraph] : []),
    talk,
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

function noteStore() {
  try { return JSON.parse(localStorage.getItem(notesKey) || "[]"); } catch { return []; }
}
function persistNote() {
  if (!activeNote) return;
  const notes = noteStore().filter((note) => note.id !== activeNote.id);
  activeNote.updated = new Date().toISOString();
  activeNote.resources = pages.map((p) => ({ page: p.page, text: p.text, method: p.method }));
  activeNote.lastQuestion = current?.question || activeNote.lastQuestion || "";
  localStorage.setItem(notesKey, JSON.stringify([activeNote, ...notes]));
  try { const auth = JSON.parse(localStorage.getItem("vivacanvas.auth") || "null"); if (auth?.token) fetch("/api/notes", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth.token}` }, body: JSON.stringify(activeNote) }).catch(() => {}); } catch {}
}
function renderNotes() {
  const root = $("noteLibrary");
  if (!root) return;
  root.replaceChildren();
  const notes = noteStore();
  if (!notes.length) {
    const empty = node("div", undefined, "library-empty");
    empty.append(node("div", "✦", "empty-orb"), node("h2", t("noNotes")), node("p", t("noNotesBody")), btn(t("createNote"), () => openNote(null), "primary"));
    root.append(empty);
    const sample = node("article", undefined, "note-card sample-note");
    sample.append(node("div", "SAMPLE NOTE", "note-tag"), node("h2", t("seasons")), node("p", t("sampleintro")), node("small", t("prepared")));
    sample.onclick = () => openNote("sample-seasons"); sample.tabIndex = 0; sample.onkeydown = (e) => { if (e.key === "Enter") openNote("sample-seasons"); };
    root.append(sample);
    [{ id: "demo-science", title: "Class 10 Science", question: "Explain reflection and refraction with an example.", detail: "Light, electricity and chemical reactions · 3 prepared pages" }, { id: "demo-ml", title: "Machine Learning Basics", question: "What is the difference between supervised and unsupervised learning?", detail: "Features, labels and model evaluation · 3 prepared pages" }].forEach((demo) => { const card = node("article", undefined, "note-card demo-note"); card.append(node("div", "DEMO MODULE", "note-tag"), node("h2", demo.title), node("p", demo.detail), node("small", demo.question)); card.onclick = () => openNote(demo.id); card.tabIndex = 0; card.onkeydown = (e) => { if (e.key === "Enter") openNote(demo.id); }; root.append(card); }); return;
  }
  notes.forEach((note) => {
    const card = node("article", undefined, "note-card");
    const top = node("div", undefined, "note-card-top"); top.append(node("span", "NOTE", "note-tag"), node("span", `${note.resources?.length || 0} ${t("resourcesSmall")}`, "note-meta"));
    card.append(top, node("h2", note.title), node("p", note.lastQuestion || t("freshNote")), node("small", note.updated ? new Date(note.updated).toLocaleDateString() : t("newNoteLabel")));
    card.onclick = () => openNote(note.id); card.tabIndex = 0; card.onkeydown = (e) => { if (e.key === "Enter") openNote(note.id); };
    root.append(card);
  });
}
const communityNotes = [
  { name: "Aarav", email: "aarav.study@example.com", subject: "How do I solve this ML algorithm?", detail: "I am stuck on choosing the right distance metric. Can someone explain the intuition with a small example?", tag: "Machine learning", comments: ["Try drawing the points first, then compare Euclidean and cosine distance."] },
  { name: "Meera", email: "meera.learns@example.com", subject: "How I learn biology in Hindi", detail: "Short Hindi summaries helped me remember difficult words. Sharing my three-step revision method.", tag: "Hindi learning", comments: [] },
  { name: "Kabir", email: "kabir.codes@example.com", subject: "Three flashcards for algorithms", detail: "I turn every chapter into three flashcards and one practice question. What is working for you?", tag: "Exam prep", comments: [] },
];
function openCommunityPost(item) {
  $("communityGrid").hidden = true; $("communityChat").hidden = true; $("communityTitle").textContent = item.subject;
  let detail = $("communityDetail");
  if (!detail) { detail = document.createElement("article"); detail.id = "communityDetail"; detail.className = "community-detail"; $("communityView").append(detail); }
  detail.hidden = false; detail.replaceChildren();
  const back = btn("← " + t("community"), () => { detail.hidden = true; $("communityGrid").hidden = false; $("communityTitle").textContent = t("communityTitle"); }, "quiet");
  const identity = node("p", `${item.name} · ${item.email}`, "community-email");
  const comments = node("div", undefined, "community-comments");
  item.comments.forEach((comment) => comments.append(node("p", comment, "community-comment")));
  const form = document.createElement("form"); form.className = "comment-form"; form.innerHTML = '<textarea required maxlength="500" placeholder="Add a helpful reply..."></textarea><button class="primary" type="submit">Reply</button>';
  form.onsubmit = (event) => { event.preventDefault(); const text = form.querySelector("textarea").value.trim(); if (!text) return; item.comments.push(text); comments.append(node("p", text, "community-comment")); form.reset(); };
  detail.append(back, node("span", item.tag, "note-tag"), node("h2", item.subject), identity, node("p", item.detail, "community-post-body"), node("h3", "Discussion"), comments, form);
}
function renderCommunity(filter = $("communitySearch")?.value || "") {
  const root = $("communityGrid"); if (!root) return;
  root.replaceChildren();
  const query = filter.trim().toLowerCase();
  communityNotes.filter((item) => !query || `${item.name} ${item.subject} ${item.detail}`.toLowerCase().includes(query)).forEach((item) => {
    const card = node("article", undefined, "community-card"); card.onclick = () => openCommunityPost(item); card.tabIndex = 0; card.onkeydown = (event) => { if (event.key === "Enter") openCommunityPost(item); };
    card.append(node("div", item.name.slice(0, 1), "avatar"), node("span", item.tag, "note-tag"), node("h2", item.subject), node("p", item.detail));
    const row = node("div", undefined, "community-card-actions");
    row.append(node("small", `${item.name} · ${item.email}`), btn(t("chatOption"), (event) => { event.stopPropagation(); $("communityChat").hidden = false; }, "quiet"));
    card.append(row); root.append(card);
  });
  if (!root.children.length) root.append(node("p", "No community notebooks match that search.", "muted"));
}
function renderResources() {
  const root = $("resourceList"); if (!root) return;
  root.replaceChildren(); $("resourceCount").textContent = String(pages.length);
  if (!pages.length) { root.append(node("p", t("noResources"), "muted")); return; }
  pages.forEach((p) => { const item = node("button", undefined, "resource-item"); item.type = "button"; const kind = p.method === "ocr" ? "OCR" : p.method === "pdf" ? "PDF" : "TEXT"; item.append(node("span", p.method === "ocr" ? "▧" : p.method === "pdf" ? "▥" : "▤", "resource-icon"), node("span", p.name || `${t("page")} ${p.page}`, "resource-name"), node("span", kind, "resource-type")); item.onclick = () => { if (p.method === "pdf") window.open("/media/machine-learning-r17a0534.pdf", "_blank", "noopener"); else { $("edit").hidden = false; $("edit").open = true; $("page-" + p.page)?.focus(); } }; root.append(item); });
}
function installSourcePicker() {
  const form = $("resourceForm"); if (!form || $("sourcePicker")) return;
  const details = document.createElement("details"); details.id = "sourcePicker"; details.className = "source-picker";
  const summary = document.createElement("summary"); summary.innerHTML = '<span class="source-picker-icon" aria-hidden="true">☷</span><span>' + t("addSource") + '</span>'; details.append(summary);
  const options = document.createElement("div"); options.className = "source-options";
  [["◎", "Web"], ["◆", "Google Drive"], ["↗", "Connect an app"]].forEach(([icon, label]) => { const button = document.createElement("button"); button.type = "button"; button.dataset.source = label; button.innerHTML = `<span aria-hidden="true">${icon}</span><span>${label}</span>${label !== "Connect an app" ? '<span class="source-check">✓</span>' : ""}`; button.onclick = () => status(label === "Connect an app" ? "App connections will be available when an account is connected." : `${label} source selection is ready for connection.`); options.append(button); });
  details.append(options); form.prepend(details);
}
function installAccountUI() {
  const tools = document.querySelector(".tools"); if (!tools || $("accountButton")) return;
  const button = document.createElement("button"); button.id = "accountButton"; button.className = "quiet"; button.type = "button"; button.textContent = "Account"; tools.prepend(button);
  const dialog = document.createElement("dialog"); dialog.id = "accountDialog"; dialog.innerHTML = '<form method="dialog" class="account-form"><button class="dialog-close" value="cancel">×</button><p class="overline">YOUR LEARNING PROFILE</p><h2>Personalise your tutor</h2><p>Tell VivaCanvas how you understand best. This preference shapes explanations and chat tone.</p><label>Email<input name="email" type="email" required autocomplete="email"></label><label>Password<input name="password" type="password" minlength="8" required autocomplete="new-password"></label><label>How should your tutor explain things?<textarea name="style" maxlength="1000" required placeholder="For example: use simple language, examples, and encouraging step-by-step guidance."></textarea><div class="account-actions"><button type="button" class="quiet" data-auth="login">Log in</button><button type="submit" class="primary" data-auth="signup">Create account</button></div><p class="account-status" role="status"></p></form>';
  document.body.append(dialog); button.onclick = () => dialog.showModal();
  const submit = async (mode) => { const form = dialog.querySelector("form"), statusNode = dialog.querySelector(".account-status"), body = { email: form.email.value, password: form.password.value, style: { instruction: form.style.value } }; statusNode.textContent = "Saving…"; try { const response = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const data = await response.json(); if (!response.ok) throw Error(data.error); localStorage.setItem("vivacanvas.auth", JSON.stringify(data)); statusNode.textContent = "Profile saved. Your tutor is ready."; button.textContent = data.user.email; } catch (error) { statusNode.textContent = error.message === "exists" ? "That email already has an account. Log in instead." : "Could not save the account. Check the details and try again."; } };
  dialog.querySelector("form").onsubmit = (event) => { event.preventDefault(); submit("signup"); }; dialog.querySelector('[data-auth="signup"]').onclick = () => submit("signup"); dialog.querySelector('[data-auth="login"]').onclick = () => submit("login");
}
function renderTools(answer) {
  if (!$("toolsContent")) return;
  $("toolsEmpty").hidden = Boolean(answer); $("toolsContent").hidden = !answer;
  if (!answer) return;
  $("flashNotes").replaceChildren();
  const flash = answer.steps?.length ? answer.steps.slice(0, 3) : [answer.answer];
  flash.forEach((line, index) => {
    const card = document.createElement("details");
    card.className = "flash-card";
    card.append(node("summary", `Flash card ${index + 1}`));
    card.append(node("p", line, "flash-card-answer"));
    $("flashNotes").append(card);
  });
  $("visualNotes").replaceChildren(
    node("p", answer.visual?.description || t("visualEmpty"), "muted"),
    $("visualVideo"),
  );
  $("sourceNotes").replaceChildren();
  (answer.refs || []).forEach((ref) => $("sourceNotes").append(node("blockquote", `${t("page")} ${ref.page}\n${ref.quote}`)));
  if (!answer.refs?.length) $("sourceNotes").append(node("p", t("sourceEmpty"), "muted"));
}
function openNote(id) {
  const demoScience = [{ page: 1, text: "Class 10 Science — Light\nReflection happens when light bounces from a surface. The angle of incidence equals the angle of reflection.", method: "text" }, { page: 2, text: "Class 10 Science — Electricity\nCurrent is the flow of electric charge. Ohm's law relates voltage, current and resistance: V = I × R.", method: "text" }, { page: 3, text: "Class 10 Science — Chemical reactions\nA chemical reaction forms new substances. Look for a colour change, gas, temperature change or precipitate.", method: "text" }];
  const demoMl = [{ page: 1, text: "Machine Learning Basics — Features and labels\nA feature is an input used by a model. A label is the outcome the model learns to predict.", method: "text" }, { page: 2, text: "Machine Learning Basics — Learning types\nSupervised learning uses labelled examples. Unsupervised learning finds patterns in data without labels.", method: "text" }, { page: 3, text: "Machine Learning Basics — Evaluation\nUse a validation set to check generalisation. Accuracy, precision and recall measure different kinds of performance.", method: "text" }, { page: 4, name: "Machine Learning (R17A0534) textbook", text: "Machine Learning (R17A0534) textbook resource. Use the prepared notes above for grounded answers.", method: "pdf" }];
  const note = id === "sample-seasons" ? { id, title: t("seasons"), resources: [], updated: new Date().toISOString(), sample: true } : id === "demo-science" ? { id, title: "Class 10 Science", resources: demoScience, updated: new Date().toISOString(), demo: true, lastQuestion: "Explain reflection and refraction with an example." } : id === "demo-ml" ? { id, title: "Machine Learning Basics", resources: demoMl, updated: new Date().toISOString(), demo: true, lastQuestion: "What is the difference between supervised and unsupervised learning?" } : noteStore().find((item) => item.id === id);
  activeNote = note || { id: crypto.randomUUID(), title: t("newNoteLabel"), resources: [], updated: new Date().toISOString() };
  pages = (activeNote.resources || []).map((p) => ({ ...p })); history = []; current = null; sourceFile = null; pasted = pages[0]?.method === "text" ? pages[0].text : "";
  $("homeView").hidden = true; $("workspaceView").hidden = false; $("noteTitle").textContent = activeNote.title; $("workspaceLabel").textContent = activeNote.title; $("chatEmpty").hidden = false; $("result").hidden = true; $("introVideo").hidden = activeNote.id !== "demo-ml"; $("visualVideo").hidden = activeNote.id !== "demo-ml"; drawPages(); renderTools(null); if (activeNote.sample) $("question").value = t("seasons"); else if (activeNote.demo) $("question").value = activeNote.lastQuestion; $("question").focus();
}
function goHome() { persistNote(); $("workspaceView").hidden = true; $("homeView").hidden = false; $("workspaceLabel").textContent = t("libraryTitle"); renderNotes(); }
$("newNote").onclick = () => openNote(null);
$("backHome").onclick = goHome;
$("renameNote").onclick = () => { const title = window.prompt(t("renamePrompt"), activeNote?.title || t("newNoteLabel")); if (title?.trim()) { activeNote.title = title.trim(); $("noteTitle").textContent = activeNote.title; $("workspaceLabel").textContent = activeNote.title; persistNote(); } };
document.querySelectorAll(".suggestion").forEach((button) => button.onclick = () => { $("question").value = button.dataset.question; submit(); });
$("communityTab").onclick = () => { $("homeView").hidden = true; $("workspaceView").hidden = true; $("communityView").hidden = false; $("workspaceLabel").textContent = t("communityTitle"); renderCommunity(); };
$("backHome").onclick = () => { goHome(); $("communityView").hidden = true; };
$("headerSearch").onfocus = () => { $("homeView").hidden = true; $("workspaceView").hidden = true; $("communityView").hidden = false; $("workspaceLabel").textContent = t("communityTitle"); };
$("headerSearch").oninput = (event) => { $("communitySearch").value = event.target.value; renderCommunity(event.target.value); };
$("chatTop").onclick = () => { $("communityView").hidden = false; $("homeView").hidden = true; $("workspaceView").hidden = true; $("communityChat").hidden = false; $("workspaceLabel").textContent = t("chatOption"); };
$("closeChat").onclick = () => { $("communityChat").hidden = true; };
$("communitySearch").oninput = (event) => renderCommunity(event.target.value);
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
// Saved answers remain available inside each learning note through the browser store.
// The sample lesson is available through a seeded note when needed.
let recognition, recorder, recorderStream, audioChunks = [];
$("mic").onclick = async () => {
  if (recorder && recorder.state === "recording") {
    recorder.stop();
    return;
  }
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Error("unsupported");
    recorderStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    status(t("micError"));
    $("question").focus();
    return;
  }
  if (window.MediaRecorder) {
    audioChunks = [];
    recorder = new MediaRecorder(recorderStream);
    recorder.ondataavailable = (event) => event.data.size && audioChunks.push(event.data);
    recorder.onstop = async () => {
      recorderStream?.getTracks().forEach((track) => track.stop());
      const blob = new Blob(audioChunks, { type: recorder.mimeType || "audio/webm" });
      status("Transcribing your question…");
      try { const response = await fetch("/api/speech-to-text", { method: "POST", headers: { "Content-Type": blob.type }, body: blob }); const data = await response.json(); if (!response.ok || !data.text) throw Error("speech"); const area = $("question"); area.value = (area.value + " " + data.text).trim().slice(0, 1500); status(t("transcript")); area.focus(); } catch { status(t("micError")); }
      recorder = null;
      $("submit").disabled = false;
      $("mic").innerHTML = `<span aria-hidden="true">🎙</span>`;
      $("mic").setAttribute("aria-label", t("mic"));
    };
    recorder.start();
    $("submit").disabled = true;
    $("mic").innerHTML = `<span aria-hidden="true">■</span>`;
    $("mic").setAttribute("aria-label", t("stop"));
    status(t("listening"));
    return;
  }
  if (!Rec) { status(t("micOff")); return; }
  recognition = new Rec();
  recognition.lang = $("language").value === "hi" ? "hi-IN" : "en-US";
  recognition.onresult = (e) => { const area = $("question"); area.value = (area.value + " " + e.results[0][0].transcript).trim().slice(0, 1500); status(t("transcript")); area.focus(); };
  recognition.onerror = () => { status(t("micError")); $("question").focus(); };
  recognition.onend = () => {
    recognition = null;
    $("submit").disabled = false;
    $("mic").innerHTML = `<span aria-hidden="true">🎙</span>`;
    $("mic").setAttribute("aria-label", t("mic"));
  };
  try {
    recognition.start();
    $("submit").disabled = true;
    $("mic").innerHTML = `<span aria-hidden="true">■</span>`;
    $("mic").setAttribute("aria-label", t("stop"));
    status(t("listening"));
  } catch {
    recognition = null;
    status(t("micError"));
  }
};
window.addEventListener("offline", () => status(t("offline")));
localize();
installAccountUI();
if (!navigator.onLine) status(t("offline"));
speech?.getVoices();
if (speech) speech.onvoiceschanged = () => speech.getVoices();
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
