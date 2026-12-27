# Meeting-to-Action — Transcript to Decisions, Actions & Minutes

A zero-cost, 100% client-side meeting-notes app by **Kush Jain** (Data Scientist, production GenAI).
Paste a transcript and get attendees, decisions, owned action items with resolved due dates, open
questions and risks — then export Markdown minutes, an actions CSV, or a follow-up email draft.

> **Honest labelling:** this is **transparent rule / NLP-pattern extraction** (speaker-label parsing,
> decision/ownership/question/risk phrase patterns, and relative-date resolution). It is **not an
> LLM**, uses **no API keys**, and makes **no network calls**. Every extracted item carries a
> confidence score and the exact source line, so a human can verify it in one click. It demonstrates
> the extraction *system design* — output contract, grounding, human-in-the-loop editing — behind
> production GenAI document/meeting automation, in a form anyone can run and inspect for free.

- Live demo (once deployed): https://kushrj.github.io/meeting-to-action/
- Source: https://github.com/KushRJ/meeting-to-action

## Problem

Meetings produce decisions and commitments that evaporate unless someone writes them down. The
person taking notes is half-listening; afterwards, "who owns what, by when?" gets reconstructed
from memory and chat scrollback. Automated extraction fixes this only if it is *trustworthy*:
owners and dates must be right, and every claim must be traceable to what was actually said.
Meeting-to-Action is built around that traceability — confidence + source quote on every item,
inline correction, and exports that carry the same structure into minutes, trackers and email.

## Features

- **Paste any transcript** in `Name: text` speaker format (optional `[00:04:12]` timestamps
  tolerated), plus a **meeting date** (defaults to today) used to resolve relative dates.
- **Three bundled fictional samples** — product standup, client onboarding call, ops review —
  embedded as a JS module (never fetched), so they load instantly and work from `file://`.
- **Attendees** detected from speaker labels, with turn counts.
- **Decisions** from explicit phrases: "we decided/agreed/approved…", "going with…", "Decision: …".
  A question *about* a decision ("Should we go with X?") is correctly filed as an open question.
- **Action items with owners**: "I'll…" → the speaker, "Name will/should/needs to…" (matched
  against actual attendees), "@Name, can you…?", "Action: …, assigned to Name", and
  "We need to…" → *Unassigned* at lower confidence.
- **Due-date resolution** against the meeting date: explicit dates (`2027-01-15`,
  `15 January 2027`, `January 15, 2027`, `15/01/2027` as DD/MM/YYYY), `by Friday`, `next Friday`,
  `tomorrow`, `EOD` / `end of day`, `today`, `in 3 days`, `in 2 weeks`, `next week`,
  `end of week/month`. Semantics are documented in `js/meeting-core.js`.
- **Open questions** (question marks, "need to figure out", "unknown/unclear/TBD") and
  **risks/blockers** ("blocked by", "waiting on", "risk", "concern", "at risk"…).
- **Summary bullets** — the strongest decisions plus the earliest owned actions.
- **Confidence + source quote on every item**; **Show source** highlights the exact line in the
  parsed transcript view.
- **Editable actions**: change owner/due date inline, tick off completions (with a progress bar),
  delete false positives, and add manual actions the patterns missed.
- **Dashboard**: counts by type, actions by owner, unassigned count, completion progress, and
  overdue / due-within-3-days flags relative to the meeting date.
- **Exports**: Markdown minutes (download), actions CSV (download, with status/confidence/source),
  and a follow-up email draft with a copy button.
- **Production touches**: validation with friendly errors, warnings for unlabelled transcripts,
  empty states everywhere, responsive layout, semantic HTML, labels, focus styles,
  `aria-live` status/error regions, keyboard-operable controls.

Sample extraction counts (meeting date Mon 28 Dec 2026, so "by Friday" = Fri 1 Jan 2027):

| Sample | Attendees | Decisions | Actions | Questions | Risks |
| --- | ---: | ---: | ---: | ---: | ---: |
| Product standup | 4 | 3 | 7 | 4 | 3 |
| Client onboarding call | 4 | 3 | 7 | 3 | 3 |
| Ops review | 4 | 3 | 6 | 3 | 4 |

## Privacy

Transcripts never leave the browser. There is no backend, no analytics, no external fonts, CDNs or
APIs; extraction and exports run entirely on your device. That makes it safe to paste real meeting
notes into the demo — nothing is uploaded, stored, or logged. (Exports you download or copy are, of
course, yours to handle carefully.)

