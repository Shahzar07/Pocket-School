# PoketSchool | School launch audit

20 December 2026 · Baseline d03c8bc5 · Before implementation

[Implementation status, test evidence and outstanding checks](verification.md)

**Hold general rollout.** A teacher can save a draft and accidentally publish it. A student can open a lesson with saved video art and still see a blank scene. Paid enrolment also has an unresolved mismatch between the payment request and the fulfilment handler. These are separate release decisions. A supervised free pilot can proceed once content, records and access checks pass. Keep purchases off until payment checks pass.

## Scope and evidence

The production source branch was 18 commits ahead of main, with 512 files changed. This review starts from that production revision. [Route inventory](routes.md) scans 360 page files and 210 API route files under app/api. Of the pages, 51 are admin, 27 teacher, 30 student, 14 parent, 24 institution, 65 other dashboard and 149 outside the dashboard. The scanner found 18 files with inline headers, 24 with literal colour utilities, 16 with empty promise rejection handlers and 80 with native buttons. These counts guide inspection. They do not establish defects or runtime coverage.

The findings below come from tracing selected code paths and reviewing the seven supplied HTML references. The exact course export, original preferred admin screenshot and authenticated production session were unavailable for this baseline. Cause attribution to any particular design tool is unverified. Changes on this branch cannot recover assets that were never persisted.

## 1 · Classroom and content release blockers

| ID | Evidence and impact | Required fix and acceptance test |
|---|---|---|
| L1 | components/builder-blocks.tsx supplies sceneImages to VideoPlayer. app/dashboard/student/courses/[courseId]/lessons/[lessonId]/page.tsx passes only script and title. Admin preview and learner playback disagree. | Use the same indexed scenes. Open a three-scene lesson with image generation unavailable. Saved frames must appear in the right order without requesting new art. |
| L2 | components/video-player.tsx treats any successful scene as completion. Missing scenes can expose production prompts. | Count usable frames, preserve successful ones and allow a retry. Fail the middle image, navigate backwards and retry. Narration and the other images must survive. |
| L3 | app/dashboard/teacher/upload/page.tsx omits pictures on draft, calls saveAiOutputsToLesson which sets published in lib/db.ts, and publishes in two writes. A second lesson can inherit pictures. | Write complete lesson once, preserve explicit placements and separate unused media, clear state on success only. Reload draft, check visibility from student, publish and open the next blank form. |
| L4 | components/teacher-course-studio.tsx rebuilds aiOutputs from text and quiz, defaults status to published and can resubmit temporary IDs. Source-only manuscript, generated formats and assessment settings are at risk. | Preserve unedited fields and persisted IDs. Rename twice, reload and compare image URLs, video, quiz, status, question details and counts. Check partial failures as well as success. |
| L5 | lib/visual-blocks.ts checks descriptions without checking for a source. The student text view lists library downloads separately from placed pictures. | Reject missing files and empty galleries. Render placed art once. Do not automatically expose private or unused uploads as body illustrations. Check caption, alternative text, download policy and locked formats. |
| R1 | Teacher attendance defaults unmarked rows to present on save, while export shows unmarked. Course changes can retain notes or accept a slow response from an earlier roster. | Require explicit marks. Switch courses, lessons and dates while loading, then save twice. Confirm no notes cross contexts and only one attendance record is active. |
| R2 | Parent analytics loads the selected child separately from the snapshot. Parent controls have a similar asynchronous boundary. | Bind results, editing and export to the selected ID. Delay A, select B, resolve A last. Never show A under B. Repeat after a read failure. |
| R3 | Teacher gradebook writes submission and grade separately. Report cards have distinct display and delivery paths. | Verify grade bounds, grade identity and atomicity. Simulate an interrupted write and filtered delivery to one family using an emulator. Never use real parent addresses for QA. |

## 2 · Paid access and first-use risks

| ID | Evidence and impact | Required fix and acceptance test |
|---|---|---|
| P1 | app/pricing/page.tsx calls api/stripe/create-checkout with plan or add-on. Catalog metadata contains kind, id, interval and currency. lib/payments/stripe-events.ts expects checkoutId or other account-specific identifiers. A payment can lack a matching grant. | Use account-linked supported offers. Fail closed on unsupported items. In sandbox verify invoice amount, account, grant, cancellation and replay of the same event. |
| P2 | Course detail checks the course after redeeming a coupon, promises a discount without passing it to the invoice and treats an approval exception as clear. USD and GBP defaults differ. | Validate course and supported discount before redemption, stop on approval failure, use one currency. Wrong-course and unsupported codes must remain unused. |
| P3 | Pricing copy contains internal configuration language and conflicting add-on claims. Reads, live tutoring and family offers need a catalogue reconciliation. | Price from the same SKU and interval used to charge. Test annual, monthly, unsupported currency and unavailable rates. Never show a missing rate as free. |
| A1 | Sign-in can drop the requested course. Unauthenticated dashboard navigation can lose the checkout. | Preserve a validated same-site destination through login. Exercise direct sign-in, protected deep links, external redirects and role mismatches. |
| A2 | Registration, age/level choices, consent synchronisation and family linkage require end-to-end verification. | Test declined optional consent, no year group, invite acceptance, revoked access and account changes without production writes. |

