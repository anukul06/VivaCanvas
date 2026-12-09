# VivaCanvas

A visual practice viva for first-year engineering students, built for the IBS Hack for Good Education track. The lesson asks students to reason about packet loss, then uses the OSI diagram to guide a second explanation.

## Run locally

Install Node.js 22 or newer and npm. From this folder run:

```sh
npm ci
npm start
```

Open http://localhost:3000. The Express server serves the lesson API and vanilla HTML, CSS, and JavaScript from one origin. The typed lesson needs no account, database, API key, or external assets.

## Verify

```sh
npm test
npm run test:browser
```

The first command uses Node’s built-in test runner for the feedback rubric, API validation, explanation timing, and static assets. The second runs an end-to-end check in locally installed Google Chrome at 1440px and 390px. Set `CHROME_PATH` to a Chrome or Chromium executable if Chrome is installed in a nonstandard location. Both suites start and stop their own local server.

## Deploy

1. Put these files in a repository when ready to publish.
2. Create a Node web service connected to that repository. Use this directory as its root and select Node 22 or newer.
3. Set the build command to `npm ci --omit=dev` and the start command to `npm start`. The service binds to `0.0.0.0` and reads the host’s `PORT`, defaulting to 3000 locally.
4. Open the service URL and run the demo below. Use `GET /api/lesson` as a health check if needed.

## 60-second demo

| Time   | Action                                                                                                  |
| ------ | ------------------------------------------------------------------------------------------------------- |
| 0–10s  | Read the packet-loss question alongside the seven-layer model.                                          |
| 10–20s | Choose **Load sample answer**, read the claim about IP, and choose **Check my explanation**.            |
| 20–35s | Point out Network and Transport in focus. Read the follow-up prompt and the retained first explanation. |
| 35–45s | Load the retry sample, edit it if desired, and check it.                                                |
| 45–60s | Compare both attempts, read the correction and reference, then choose **Start over**.                   |

A correct first attempt opens Review immediately with just that explanation.

## Rubric, privacy, and limitations

Feedback is rule-based and limited to one English lesson. The rules in `lesson.js` recognize affirmative, negated, and selected comparative claims. A supported statement attributing retransmission to TCP can pass. A recognized claim that IP retransmits or guarantees delivery triggers a misconception prompt. A protocol name alone, conflicting claims, or unsupported phrasing receive an unclear verdict. The narrow vocabulary can miss valid paraphrases. This is practice feedback, not a grade.

Answers travel to the server only to evaluate a submission. The app does not log or persist them on the server. Drafts and feedback use browser session storage so a reload in the same tab can resume the lesson. Start over clears both attempts. If session storage is unavailable, progress lasts only while the page is open. Input is typed English. Speech transcription and Telugu are outside this implementation.

## Planned learner test

With consenting first-year learners, collect anonymized first and second attempts separately from this demo. Pair attempts with a random study identifier and remove identifying text. Score both with the same rubric for attributing retransmission to TCP and recognizing IP’s best-effort delivery. Review unsupported paraphrases manually and report first-try successes separately from paired retries. This study has not been run.
