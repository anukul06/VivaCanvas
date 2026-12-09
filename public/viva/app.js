const $ = (id) => document.getElementById(id);
const samples = [
  "IP handles retransmission because the network layer guarantees delivery.",
  "TCP retransmits missing data. IP is best-effort and does not guarantee delivery.",
];
const colors = [
  "#b4a2ef",
  "#9faee6",
  "#9bcbdc",
  "#96cfbf",
  "#bbd48f",
  "#edd28d",
  "#ecab92",
];
const key = "vivacanvas.packet-loss.v1";
const initial = () => ({
  step: 0,
  drafts: ["", ""],
  first: "",
  firstVerdict: "",
  final: "",
  response: null,
});
let state = initial();
try {
  const saved = JSON.parse(sessionStorage.getItem(key));
  if (saved && [0, 1, 2].includes(saved.step) && Array.isArray(saved.drafts))
    state = saved;
} catch {}
function save() {
  try {
    sessionStorage.setItem(key, JSON.stringify(state));
  } catch {}
}
let lesson;
const content = $("content");
function element(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function button(text, cls, click) {
  const node = element("button", text, cls);
  node.type = "button";
  node.onclick = click;
  return node;
}
function diagram() {
  $("layers").replaceChildren();
  lesson.layers.forEach((name, i) => {
    const li = element("li");
    const focus =
      state.step > 0 && state.response.highlightLayers.includes(7 - i);
    if (focus) li.className = "focused";
    // Static SVG geometry; lesson labels and learner text use textContent.
    li.innerHTML = `<svg aria-hidden="true" viewBox="0 0 116 60"><g stroke="#434556" stroke-width="1.25" stroke-linejoin="round"><path fill="${colors[i]}" d="M3 25 59 4 113 24 57 46Z"/><path fill="${colors[i]}" d="m3 25 54 21 56-22v8L57 54 3 33Z"/><path fill="#252538" opacity=".16" d="m57 46 56-22v8L57 54Z"/><path fill="none" d="M57 46v8"/><path fill="none" opacity=".55" d="m13 25 46-17 43 16-45 17Z"/></g></svg>`;
    const label = element("div", undefined, "layername");
    label.append(element("small", "LAYER 0" + (7 - i)), name);
    if (focus) label.append(element("em", "IN FOCUS"));
    li.append(label);
    $("layers").append(li);
  });
  $("legend").textContent = state.step
    ? "Layers 3 and 4 in focus"
    : "All seven layers shown";
}
function answerCard(title, text) {
  const card = element("div", undefined, "answer");
  card.append(element("h3", title), element("p", text));
  return card;
}
function render(focus = false) {
  const s = state.step;
  diagram();
  Array.from($("steps").children).forEach((li, i) =>
    i === s
      ? li.setAttribute("aria-current", "step")
      : li.removeAttribute("aria-current"),
  );
  $("phase").textContent = ["ATTEMPT 01", "ATTEMPT 02", "LESSON REVIEW"][s];
  $("worktitle").textContent = [
    "Explain your thinking",
    "Try your explanation again",
    "Review your reasoning",
  ][s];
  content.replaceChildren();
  if (s === 2) {
    const cards = element("div", undefined, "compare");
    cards.append(answerCard("First explanation", state.first));
    if (state.final)
      cards.append(answerCard("Second explanation", state.final));
    const message =
      state.final &&
      state.response.verdict === "correct" &&
      state.firstVerdict === "misconception"
        ? "You corrected the mix-up and identified TCP as the protocol that retransmits missing data."
        : state.response.message;
    const ref = element("div", undefined, "reference");
    ref.append(
      element("h3", "Reference explanation"),
      element("p", state.response.explanation),
    );
    content.append(
      cards,
      element("p", message, "result"),
      ref,
      button("Start over", "primary", () => {
        state = initial();
        save();
        render(true);
        $("status").textContent = "Lesson restarted.";
      }),
    );
  } else {
    if (s)
      content.append(
        answerCard("Your first explanation", state.first),
        element(
          "p",
          "In focus · Layer 3 Network + Layer 4 Transport",
          "summary",
        ),
      );
    content.append(
      element("p", s ? state.response.message : lesson.question, "question"),
    );
    const form = element("form");
    const label = element(
      "label",
      s ? "Your revised explanation" : "Your explanation",
    );
    label.htmlFor = "answer";
    const input = element("textarea");
    input.id = "answer";
    input.maxLength = 1000;
    input.required = true;
    input.placeholder = "Write your reasoning here…";
    input.value = state.drafts[s];
    const count = element("div", undefined, "count");
    function update() {
      state.drafts[s] = input.value;
      save();
      count.textContent = input.value.length + " / 1,000";
      input.setCustomValidity("");
    }
    update();
    input.oninput = update;
    const sample = button("Load sample answer", "sample", () => {
      input.value = samples[s];
      update();
      input.focus();
    });
    const submit = element("button", "Check my explanation", "primary");
    const actions = element("div", undefined, "actions");
    actions.append(sample, submit);
    form.append(label, input, count, actions);
    content.append(form);
    form.onsubmit = async (event) => {
      event.preventDefault();
      const answer = input.value.trim();
      if (!answer) {
        input.setCustomValidity("Write an explanation first.");
        input.reportValidity();
        return;
      }
      submit.disabled = sample.disabled = true;
      input.readOnly = true;
      submit.textContent = "Checking…";
      $("status").textContent = "Checking your explanation…";
      try {
        const response = await fetch("/api/feedback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lessonId: lesson.id, answer, attempt: s + 1 }),
          signal: AbortSignal.timeout(12000),
        });
        if (!response.ok) throw Error();
        const result = await response.json();
        if (s === 0) {
          state.first = answer;
          state.firstVerdict = result.verdict;
        } else state.final = answer;
        state.response = result;
        state.step = s === 1 || result.verdict === "correct" ? 2 : 1;
        save();
        render(true);
        $("status").textContent =
          state.step === 1
            ? "Feedback ready. Revise your explanation."
            : "Review ready.";
      } catch {
        submit.disabled = sample.disabled = false;
        input.readOnly = false;
        submit.textContent = "Try again";
        $("status").textContent =
          "Could not check your answer. Your text is saved here. Try again.";
      }
    };
  }
  if (focus) $("worktitle").focus();
}
async function load() {
  content.replaceChildren();
  $("status").textContent = "Loading lesson…";
  try {
    const res = await fetch("/api/lesson", {
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) throw Error();
    lesson = await res.json();
    $("title").textContent = lesson.title;
    render();
    $("status").textContent = "";
  } catch {
    $("status").textContent = "Could not load the lesson.";
    content.append(button("Retry loading", "primary", load));
  }
}
load();
