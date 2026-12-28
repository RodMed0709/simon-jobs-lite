# Architecture

One idea explains the code: **the model proposes, plain code checks, the person decides.** The model has no way to write to the resume.

The code says `cv` where the page says "resume".

## Folder map

| Folder | What is there |
|---|---|
| `src/app` | Two pages (`/`, `/editor`) and four routes (`/api/chat`, `/api/import`, `/api/translate`, and `/api/jobs`, which uses no AI). With registration on, also `/account`, `/privacy` and `/api/users`; with measuring on, `/privacy` |
| `src/app/styles` | CSS by area. `tokens.css` has the design variables; `responsive.css` loads last because it overrides the rest |
| `src/components/home` | The front page: upload a file, start from scratch, see the example |
| `src/components/editor` | The editor. `desk.tsx` joins the chat (`chat.tsx`), the list of sections (`outline.tsx`), the page (`sheet.tsx`) and its tools (`toolbar.tsx`) |
| `src/lib/cv` | The resume (`schema.ts`), the operations a proposal can have (`proposal.ts`) and how they are applied (`operations.ts`) |
| `src/lib/ai` | Server only: what the model receives and what is refused from its answers |
| `src/lib/advice` | The three advice buttons: what they send, their cards, and the checks on quotes and on words of a job ad. Shared by browser and server |
| `src/lib/jobs` | Finding openings: the sites we ask, the words taken from the resume and the ranking. No AI. See [JOBS.md](JOBS.md) |
| `src/lib/verify` | Compares facts in the resume with their sources. No AI |
| `src/lib/state` | Browser only: the saved document, the store with undo, and what the chat and proposal cards show |
| `src/lib/import`, `src/lib/export` | Reading PDF and DOCX, and creating them, in the browser |
| `src/lib/photo` | Browser only: reading, cutting and keeping the photo of the "photo" style |
| `src/lib/limits` | Daily counters per address, per account and for the whole site. See [SECURITY.md](SECURITY.md) |
| `src/lib/users` | Registration, off by default: codes by email, sessions, the count of downloads and who pays for the AI. Behind two interfaces, `store.ts` and `mailer.ts`. See [ACCOUNTS.md](ACCOUNTS.md) |
| `src/lib/analytics`, `src/components/analytics` | Google Analytics, off by default and only after a yes: the closed list of events, the permission and the security policy. See [ANALYTICS.md](ANALYTICS.md) |
| `src/components/account` | The sign-up dialog, the account page and the privacy notice |
| `src/i18n` | Every text of the interface, one file per language. The browser loads only the one in use |
| `evals` | Real requests to the model, run by hand. They cost money |

Tests sit next to the code they test.

## Follow a message: "I got promoted"

**In the browser**

1. `components/editor/chat.tsx` shows the button. `use-cv-chat.ts` sends the message.
2. A typed message is also saved as a source with `store.say`. A quick button is not: those words are ours, so they back no facts.
3. `outgoing` in `lib/state/chat.ts` trims the talk. The request carries the talk, the current resume and the interface language.

**On the server**

4. `app/api/chat/route.ts` checks the origin and the body size (`lib/ai/http.ts`).
5. `lib/ai/chat-request.ts` validates every message and drops unknown fields.
6. `lib/limits` counts the request, or refuses it.
7. `lib/ai/chat.ts` builds the input. The resume goes in as data, inside a tag it cannot close. The only tool for edits is `proposeChanges`; `matchJob`, `suggestImprovements` and `showPaths` show advice cards.
8. The model asks for what is missing (new title, start date), or calls the tool with operations: close the old job, add the new one.
9. `lib/ai/proposal-rules.ts` reads the proposal. If something is wrong, `proposal-repair.ts` mends what it can without the model. Otherwise the model gets the reason and one more try.

**Back in the browser**

10. `components/editor/proposal-card.tsx` shows before and after (`lib/state/preview.ts`), and warns about facts without a source and lines that would be lost (`lib/state/review.ts`).
11. **Accept** calls `decide` in `use-cv-chat.ts`, then `store.accept`, which runs `applyOperations` from `lib/cv/operations.ts`. All the operations apply, or none.
12. `lib/state/store.ts` validates the result, saves it in `localStorage` and keeps the previous version for undo.
13. `desk.tsx` runs `findUnsupported` from `lib/verify` again. A fact without a source stays marked until someone confirms or removes it.

