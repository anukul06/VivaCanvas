import express from "express";
import { extract, limits } from "./extract.js";
import { generate, task, modelConfig } from "./answer.js";

export const api = express.Router();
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
