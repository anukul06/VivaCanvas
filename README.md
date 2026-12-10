# VivaCanvas

VivaCanvas is an accessible bilingual learning notebook. Create one note per subject, keep resources on the left, ask questions in the centre, and collect flash notes, visual explanations and cited passages on the right. Upload a worksheet, photograph or scan, paste notes, or enter a topic. The app grounds answers in the material you add and keeps your notes in the browser so you can return to them later.

## Run

Use Node.js **22.13+** and npm. From this folder:

```sh
npm ci
npm start
```

Open http://localhost:3000. Choose **Create new note**, give it a subject name, and add a PDF, image, or pasted text from the left panel. Ask a question in the centre and choose **Get answer**. The right panel collects study aids from the latest answer. **Why do the seasons change?** is available as a prepared sample note; it does not require a model provider. Arbitrary questions require a configured model. The original computer networks practice lesson remains at [/viva/](http://localhost:3000/viva/).

### Enable live generation

Copy `.env.example` to `.env`. Set `MODEL_BASE_URL` to a trusted OpenAI-compatible **v1** endpoint, `MODEL_NAME` to the model ID, and `MODEL_API_KEY` for a remote HTTPS provider. Use a model that supports chat completions with JSON Schema responses. Restart Node after changing the configuration. Provider support for schema constraints can vary.

For the reproducible local configuration, install llama.cpp and download the Llama 3 8B Instruct Q4_0 model (about 4.7 GB). On a Mac with Homebrew:

```sh
brew install llama.cpp
mkdir -p "$HOME/Library/Caches/vivacanvas"
curl -fL --retry 2 'https://registry.ollama.ai/v2/library/llama3/blobs/sha256:6a0746a1ec1aef3e7ec53868f220ff6e389f6f8ef87a01d77c96807de94ca2aa' -o "$HOME/Library/Caches/vivacanvas/ready.gguf"
llama-server -m "$HOME/Library/Caches/vivacanvas/ready.gguf" --alias vivacanvas --host 127.0.0.1 --port 8085 -c 8192 -np 1 --cache-ram 128 --no-webui --log-disable
```

In another terminal, from the project directory, run:

```sh
cp .env.example .env
npm start
```

Other platforms can use a supported llama.cpp binary and adjust the model path. [Model and license](https://ollama.com/library/llama3) · [Provider API](https://platform.openai.com/docs/api-reference/chat/create).

For Node hosting, use `npm ci --omit=dev` as the build command and `npm start` as the start command. Supply the model variables on the host. Express binds to `0.0.0.0` and respects `PORT`. Use HTTPS for service workers and microphone access outside localhost.

## 90-second demo

| Time    | Action                                                                                                                                                            |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0–20 s  | Choose **Create new note**, name it “Physics”, and use **Paste notes** or upload `demo/worksheet-120.pdf` in the Resources panel. |
| 20–45 s | Ask “What is the answer to question 2?” and choose **Get answer**. Read the answer and inspect the flash notes, visual explanation and sources on the right. |
| 45–70 s | Return to **My notes**, reopen the note, and ask a follow-up in English or Hindi. The note and its resources remain available in this browser. |
| 70–90 s | Open the prepared **Why do the seasons change?** note to see the visual-learning flow without configuring a model. |

Model and OCR latency vary by device. To test grounding, repeat with `worksheet-160.pdf` for 20 m/s. Use `covered-time.jpg` with no question, then supply “The time is 8 seconds.” The Hindi course excerpt, attribution, task and expected answer are in [demo/SOURCES.md](demo/SOURCES.md).

## Verify

```sh
npm test
npm run test:browser
npm run test:live
```

Browser tests require installed Google Chrome, or `CHROME_PATH` set to a compatible executable. All suites start their own app server. Live checks use the model configured in `.env` and send the included demo materials. Run one or more journeys with e.g. `node scripts/live-check.js BC`. See [acceptance evidence and learner-test protocol](EVIDENCE.md).

## Data handling and limits

- Uploads accept PDF, JPEG and PNG up to 8 MiB, eight pages, 20 MP per photo and 16,000 extracted characters. PDF.js extracts native text page by page. Scanned pages and photographs use local English/Hindi Tesseract OCR. Extracted pages can be corrected before asking again.
- Original uploads and extracted text live in server memory during processing. The app does not log documents or answers. Temporary OCR language files contain recognizer weights only. The model receives page text, the current question, language, reading level, the preceding structured answer when available, and up to six prior question/answer pairs. Remote providers apply their own retention policies. The documented loopback setup keeps model requests on the machine.
- Numbered exercise lists use the original worksheet numbers. For unambiguous metre/second exercises, the server computes the numeric result and the model supplies interpretation and visual labels. Other questions use model-generated structured answers. Source excerpts must match the declared page after whitespace normalization. Provenance checks cannot establish that every scientific conclusion or translation is correct. OCR can misread handwriting, complex layouts and mathematical notation. Figures are not interpreted by a vision model. Learners can describe a figure, correct a page, or choose a clearer copy.
- Visuals and speech draw on the same answer. A local browser voice must support the section language. Dictation availability and audio processing depend on the browser’s speech provider. Playback starts on request. All sections have text equivalents.
- The browser caches the public app shell for offline use. Drafts and recent turns stay in memory. **Save for offline reading** stores only the chosen answer, its question, visual data, and cited excerpts in this browser. **Saved answers → Delete** removes it. New generation needs a connection to the app and model.