## Architecture

```mermaid
flowchart LR
    A[Paste transcript / bundled sample] --> B[Validation<br/>empty, garbage, unlabelled]
    B --> C[Speaker parsing<br/>Name: text, timestamps]
    C --> D[Sentence splitting]
    D --> E[Decision patterns]
    D --> F[Action + owner patterns<br/>I'll → speaker, @Name, assigned to]
    D --> G[Question / risk patterns]
    F --> H[Relative-date resolution<br/>vs meeting date]
    E --> I[Summary selection]
    H --> I
    E --> J[Dashboard<br/>counts, by owner, overdue flags]
    H --> J
    G --> J
    J --> K[Inline editing<br/>owner, due date, complete, add, delete]
    K --> L[Export<br/>Markdown minutes · actions CSV · email draft]
    E --> M[Source highlighting<br/>confidence + quote per item]
    H --> M
    G --> M
```

Pure logic lives in `js/meeting-core.js` (no DOM), sample data in `js/sample-data.js`, and DOM
wiring in `js/app.js`. Vanilla HTML/CSS/JS ES modules — no build step, no dependencies.

## Run locally

No build step, no dependencies. Either open `index.html` directly, or serve it:

```bash
python3 -m http.server 8000
# then visit localhost:8000 in your browser
```

## Tests

26 unit tests (Node's built-in runner, no packages to install) cover speaker parsing, action/owner
extraction (including "I'll" → speaker, @mentions and assigned-to), relative-date resolution
(by Friday from a known Monday, tomorrow, EOD, in-N-days, explicit dates), decisions-vs-questions
discrimination, risk detection, dashboard stats, all three export formats, and empty/garbage input:

```bash
node --test
```

## Deployment (GitHub Pages)

GitHub Pages serves the repository root directly — no build, no Actions workflow needed:
in **Settings → Pages**, set the source to **Deploy from a branch**, branch `main`,
folder `/ (root)`. Every push to `main` then republishes the static site automatically.

## Honest limitations

- **Patterns, not understanding.** Implicit commitments ("someone should probably look at that"),
  sarcasm, negation ("we did *not* agree to…"), and multi-sentence actions will be missed or
  misread. Confidence scores and source quotes exist precisely so you can catch this.
- **English phrase patterns only**, tuned to common meeting phrasing; other languages or heavily
  abbreviated notes will extract little.
- **Speaker labels required for ownership.** Without `Name: text` lines, "I'll…" cannot be
  attributed and attendees cannot be detected (the app warns about this).
- **Date ambiguity is real.** Slash dates are read as DD/MM/YYYY; "next Friday" means the Friday
  of the following week; "next week" means meeting date + 7 days. All are documented and editable
  inline after extraction.
- **One action per sentence.** "Priya will send X and Rohan will review Y" in a single sentence
  yields one action; split lines in the transcript for cleaner extraction.
- No audio transcription, no persistence, no task-system sync — by design, for a zero-cost demo.

## Production upgrade path

The pattern engine is deliberately replaceable; the output contract is the product:

1. **Swap the extractor for an LLM** with structured JSON output (decisions / actions / questions /
   risks, each with owner, due date, confidence and a *verbatim source span*), keeping the same UI,
   editing flow and exports. Span-grounding plus a verifier pass keeps hallucinated actions out.
2. **Add diarised transcription** (speech-to-text with speaker labels) so audio/video meetings feed
   the same pipeline; keep the meeting-date anchor for relative dates.
3. **Human-in-the-loop review**: one-click confirm/correct on low-confidence items, with corrections
   logged as eval data.
4. **Evaluate properly**: a labelled set of real (consented, anonymised) transcripts, per-type
   precision/recall, owner- and date-accuracy — not just clear-cut samples.
5. **Integrate**: push confirmed actions to Jira/Asana/Todoist, minutes to Notion/Confluence,
   follow-ups to email/Slack, and reminders before due dates — with the privacy boundary explicit
   at each step (what leaves the device, to where, under whose consent).

## Roadmap

- [ ] Negation handling ("we did not agree…") and implicit-action detection
- [ ] Multi-action sentence splitting
- [ ] Editable extraction patterns in the UI
- [ ] Optional bring-your-own-key LLM mode (still client-side, key never stored)
- [ ] iCalendar (.ics) export for dated actions

## Licence

MIT © 2026 Kush Jain. See `LICENSE`.