After accepting, the card says that the change is in. The model is only asked for the next step: `lib/ai/chat.ts` tells it what happened, and `lib/ai/after-decision.ts` cuts any sentence that denies the change.

## Follow a job ad

1. `job-dialog.tsx` takes the text (6,000 characters at most). If somebody pastes an ad in the normal box, `looksLikeJobAd` notices and the same dialog asks what it is.
2. The message carries a `data-ask` part with the ad. `saidBy` skips messages with that part and `store.say` is not called, so the ad is never a source.
3. The route forces the tool (`toolFor` in `lib/ai/advice.ts`). `matchJob` runs on the server only to check the card: a "have" without a real quote becomes a question (`lib/advice/check.ts`).
4. The browser sees a match card with no proposal after it and sends the talk back (`shouldContinue`). This second request is counted and paid for like any other, and keeps each one at two calls to the model.
5. The model must call `proposeChanges`. `advice-repair.ts` takes out what goes too far and keeps the rest. `outsideGap` refuses words of the ad that are in neither the CV nor what the person said, other titles, and deletions.
6. "I do have this" starts a sentence in the box to write in. Once the person sends it, it is their word and it counts.

The improvements and career cards work the same way, without a second request.

## Make one line shine

1. "Make it shine" (`shine.tsx`) sends the line as a `data-ask` part of kind `shine`, with the job it belongs to and its number. Here the words in that part are the person's, so `saidBy` does count them.
2. `lib/ai/shine.ts` lets the proposal change that line and nothing else, and refuses praise and results that the person did not mention. A single word, such as "sales", gets a question instead.
3. `shineOf` (`lib/state/shine.ts`) reads from the talk where the line is: being written, a question, or a new version to keep or go back from. The same proposal is also a card in the chat.

## The sheet and its margin

The white sheet only has what is printed. The tools of a block, a line or a section are next to it in the page's HTML, and `margin.css` puts them in the margin from 1240px. Below that they go under the block that was touched (`use-active.ts`). Everything that erases is a `HoldButton`: held until it fills up, or a click and a question.

## Sections and moving things

The six fixed sections have their own shape. Any other one (projects, volunteering, awards...) is in `cv.custom`: a title and entries with a title, organization, place, dates and lines, all optional. `cv.headings` holds the titles people gave to fixed sections. Both have a default in the schema, so resumes saved before they existed still open.

- `sectionOrder` is what shows on the page. It names a fixed section by its key and one of the person's own as `custom.<id>`. A section that is not there is hidden, never erased.
- `lib/cv/sections.ts` finds a section by key, id or title, so a proposal can create one and fill it in the next operation.
- `lib/cv/convert.ts` turns an item of one section into an item of another. When something would not fit, it refuses. `structure.ts` applies these operations; the buttons on the page use the same ones.
- The model does not get `setSectionOrder`: copying the whole order to move one section went wrong too often. It is still valid, for proposals saved earlier.
- `lib/ai/structure-repair.ts` turns "delete it and write it again" into a move, so no word can change on the way.

## Where each guarantee lives

