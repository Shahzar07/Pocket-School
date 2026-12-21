# PoketSchool · Launch verification

21 December 2026 · [Original audit](audit.md) · [Source inventory](routes.md)

**Keep general rollout on hold.** The preview contains fixes for the most urgent classroom problems. Before inviting families, review a saved course with a teacher and a learner on separate accounts. Keep paid enrolment gated until a sandbox purchase grants the correct access. Production data, billing configuration and existing course files were left untouched.

## Test release on pocket-school-ochre.vercel.app

The application revision bbda169c passed the 94-check design, lesson, pricing, teacher and speech run. Another 34 checks covered dashboard access, the launch workflow, sign-in factors, support policies, pathways and timetable access. Five Chromium checks passed with controlled inputs. They exercised admin error recovery at two widths, missing scene images, partial narration, microphone cleanup and failure without device speech.

Use the preview environment for the audit branch with its own dashboard session signing key. Verify the test alias against the selected deployment before sharing. Check the sign-in redirect in a fresh session. An authenticated teacher reply, a saved course reopened by a learner and payment fulfilment still require separate live checks. Neural voice availability depends on the configured service. See [teacher audio](../TEACHER_AUDIO.md).

## What changed and how to check it

| Audit | Branch changes | Remaining acceptance check |
|---|---|---|
| L1–L2 | Student playback now receives the saved scene list. The player tracks each image separately, preserves successful frames and offers a retry. Production prompts stay out of the lesson. Saved external video has a playback path. | Compare each scene with the original teacher preview. Test narration, muted playback, denied generation, refresh, a failed upload, slow mobile service and an expired URL. Check that retrying a frame saves its replacement where the user may write. |
| L3–L4 | Teacher upload writes the lesson and its media together. Editing preserves generated formats, placed art and existing IDs. Saved drafts require explicit release. After each successful write, Studio keeps the returned state for the next save. Unsaved sections can be removed. A misleading local-only removal action on saved sections was removed. | Save twice, interrupt the second lesson, retry, reload and compare IDs, order, picture captions, script, quiz answers, access and status. A curriculum still spans multiple writes. Verify database permissions independently of the student interface. |
| L5 | Authors can distinguish unused uploads from placed pictures. Visual validation checks the underlying file. A rewrite retains missing image placements. Unplaced library items no longer appear as automatic student downloads. | Validate two placements of the same file, alternative text and a locked format. Check a direct student read against the intended access policy. Hiding an unused item in the renderer does not restrict database reads. |
| R1, R3 | Attendance requires deliberate marks. Roster changes clear stale context and new saves use lesson and date identity. Grade and submission writes are grouped. | Two teachers save the same roster concurrently, switch days and save again. Compare screen, export and stored IDs. Reconcile old duplicate records separately. Interrupt a grade write. Inspect a one-family report in a test mailbox without sending to real recipients. |
| R2, D5 | Child-specific analytics, controls and exports use the selected child. Billing and messages distinguish failure from an empty result. Whole-hour and midnight goals preserve zero values. | Delay the first child’s response until after the second loads. Change children during export, unlink a family and test dates across time zones. |
| P1–P3 | Plan purchases use account-linked checkout. Plan cards and the rate page share the pricing configuration. Pathway defaults link to current plans. Checkout discloses USD. Unsupported add-ons route to help. Full-access codes remain available. Partial codes are paused and wrong-course codes are rejected before redemption. Issuance checks uniqueness inside a transaction. | Check stored CMS overrides and active plan rates. Test one monthly and annual order, cancellation, decline, duplicate provider event, grant, expiry and invoice. Redeem the final use concurrently. Verify no extra grant or charge. Re-enable partial codes only when a discounted invoice and its fulfilment agree. |
| A1–A2, D6 | Login keeps validated destinations. Consent synchronisation and account-specific local history were updated. Old shared history is not automatically assigned to a user. | Try a linked invite after sign-out, refusal of optional consent and a second account on the same device. Check microphone permission denial, logout during recording and playback cancellation. |
| D1–D4 | Shared warm surfaces, stronger violet contrast and DM typography bring dashboard and marketing controls closer to the supplied designs. Admin home puts curriculum, courses, people and institutions first. A failed read gets a retry. Navigation exposes the active page. Completed learning and failed catalogue reads have distinct states. | Review real names and long labels, keyboard and touch order, dark mode, small screens, zoom, right-to-left display, Safari and Firefox. Confirm restricted roles cannot open privileged destinations. |
| Q1 | Separate type checking and focused browser tests cover failures that a preview build can miss. | Require a clean role run before general rollout. Inventory counts are source coverage only. |

