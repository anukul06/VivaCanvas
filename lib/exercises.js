// Preserve the printed question number and original page even when the model
// misreads a reference in a language different from that of the worksheet.
const digits = (s) =>
  s.replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 2406));
export function exercises(pages) {
  return pages.flatMap((p) => {
    const found = [
      ...p.text.matchAll(
        /^(?:[ \t]*(?:question|प्रश्न|Q)\s*)?([\d०-९]+)\s*[.):]\s+(.+)/gim,
      ),
    ];
    return found
      .map((m, i) => ({
        number: digits(m[1]),
        page: p.page,
        quote: p.text
          .slice(m.index, found[i + 1]?.index)
          .trim()
          .replace(/\s*\nPage \d+\s*$/i, "")
          .trim(),
      }))
      .filter((item) =>
        /[?？]|\b(?:find|solve|calculate|explain|define|describe|identify|compare|what|why|which|how|determine|prove|show that)\b|क्या|क्यों|ज्ञात|बताइए|समझाइए|गणना/i.test(
          item.quote,
        ),
      );
  });
}
export function resolveExercise(input) {
  const list = exercises(input.pages);
  const numbered = (q) =>
    digits(q)
      .match(
        /(?:question|exercise|प्रश्न|सवाल|\bq)\s*(?:number|नंबर|संख्या|no\.?)?\s*[#.:]?\s*(\d+)|^(\d+)[.):]/i,
      )
      ?.slice(1)
      .find(Boolean);
  const number =
    numbered(input.question) ||
    [...input.history]
      .reverse()
      .map((turn) => numbered(turn.question))
      .find(Boolean);
  const selected = number ? list.filter((x) => x.number === number) : list;
  return selected.length === 1 ? selected[0] : null;
}
// Expose exact arithmetic to the tutor only for explicit, unambiguous SI inputs.
export function speedFact(item, question) {
  if (!item || !/average speed/i.test(item.quote)) return null;
  const distances = [
    ...item.quote.matchAll(/\b(\d+(?:\.\d+)?)\s*(?:metres?|meters?)\b/gi),
  ];
  const clock = [...item.quote.matchAll(/\b(\d+(?:\.\d+)?)\s*seconds?\b/gi)];
  if (distances.length !== 1 || clock.length > 1) return null;
  let time = clock[0]?.[1],
    correction = false;
  if (!time && /\b(?:minutes?|hours?|milliseconds?)\b/i.test(item.quote))
    return null;
  if (!time) {
    const fixed =
      /^(?:(?:the )?time (?:is|was) )?(\d+(?:\.\d+)?)\s*(?:seconds?|सेकंड)[.!।]?$/i.exec(
        digits(question.trim()),
      );
    if (fixed) {
      time = fixed[1];
      correction = true;
    }
  }
  if (!time || !Number(time))
    return { distance: distances[0][1], missing: "time in seconds" };
  return {
    distance: distances[0][1],
    time,
    correction,
    speed: Number((+distances[0][1] / +time).toPrecision(8)),
    unit: "m/s",
  };
}
