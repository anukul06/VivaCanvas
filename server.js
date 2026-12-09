import express from "express";
import { fileURLToPath, pathToFileURL } from "node:url";
import { lesson, feedback } from "./lesson.js";

import { api } from "./lib/routes.js";
try {
  process.loadEnvFile();
} catch (e) {
  if (e.code !== "ENOENT") throw e;
}
export const app = express();
export default app;
app.disable("x-powered-by");
app.use("/api", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.use("/api", api);
app.get("/api/lesson", (_req, res) => res.json(lesson));
app.post("/api/feedback", express.json({ limit: "16kb" }), (req, res) => {
  const { lessonId, answer, attempt } = req.body ?? {};
  if (
    lessonId !== lesson.id ||
    ![1, 2].includes(attempt) ||
    typeof answer !== "string" ||
    !answer.trim() ||
    answer.length > 1000
  ) {
    return res.status(400).json({
      error:
        "Use the current lesson, attempt 1 or 2, and an answer of 1–1,000 characters.",
    });
  }
  res.json(feedback(answer, attempt));
});
app.use(express.static(fileURLToPath(new URL("./public/", import.meta.url))));
app.use((err, _req, res, _next) =>
  res
    .status(err.status >= 400 && err.status < 500 ? 400 : 500)
    .json({ error: "Unable to process request." }),
);
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  app.listen(Number(process.env.PORT ?? 3000), "0.0.0.0", () =>
    console.log("VivaCanvas is ready."),
  );
}
