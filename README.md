# Production Coordinator AI: notes review tracker

A prototype that turns messy director and client review notes into a clean, shot-by-shot notes sheet for animation production, with AI flags to support the notes review call.

![Session page: every note on its shot, with AI flags and a Response column](docs/session-page.png)

> **Prototype, built as a portfolio case study.** All show data is dummy data from an invented series, _The Tumble Toads of Pondwick_ (PWK). No real show, client or studio data is used.

## The problem

After every review, directors and clients send notes by email or in spreadsheets, often in different formats and with loosely written shot codes. A production coordinator has to collect them, build a notes sheet, copy each note onto its shot, and read everything to prepare the notes review call.

## What it does

- **Notes intake:** paste an email or upload an `.xlsx` or `.csv` notes sheet. The AI matches each note to its shot, even when the shot code is misspelled, loosely written (`sh20`, `shot 40`) or buried in a sentence. When it isn't sure, the note is set aside for the coordinator to place. Nothing is saved until the coordinator confirms.
- **Notes table:** every shot in cut order, director and client notes side by side, in the same layout as a notes sheet.
- **AI flags:** one click prepares flags to refer to during the call: _Other department_, _Repeat_, _Contradicts last pass_, _Director vs client_, _Needs direction_ and _Approval pending_. Flags are support for the discussion, not a filter: every note stays visible.
- **Responses:** the decision from the call goes into a Response cell per shot, saved automatically.
- **Download:** an Excel notes sheet with notes and responses, plus AI flags if you choose.

![How the workflow changes](docs/workflow.png)

## How AI is used

Most of the app is plain code. AI (the Claude API) is used in exactly two places:

1. **Analyse notes:** reading messy, human-written notes and matching each one to a shot from the Flow shot list, with a confidence level.
2. **Prepare flags:** comparing this pass's notes with each other and with the previous pass.

Both prompts live in [`lib/prompts/`](lib/prompts), so every change is tracked in git. Plain-code checks validate every AI reply: unknown shots, invalid flag types and missing notes are reported, never saved silently.

## Privacy and deployment

The app is **local-first**. Data is stored in a SQLite file on the machine running it (`data/app.db`, never committed). It's designed to run on a studio's internal server and be opened in the browser, the way many studios host an internal wiki, with nothing to install on coordinators' machines. **The only data that leaves the machine is the AI request.** With a studio-hosted AI model, the whole tool could stay in-house.

## Tech stack

- [Next.js](https://nextjs.org) (App Router) and React
- SQLite through Node's built-in `node:sqlite`
- [Claude API](https://docs.claude.com) (`@anthropic-ai/sdk`)
- [ExcelJS](https://github.com/exceljs/exceljs) for reading and writing spreadsheets
- Tailwind CSS
- Built with [Claude Code](https://claude.com/claude-code)

## Running it locally

**Requirements:** Node.js 22.13 or later (so `node:sqlite` works without the `--experimental-sqlite` flag) and a Claude API key from the [Claude Console](https://console.anthropic.com).

```bash
git clone https://github.com/najeebnayazi/production-coordinator-ai.git
cd production-coordinator-ai
npm install
```

Create `.env.local` in the project root:

```bash
ANTHROPIC_API_KEY=your-key-here
```

Then start the app:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The database is created in `data/` on first run.

### Trying it out

1. **New session:** choose the show, episode, department and pass, and upload the episode's shot list as a CSV with a column named `Shot`, `Shots` or `Shot Code` (for example a Flow export). Only that column is read.
2. **Add notes:** paste an email or upload a notes sheet, choose Director or Client, then Analyse. Place any unsure notes and save.
3. **Prepare flags** once both sources are in. For Repeat and Contradicts flags, create pass 1 first, then pass 2.
4. Add responses, then **Download sheet**.

## Project status

Built in two-week Scrum sprints, with Claude as Scrum Master:

- **Sprint 0:** vision, backlog, Definition of Done, seed data, AI feasibility test
- **Sprint 1:** session setup, Flow shot list import, notes intake, Excel download
- **Sprint 2:** AI flags, UI redesign, responses, accuracy testing

**Next:** drawover matching and filling a studio's own notes template.

**Known limitations:** notes are pasted or uploaded by hand (no inbox connection); flags are read-only; the demo deployment shows no data, by design.

## License

[GPL-3.0](LICENSE)
