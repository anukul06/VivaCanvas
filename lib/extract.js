import { mkdtemp, copyFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { createWorker } from "tesseract.js";
import { imageSize } from "image-size";

const require = createRequire(import.meta.url);
export const limits = {
  bytes: 8 * 1024 * 1024,
  pages: 8,
  text: 16000,
  pixels: 20000000,
};
export class InputError extends Error {}
export async function extract(bytes, progress) {
  if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > limits.bytes)
    throw new InputError("size");
  const { createCanvas, loadImage } = await import("@napi-rs/canvas");
  let worker, loading, langPath;
  async function recognize(canvas) {
    // Suppress pale ruled lines and paper texture before page segmentation.
    const ctx = canvas.getContext("2d");
    const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const px = frame.data;
    for (let i = 0; i < px.length; i += 4) {
      const lum = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
      const gray = lum > 185 ? 255 : Math.round(lum);
      px[i] = px[i + 1] = px[i + 2] = gray;
    }
    ctx.putImageData(frame, 0, 0);
    const image = canvas.toBuffer("image/png");
    if (!worker) {
      langPath = await mkdtemp(join(tmpdir(), "vivacanvas-ocr-"));
      await Promise.all(
        ["eng", "hin"].map((code) =>
          copyFile(
            require.resolve(
              "@tesseract.js-data/" +
                code +
                "/4.0.0_best_int/" +
                code +
                ".traineddata.gz",
            ),
            join(langPath, code + ".traineddata.gz"),
          ),
        ),
      );
      worker = await createWorker("eng+hin", 1, {
        langPath,
        cacheMethod: "none",
        errorHandler: () => {},
      });
      await worker.setParameters({ tessedit_pageseg_mode: "3" });
    }
    const { data } = await worker.recognize(image, {}, { blocks: true });
    // Flag uncertain numeric tokens rather than silently substituting a digit.
    const lines = (data.blocks ?? []).flatMap((b) =>
      b.paragraphs.flatMap((p) =>
        p.lines.map((l) =>
          l.words
            .map((w) =>
              /[0-9०-९]/.test(w.text) && w.confidence < 52 ? "[?]" : w.text,
            )
            .join(" "),
        ),
      ),
    );
    return (lines.join("\n") || data.text).trim();
  }
  try {
    const pages = [];
    if (bytes.subarray(0, 5).toString() === "%PDF-") {
      const { getDocument, OPS } = await import("pdfjs-dist/legacy/build/pdf.mjs");
      loading = getDocument({
        data: new Uint8Array(bytes),
        isEvalSupported: false,
        useSystemFonts: true,
        maxImageSize: limits.pixels,
        useWorkerFetch: false,
      });
      const pdf = await loading.promise;
      if (pdf.numPages > limits.pages) throw new InputError("pages");
      for (let page = 1; page <= pdf.numPages; page++) {
        progress(page, pdf.numPages);
        const sheet = await pdf.getPage(page);
        const content = await sheet.getTextContent();
        let text = content.items
          .filter((i) => typeof i.str === "string")
          .map((i) => i.str + (i.hasEOL ? "\n" : " "))
          .join("")
          .trim();
        let method = "text";
        // A scanned sheet may also have a selectable page number or header.
        const sparse = text.replace(/\s/g, "").length < 100;
        const imageOps = [OPS.paintImageXObject, OPS.paintInlineImageXObject];
        const scanWithHeader =
          sparse &&
          (await sheet.getOperatorList()).fnArray.some((op) =>
            imageOps.includes(op),
          );
        if (!text || scanWithHeader) {
          const normal = sheet.getViewport({ scale: 1 });
          const viewport = sheet.getViewport({
            scale: Math.min(2.5, 2000 / Math.max(normal.width, normal.height)),
          });
          const canvas = createCanvas(
            Math.ceil(viewport.width),
            Math.ceil(viewport.height),
          );
          await sheet.render({
            canvasContext: canvas.getContext("2d"),
            viewport,
            canvas,
          }).promise;
          text = (await recognize(canvas)) || text;
          method = "ocr";
        }
        pages.push({ page, text, method });
        sheet.cleanup();
      }
    } else {
      const meta = imageSize(bytes);
      if (
        !["jpeg", "jpg", "png"].includes(meta.type) ||
        meta.width * meta.height > limits.pixels
      )
        throw new InputError("format");
      progress(1, 1);
      const img = await loadImage(bytes);
      const scale = Math.min(1, 2200 / Math.max(img.width, img.height));
      const canvas = createCanvas(
        Math.ceil(img.width * scale),
        Math.ceil(img.height * scale),
      );
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      pages.push({ page: 1, text: await recognize(canvas), method: "ocr" });
    }
    if (pages.reduce((n, p) => n + p.text.length, 0) > limits.text)
      throw new InputError("length");
    return pages;
  } finally {
    await worker?.terminate();
    await loading?.destroy();
    if (langPath) await rm(langPath, { recursive: true, force: true });
  }
}
