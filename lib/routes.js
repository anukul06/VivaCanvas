import express from "express";
import { extract, limits } from "./extract.js";
import { generate, task, modelConfig } from "./answer.js";
import { createUser, signIn, updateStyle, session, userFor, publicUser, listNotes, saveNote, addMessage, listMessages } from "./store.js";

export const api = express.Router();
const auth = (req, res, next) => { const user = userFor(req.headers.authorization?.replace(/^Bearer\s+/i, "")); if (!user) return res.status(401).json({ error: "auth" }); req.user = user; next(); };
api.post("/auth/signup", express.json({ limit: "20kb" }), (req, res) => { try { const user = createUser(req.body?.email || "", req.body?.password || "", req.body?.style || {}); res.status(201).json({ user, token: session(user) }); } catch (e) { res.status(e.message === "exists" ? 409 : 400).json({ error: e.message === "exists" ? "exists" : "credentials" }); } });
api.post("/auth/login", express.json({ limit: "20kb" }), (req, res) => { try { const user = signIn(req.body?.email || "", req.body?.password || ""); res.json({ user, token: session(user) }); } catch { res.status(401).json({ error: "credentials" }); } });
api.get("/auth/me", auth, (req, res) => res.json({ user: publicUser(req.user) }));
api.patch("/auth/style", auth, express.json({ limit: "20kb" }), (req, res) => res.json({ user: updateStyle(req.user.id, req.body?.style || {}) }));
api.get("/notes", auth, (req, res) => res.json({ notes: listNotes(req.user.id) }));
api.post("/notes", auth, express.json({ limit: "100kb" }), (req, res) => res.status(201).json({ note: saveNote(req.user.id, req.body || {}) }));
api.get("/notes/:id/messages", auth, (req, res) => res.json({ messages: listMessages(req.user.id, req.params.id) }));
api.post("/notes/:id/messages", auth, express.json({ limit: "20kb" }), (req, res) => res.status(201).json({ message: addMessage(req.user.id, req.params.id, req.body || {}) }));
api.get("/capabilities", (_req, res) =>
  res.json({ configured: Boolean(modelConfig()) }),
);
let reading = 0;
api.post(
  "/extract",
  express.raw({ type: "application/octet-stream", limit: limits.bytes }),
  async (req, res) => {
    if (reading >= 2) return res.status(429).json({ error: "busy" });
    reading++;
    res.type("application/x-ndjson");
    const send = (obj) => {
      if (!res.destroyed) res.write(JSON.stringify(obj) + "\n");
    };
    try {
      const pages = await extract(req.body, (page, total) => {
        if (res.destroyed) throw Error("closed");
        send({ page, total });
      });
      send({ pages });
    } catch (e) {
      send({
        error: ["size", "length", "pages", "format"].includes(e.message)
          ? e.message
          : "unreadable",
      });
    } finally {
      reading--;
      res.end();
    }
  },
);
api.post("/answer", express.json({ limit: "150kb" }), async (req, res) => {
  const input = task.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "input" });
  try {
    res.json(await generate(input.data));
  } catch (e) {
    res.status(e.message === "setup" ? 503 : 502).json({
      error: ["setup", "validation"].includes(e.message)
        ? e.message
        : "provider",
    });
  }
});
api.post("/speech-to-text", express.raw({ type: /^audio\//, limit: "12mb" }), async (req, res) => {
  if (!process.env.ELEVENLABS_API_KEY) return res.status(503).json({ error: "speech_setup" });
  try {
    const form = new FormData();
    form.append("file", new Blob([req.body], { type: req.headers["content-type"] || "audio/webm" }), "vivacanvas.webm");
    form.append("model_id", process.env.ELEVENLABS_STT_MODEL || "scribe_v3");
    const response = await fetch("https://api.elevenlabs.io/v1/speech-to-text", { method: "POST", headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY }, body: form });
    const data = await response.json();
    if (!response.ok) return res.status(502).json({ error: "speech_provider" });
    res.json({ text: data.text || "" });
  } catch { res.status(502).json({ error: "speech_provider" }); }
});
