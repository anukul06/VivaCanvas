# Acceptance evidence

The UI checks run in installed Chrome against Express. The sample opens without a model and has its own label. Live checks use the local Llama 3 8B Instruct model through llama.cpp. No hosted model or student account is required for this configuration.

## Observed journeys

| Journey                     | What the UI check established                                                                                                                                                                                                                                                                                                                                                          |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A · Worksheet in Hindi      | Changing the page-2 distance from 120 m to 160 m changed the answer from 15 m/s to 20 m/s. Both cited buttons reached the editable text of page 2. The server computes the quotient; the live model generates the interpretation and visual labels.                                                                                                                                    |
| B · Photographed notes      | The one-exercise JPEG produced a solution. A second JPEG exposed questions 3 and 7 as buttons; choosing 7 yielded 12 m/s. OCR retained 120 metres in the covered-time image, asked for the time, and accepted 8 seconds to produce 15 m/s.                                                                                                                                             |
| C · Topic and follow-up     | The live model generated a seasons diagram and a text equivalent. Switching to simpler Hindi preserved the tilted-axis explanation. The independent evaporation/boiling check produced a comparison of surface evaporation and vapor formation within a boiling liquid.                                                                                                                |
| D · Keyboard                | Tab and Enter reached the chooser, submitted the question, reached the focused result heading, operated read-aloud, pause, resume and stop, and landed in the cited page. Chrome reported active English synthesis. The WCAG A/AA axe scan passed on the answer view after the text-size control’s accessible name was fixed. Manual speech and screen-reader checks are listed below. |
| E · Recovery and offline    | A denied microphone and failed answer request preserved the draft. A saved answer opened after an offline reload with its visual description and could be deleted.                                                                                                                                                                                                                     |
| F · Hindi learning material | The Hindi Wikibooks monitor excerpt was pasted through the UI and answered in Hindi. The result identified the monitor’s display function and linked to the supplied Hindi source text.                                                                                                                                                                                                |

Earlier runs exposed wrong exercise selection, incorrect model arithmetic, an incorrect evaporation comparison, uneven Hindi phrasing and invalid optional visual data. The app now selects printed exercise numbers, checks supported arithmetic, supplies reviewed context for the two tested science topics and validates visual data before display. Other topics and translations can still contain errors.

A statement-only passage about shadows also produced a main idea and suggested questions. Its live answer reopened after an offline reload. A fresh lockfile installation passed all 22 Node tests. With the model configuration removed in a separate test server, the UI preserved a new question, reported the setup issue, and still opened the explicitly labeled sample.

## Accessibility and connectivity

- **Automated browser checks** cover keyboard focus, native question entry, native file-chooser activation, page links to editable source text, speech controls, Hindi interface labels and draft recovery. Playwright supplies the selected file to the native chooser. A separate test denies the microphone permission and checks the typed draft remains editable.
- **Speech** was exercised with actual English and Hindi browser synthesis voices. The browser reported active speech in both languages. Human listening for pronunciation and intelligibility is pending.
- **Offline** was checked in Chrome’s disconnected network mode. A saved answer and its visual description reopened after a full reload. Deletion removed the saved entry. This is browser-level disconnection on the test machine.
- **Display** was checked at a 360 CSS pixel mobile viewport and in an isolated Chrome profile at actual 200% browser zoom (800 pixel window, 400 CSS pixel layout). The page reflowed without horizontal scrolling.
- **Manual assistive technology** remains open. VoiceOver is installed on the test host. macOS reported that native accessibility automation is not authorized for this process. Keyboard and browser accessibility-tree checks do not establish what a VoiceOver user actually hears. A human verifier should repeat the native file dialog, page announcements, answer focus, source navigation, voice controls and failed-request recovery with their usual screen reader.
- **Other coverage limits** include physical low-end Android hardware, genuine camera captures of handwriting, successful live microphone transcription and hosted-provider deployment. The photographed-note fixtures are JPEG simulations. A mock provider failure is used only in the recovery test.

## Planned learner evaluation

No learners have participated. With consent, recruit blind or low-vision learners who already use their preferred screen reader or magnification. Use two comparable worksheets with different values and layout, the same task wording, and the learner's preferred answer language. Record only an anonymous ID and the metrics below. Obtain separate consent before retaining any recording or work sample.

Alternate which method comes first and counterbalance which worksheet is used with each method. Starting at file selection, time the learner until they state the answer and locate its source. Record requests for help and whether the task was completed independently. Give the same comprehension follow-up under both conditions. Award one point each for a correct result with units, a correct explanation of the operation, and locating the supporting passage (0–3 total).

| Participant | Method | Task / order | Time to correct answer | Independent? | Comprehension / 3 | Assistance or barrier |
| ----------- | ------ | ------------ | ---------------------- | ------------ | ----------------- | --------------------- |
|             |        |              |                        |              |                   |                       |

Report observed sample size, paired differences, incomplete tasks and barriers after testing. Do not count automated runs as learner results.
