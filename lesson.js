export const lesson = {
  id: "packet-loss",
  title: "When packets go missing",
  question:
    "Some data is lost on its way to the receiver. Does IP or TCP handle retransmission, and why?",
  layers: [
    "Application",
    "Presentation",
    "Session",
    "Transport",
    "Network",
    "Data Link",
    "Physical",
  ],
};

const hint = "Which protocol can detect that data is missing and resend it?";
const explanation =
  "IP provides best-effort delivery. Packets can be lost along the way. TCP uses acknowledgments to track delivery and retransmits missing data so the receiver can reconstruct a reliable, ordered stream.";

// Match complete, supported clauses. Unknown clauses may qualify or contradict
// a recognized claim, so they keep the overall verdict uncertain.
function readClaims(answer) {
  const claims = new Set();
  let previousAction = "";
  const clauses = answer
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/doesn't/g, "does not")
    .replace(/best-effort/g, "best effort")
    .trim()
    .split(/(?:[.;,!]+|\b(?:because|but|whereas|while|and)\b)/);
  for (let clause of clauses.map((part) => part.trim()).filter(Boolean)) {
    if (
      /^(?:does not|never) guarantee delivery$/.test(clause) &&
      previousAction === "ip:best"
    ) {
      claims.add("ip:best");
      continue;
    }
    const priorProtocol = previousAction.split(":")[0];
    if (priorProtocol && /^it /.test(clause))
      clause = clause.replace(/^it /, priorProtocol + " ");
    const match = /^(tcp|ip|the network layer|the transport layer) (.+)$/.exec(
      clause,
    );
    if (!match) {
      claims.add("unknown");
      previousAction = "";
      continue;
    }
    const protocol = /^(ip|the network layer)$/.test(match[1]) ? "ip" : "tcp";
    const verb = match[2];
    let action = "";
    if (
      /^(?:(?:does not|never) (?:retransmit|resend))(?: (?:missing |lost )?(?:packets|data|segments))?$/.test(
        verb,
      )
    )
      action = "noresend";
    else if (
      /^(?:(?:retransmits?|resends?)(?: (?:the )?(?:missing |lost )?(?:packets|data|segments))?|(?:handles|performs|is responsible for) retransmission)$/.test(
        verb,
      )
    )
      action = "resend";
    else if (
      verb === "does not" &&
      /:(?:noresend|resend)$/.test(previousAction)
    )
      action = "noresend";
    else if (verb === "does" && /:(?:noresend|resend)$/.test(previousAction))
      action = "resend";
    else if (
      /^(?:is best effort|provides best effort delivery|does not guarantee delivery)$/.test(
        verb,
      )
    )
      action = "best";
    else if (/^(?:guarantees delivery|provides reliable delivery)$/.test(verb))
      action = "reliable";
    else if (
      protocol === "tcp" &&
      /^uses acknowledg(?:e)?ments(?: to (?:track delivery|detect (?:missing|lost) (?:data|packets)))?$/.test(
        verb,
      )
    )
      action = "ack";
    previousAction = action ? protocol + ":" + action : "";
    claims.add(previousAction || "unknown");
  }
  return claims;
}

export function feedback(answer, attempt) {
  const c = readClaims(answer);
  const tcp = c.has("tcp:resend");
  const ipError = c.has("ip:resend") || c.has("ip:reliable");
  const conflict =
    (tcp && (ipError || c.has("tcp:noresend") || c.has("tcp:best"))) ||
    (c.has("ip:noresend") && c.has("ip:resend")) ||
    (c.has("ip:best") && c.has("ip:reliable"));
  let verdict = "unclear";
  if (!conflict && !c.has("unknown")) {
    if (tcp) verdict = "correct";
    else if (ipError) verdict = "misconception";
  }
  const review = attempt === 2 || verdict === "correct";
  const messages = {
    correct:
      "You correctly identified TCP as the protocol that retransmits missing data.",
    misconception:
      "Your explanation still assigns reliable delivery or retransmission to IP.",
    unclear:
      "Your wording does not clearly establish which protocol retransmits missing data.",
  };
  return {
    verdict,
    highlightLayers: [3, 4],
    message: review ? messages[verdict] : hint,
    ...(review ? { explanation } : {}),
  };
}