| Guarantee | Code | Tests |
|---|---|---|
| The model cannot edit the resume | `lib/ai/chat.ts`: the tool has no `execute` | |
| No placeholders, and no percentages or years nobody gave | `lib/ai/proposal-rules.ts` | `proposal-rules.test.ts` |
| "Helped" does not become "led" | `lib/ai/wording.ts` | `inflation.test.ts` |
| Rewrites keep "every day", "only", "without" and figures | `lib/ai/sense.ts` | `sense.test.ts` |
| A job ad backs nothing and its requirements stay out | `lib/ai/advice.ts`, `lib/advice/words.ts` | `lib/ai/advice.test.ts`, `advice.test.ts` |
| "You have it" quotes the CV | `lib/advice/check.ts` | `advice.test.ts` |
| A rewrite asked for by a button keeps names, awards, degrees and figures | `lib/ai/names.ts` | `names.test.ts` |
| An award is not a publication | `lib/advice/papers.ts`, `lib/advice/check.ts` | `papers.test.ts` |
| The pencil never says that something did not happen | `lib/ai/after-decision.ts` | `present.test.ts` |
| After a yes, it does not suggest what the resume already has | `lib/ai/present.ts` | `present.test.ts` |
| A refused invention does not colour the next message | `lib/ai/invent-request.ts` | `invent-request.test.ts` |
| A translation keeps figures, names and claims | `lib/ai/translate.ts` | `translate.test.ts` |
| An import keeps only contact details that are in the file | `lib/ai/import.ts` | `import.test.ts` |
| Every fact is compared with its sources | `lib/verify` | `verify.test.ts`, `second-set.test.ts` |
| The person sees what a change would delete | `lib/state/review.ts` | `review.test.ts` |
| Lines of the file that did not fit are listed | `lib/state/omitted.ts` | `omitted.test.ts` |
| Moving something between sections keeps every word, or is refused | `lib/cv/convert.ts`, `lib/cv/structure.ts` | `structure.test.ts` |
| The photo never leaves the browser, and its metadata is dropped | `lib/photo`: it lives in IndexedDB, apart from the CV every request is built from | `photo.test.ts` |
| With registration on, an inbox gets five downloads of a resume of its own, and nobody gets a larger AI budget | `lib/users/downloads.ts`, `lib/users/access.ts` | `app/api/users/skip.test.ts` |
| Only the sample is downloaded without signing up | `lib/state/sample.ts` | `sample.test.ts` |
| A day of AI never costs more than its budget, and the sample keeps a part of it | `lib/limits` | `app/api/spend.test.ts` |
| A proposal applies whole or not at all | `lib/cv/operations.ts` | `operations.test.ts` |

A source is the text of the uploaded file, what the person typed, or a value they confirmed (`Sources` in `lib/cv/contracts.ts`).

The prompt (`lib/ai/prompts.ts`) asks for the same things, but nothing depends on the model obeying it.

## How to add things

TypeScript finds most of the places by itself: start with the first step and follow `npm run typecheck`. The steps marked with * are the ones it does not find.

### A resume style

1. Add its name to `CvStyle` and `cvStyles` in `lib/export/styles.ts`. If it has no colour, say so in `usesAccent`.
2. Give it a theme for the PDF in `lib/export/pdf-theme.ts` and for Word in `lib/export/docx.ts`.
3. Add its name in every language in `src/i18n` (`sheet.styles`), and when to use it (`templates.why`).
4. Add `.sheet-<name>` in `src/app/styles/sheet.css`. The small previews use the same CSS. *

To retire one, say which style takes its place in `formerStyles` (`lib/state/doc.ts`), so saved resumes still open.

### A language

1. Add its code to `langSchema` in `lib/cv/schema.ts`, and its names and locale to `lib/lang.ts`. The type checker then lists most of what is missing; the steps with * it can't see.
2. Write its dictionary in `src/i18n`, in the order of `es.ts`, and give it a line in the loader of `index.ts`.
3. Fill in the tables by language: `months.ts`, `cv/sections.ts`, `ai/prompts.ts`, `ai/translate-dates.ts`, `state/sample.ts`, `verify/text.ts` and `users/mailer.ts`, all under `lib`.
4. Add its numbers to `verify/spelled.ts`, its job words to `verify/lexicon-more.ts`, its trades to `jobs/titles.ts`, and its verbs and small words to `ai/wording.ts`, `ai/advice.ts`, `ai/sense.ts` and `ai/scale.ts`. Leave out words that mean something else in another language: the lists read all of them at once. Without this the checks miss claims in that language. *
5. Add it to `verify/languages.test.ts`, `ai/languages.test.ts` and `evals/languages.eval.ts`. *

### An operation

1. Add it to `operationSchema` in `lib/cv/proposal.ts`. The model sees it through the tool's schema.
2. Apply it in `lib/cv/operations.ts`.
3. Show it in `describe` and `touchedBlocks` in `lib/state/preview.ts`.
4. Say when it changes nothing in `lib/ai/proposal-rules.ts`, and add any rule of its own there. *
5. Say when to use it in `lib/ai/prompts.ts`. *

One that changes the structure goes in `structure.ts`, `preview-structure.ts`, `structure-rules.ts` and `structure-prompt.ts` instead, in the same folders. `structureGap` already refuses one that changes nothing.