## Recover the client’s sample

1. Identify the affected course, module and lesson IDs. Take a read-only record snapshot. Compare the manuscript, media library, visual blocks, video script, indexed scene references and storage objects with the last good revision.
2. If a picture exists in the library only, use **Place in lesson**, add descriptive text and check student preview. If a URL is broken, recover the original object or update its reference in a draft. If the scene was never created, regenerate only that scene with the course owner’s approval.
3. Reopen in a new learner session. Check the correct image and caption in the lesson, every frame in order and narration without generation rights. Confirm no unused files are presented. Keep a rollback copy until the teacher signs off.

The seven supplied HTML files represent landing, pricing, about, schools, parents, Studio and Reads. They did not contain the affected course export or its original media. The original admin layout also needs a comparison screenshot for historical fidelity.

## Preview history

| GitHub revision | What to inspect |
|---|---|
| 6346eb72 | Pre-change audit and the page and API inventory |
| e7ffa980 | Classroom, admin, role, checkout and shared design changes |
| f74f4e66 | Repeated Studio saves, code issuance, plan copy, recovery messages and the Chromium desk test |
| c64a6880 | Repeated illustrations and the Firestore regression test |
| 9b02545b | Support ticket deadlines reuse the last time-zone formatter. The previous implementation built two formatters per minute, including closed days. |

## Test record

### Suite results

The latest broad run on the application code at 9b02545b recorded **1,027 passes and three failures in 1,030 tests** under lib and components. This run skipped the emulator-only completion suite. A preceding run with that suite enabled and before the extra clock case had 1,026 passes, three failures and one cancellation. Both broad runs used a shared Node process. The server-only batch file ran separately. Do not sum the runs.

| Initial exception | Follow-up |
|---|---|
| Two timetable cases could not replace a read-only browser global left by another test. | The entire five-test live timetable file passed in an isolated process, including institution separation and removing sample staff. |
| The module-completion test was cancelled during server-only setup. | Passed using the React server condition after warming up local Firestore. A draft was rejected and finishing the published material recorded progress without an unearned certificate. The first server-mode attempt hit a 60-second setup deadline. |
| The interface text scanner failed. | Remains open. The production comparison is below. |

The final clock change also passed all six tests in a separate process. The Firestore media test lives under tests, and the two Chromium tests live under e2e. Their results are distinct from this count.

### What passed

- Support deadlines. All six checks passed with the revised clock. They include a weekend, a holiday, a daylight saving change, school switching and an invalid-zone fallback. The original four-working-hours test took 97.4 seconds during the broad run and 3.6 seconds after the change in a focused run. Workload differs between runs. These timings are diagnostic only.

- Chromium, two controlled tests. The actual AdminDesk component kept its four management links while the API failed, showed an error in place of false zeros, recovered on retry and fit 360px and 1280px viewports with the compiled stylesheet. Data, sign-in and nested widgets were stubbed. The video player retained two saved frames through a failed middle scene, retried only the gap, and reopened a complete set without asking for new images. The image provider was simulated.
- Local Firestore. After a first seed timeout, a direct retry returned three published fixture lessons, with four visual blocks on Plant cells. A separate test wrote a disposable draft, simulated a rewrite that retained only one of two placements of the same image, saved and reloaded. Both placements, the unused library asset, script and ordered frame references survived. The status stayed draft until the release flag was selected. This used the Admin SDK and mock file URLs. It makes no claim about browser access rules or storage delivery.
- Focused runs passed. The first group covered 46 checks across the lesson body, course builder and review, design, checkout, login and timetable. The server-only batch suite passed four checks using the React server condition. The follow-up group passed 30 checks including pathway names, brand, contrast, catalogue coverage and draft state. The final media group passed 11 checks including the emulator test. These groups overlap and should not be added together.
- The project type check passed twice, first on the initial fixes and then on a run started during follow-up work. A separate native TypeScript check passed on the follow-up with side-effect import checking disabled to match the local configuration. The displayed build status alone cannot prove type safety because the project skips this check during Next builds.