## 3 · Design and everyday usability

| ID | Observation | Change and verification |
|---|---|---|
| D1 | app/poket-system.css maps violet, amber and multiple role colours to graphite or blue. Both DM font aliases point at Jakarta. | Restore the reference palette, warm paper and strong ink, serif display type and sans controls. Retain multilingual fonts. Verify dark mode, keyboard focus, long titles, 360px and desktop. |
| D2 | components/admin/desk.tsx mixes 19 destinations with decision queues and safety controls. Failed reads can appear as zero counts. | Put frequent course, people and school work first. Group remaining tasks and retain safety access, permissions, setup and retry states. Check narrow screens, search and empty queues. |
| D3 | Catalogue reads in app/courses/page.tsx and lib/db.ts can convert failure into an empty catalogue. Course detail has an extra header. | Distinguish loading, failed, empty and filtered results. Keep one global navigation. Check direct links and back navigation. |
| D4 | Student completion can resemble no enrolment. Teacher queues need direct review links. Mobile navigation needs an announced active route. | Separate completed and first-use states. Verify keyboard activation, current page, role-specific actions, empty queues and failed reads. |
| D5 | Parent goals use truthiness for hour and minute. Whole-hour and midnight deadlines can move. Parent billing and communications need failure states. | Preserve zero values. Test school and local time zones, offline reads, retry and an empty family. |
| D6 | Teacher conversation and AI Studio use local history. Teacher voice fallback, interrupted playback and microphone lifecycle need checks on shared devices. | Scope history to account, test logout and switching, explicitly stop tracks and distinguish unavailable audio. Verify text alternatives and permission denial. |
| Q1 | next.config.ts ignores build type errors. Playwright defaults to Chromium and gates full role journeys on an emulator. | Run type checking separately. Record suite, skips and environment. Do not use a green build alone to authorise student use. |

## 4 · Design direction and market comparison

Use one navigation order, one primary action per view and the same text, focus, error and loading conventions. Keep a compact working surface inside the portal. Use the supplied high-contrast display treatment for public storytelling. Reuse the references as design input. They cannot establish live prices, support hours or outcome claims.

| Supplied reference | What to carry through | Working journey to check |
|---|---|---|
| Landing v12 | Ink, violet #4B1FA8, DM Serif Display and DM Sans | Discover a course and return after sign-in |
| About | School context and readable editorial hierarchy | Find school information and support |
| Parents | Clear family perspective | Link, select child and review only their progress |
| Schools | Separate institution tasks from individual learning | Reach school onboarding and approvals |
| Pricing | Comparable plans and unambiguous intervals | Match offer to invoice and access grant |
| Reads | Reading level and book discovery | Open sample, check access and resume |
| Studio | Lead with an actionable question | Attach input, recover errors and revisit work |

[Google Classroom](https://support.google.com/edu/classroom/answer/9849192) links pending review items directly to student work. Apply that pattern to teacher queues and use direct admin shortcuts. [Moodle Timeline](https://docs.moodle.org/405/en/Timeline_block) surfaces dated activities and grading reminders. Use actual deadlines for priority and show undated work separately. These are documented interaction patterns, not a hands-on competitor evaluation.

## 5 · Release sequence and recovery

1. Engineering reproduces the blockers with disposable accounts and a fixture containing manuscript art, a spare image, a quiz and three video scenes. Compare the stored record before and after edits.
2. QA tests teacher → student → parent → administrator, including slow networks, duplicate clicks, permission failures, mobile and keyboard. Save evidence per journey and flag skipped cases.
3. A school representative reviews the original affected course. Compare saved assets with storage and revision history. Restore available originals first. Get approval for replacement art if an original is missing.
4. Billing owners run provider sandbox and replay tests separately. No live charge is required for this work.
5. Release a reviewed commit to a controlled pilot. Monitor missing media, failed saves, denied access and unmatched orders. On regression, revert the deployment to the previous revision and reconcile affected records from backups. Reverting code alone cannot undo published records or payments.