### Remaining risks

- The six selected Chromium journeys cover lesson and quiz navigation, the learner planner, parent progress, teacher classroom, institution onboarding and the admin desk. The first journey timed out during local Firestore setup. The local Next development server stalled while compiling the lesson and the remaining run was stopped. No signed-in journey is counted as passed. The storage retry above only verifies the data layer.
- The literal-text scanner reports 106 entries already outside its approved list on the production revision. The branch reports 111. The five additional matches are four JSX conditional fragments and the TypeScript return expression for the asynchronous scene callback. The new recovery strings have English, Malay, Simplified Chinese and Tamil entries. These translations still need native-speaker review. The approved list was not expanded.
- No charge, provider replay, real parent delivery, production repair or external AI generation was performed. Review stored prices and content that might override the source defaults. Login and billing tests that use real accounts must run on a staging environment with test keys.

### Reproduction

Run from the repository root using the project dependencies. Use separate disposable emulator data for each suite. The browser component tests support a local Chromium binary supplied through Playwright. This run used a local executable override and a temporary screenshot directory.

```sh
npm run typecheck
node --import tsx --test --test-isolation=none $(find lib components -name '*.test.ts' ! -path 'lib/admin/batch.test.ts' | sort)
node --import tsx --test lib/launch.test.ts lib/lesson-body.test.ts
node --conditions=react-server --import tsx --test lib/admin/batch.test.ts
node --import tsx --test lib/timetable/live.test.ts lib/hotline/policy.test.ts
E2E_EMULATOR=1 npx playwright test e2e/admin-recovery.spec.ts e2e/scene-recovery.spec.ts
# With a local Firestore emulator already running
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node --import tsx --test tests/launch-media.test.ts
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node --conditions=react-server --import tsx --test lib/server/module-completion.integration.test.ts
```

## Production access and playback follow-up · 21 December 2026

The production Vercel alias reached the login screen from /dashboard. Both custom hosts returned 503 from the test environment. Vercel reported external nameservers with empty A and CNAME lists for both hosts. Confirm the intended domain with the owner, check the current recommendations in Vercel and configure the missing records at the authoritative DNS service. Preserve mail and verification records. Retest HTTPS, login and return links on both hosts before sharing a school URL.

This branch adds a full-size image and transcript view, progressing captions, per-scene voice retries, caption fallback and a mobile voice selector. It also releases media tracks on dismissal, guards late voice notes across conversations and changes the live voice surface. A retry retains successful clips for the current script and voice. Choosing another voice starts a new batch.

The public layout check used the actual product and pathway views rendered with the app stylesheet in Chromium. Studio, SafeLine, ID, Institutions, Demo, About, Rochfords, Primary, IGCSE, A-Level, LLB, MBBS and Independent each had one main heading and no document overflow at 320, 390 and 1280 pixels in both themes. These are component checks. The Next route suite stalled on Studio and was interrupted, so the checks do not establish hydration, header behaviour or production performance.

Before recording, confirm authorized access to all four roles and use a course that can be shown without identifying learners. Keep sign-in, student names and private school records outside the capture. Confirm the recording contains tab sound before generating a complete draft. Check every saved visual after reload, compare teacher and learner playback and verify that each teacher uses the selected provider voice. A successful device fallback does not verify provider output. Generation, authenticated persistence, billing and production rollout remain open.

Five focused Chromium checks passed across admin recovery, scene recovery, partial narration, call permissions and interrupted speech. Audio responses and microphone permissions were controlled by the tests. A TypeScript native preview check passed using the project paths adapted for that compiler and unchecked side-effect imports disabled for CSS. The standard typecheck was interrupted.
