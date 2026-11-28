# Resume Builder

A local resume builder that also prepares job applications for you. You edit one profile, pick an ATS-friendly template, export a PDF, tailor that profile to a posting, and review every application before anything is sent.

The app runs with no API keys. Tailoring falls back to local keyword matching. Search uses the public Greenhouse, Lever, and Ashby job-board APIs. Submit defaults to a dry run that shows the exact fields that would be posted.

## Run

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

```bash
npm test
npm run build
```

Data is stored in `.data/store.json`. That directory is gitignored. It is a single-user file, not a hosted account system.

## What you can do

- **Resume.** Edit contact, summary, experience, education, skills, projects, achievements, and extra sections. Switch between Classic and Modern templates. The preview updates as you type. Export PDF from the same profile.
- **Import.** Upload a PDF, DOCX, or TXT resume. Text is extracted locally (PDF.js and Mammoth). A heading-based parser fills the profile. Drop a file at `.data/seed-resume.pdf` or set `RESUME_SEED_PATH` before the first launch to preload it. The file is never committed.
- **Tailor.** Paste a Greenhouse, Lever, or Ashby URL, or a job description. The app fetches official board data when the URL matches. It reorders your real experience around the posting and can draft a cover letter. LinkedIn links are rejected.
- **Jobs.** Search board tokens you list (defaults: Greenhouse `stripe`, Lever `spotify`, Ashby `notion`) by title, location, workplace, and keywords.
- **Applications.** Queue a tailored resume. Screening questions are loaded from the Greenhouse questions API, the Lever apply form, or Ashby's public job-board GraphQL. Questions about work authorization, demographics, pay, and legal consent are flagged for you. Approve, reject, edit answers, then dry-run.
- **Batch.** The original batch tailor is still at `/batch`. It uses the Claude or Codex CLI (`AGENT_PROVIDER`) and is separate from the OpenAI/heuristic tailor.

## Environment

Copy `.env.example` to `.env.local` if you want to change defaults. Nothing is required.

| Variable | Purpose |
| --- | --- |
| `OPENAI_API_KEY` | Optional. Enables OpenAI tailoring. |
| `OPENAI_MODEL` | Defaults to `gpt-4o-mini`. |
| `OPENAI_BASE_URL` | Optional compatible API base. Defaults to `https://api.openai.com/v1`. |
| `LLM_PROVIDER` | `openai` or `heuristic`. Unset uses OpenAI only when a key is present, otherwise heuristic. |
| `AUTO_APPLY_LIVE` | `true` allows a real submit. Off by default, including in automatic mode. |
| `DATA_DIR` | Where `store.json` lives. Defaults to `.data`. |
| `RESUME_SEED_PATH` | PDF, DOCX, or TXT imported once when the profile is empty. |
| `AGENT_PROVIDER` | Legacy `/batch` page only: `claude` or `codex`. |

Automatic mode (the checkbox on Applications) skips the approval click. It still dry-runs unless `AUTO_APPLY_LIVE=true`.

## Real vs. stubbed

Real:

- Profile editing, both templates, live HTML preview, PDF export.
- PDF, DOCX, and TXT import, plus optional local seed preload.
- Heuristic tailoring with no network. OpenAI tailoring when `OPENAI_API_KEY` is set, with heuristic fallback if the call fails or the model drops a role.
- Job search against the public Greenhouse, Lever, and Ashby list APIs.
- Greenhouse question fetch and a real multipart application POST when live mode is on.
- Lever apply-form parsing and Ashby application-form GraphQL, used to build the dry-run payload.
- Review queue, answer editing, and dry-run payload (method, endpoint, field names, values, resume filename, and PDF byte size).

Limited or optional:

- Live Lever and Ashby submit tries `playwright-core` and Chromium, which are not installed by default. If they are missing, live submit fails with an install hint and does not pretend it sent anything. Dry-run does not need a browser.
- Greenhouse live submit can still be rejected by a board (required unanswered questions, captchas, or board settings). The dry run is the supported path.
- The heuristic tailor reorders and adds a factual targeting sentence. It does not rewrite bullets into new claims.
- The legacy `/batch` page still expects the Claude or Codex CLI and baseline PDFs in `~/Downloads`. It is unchanged aside from moving to `/batch`.

## Auto-apply limits

- Only Greenhouse, Lever, and Ashby. LinkedIn is blocked. Other sites can be tailored from pasted text, but they are not submitted.
- Default is human review, then dry-run. A dry run stores exactly what would be sent and does not call the employer.
- Work authorization, sponsorship, demographics, compensation, and privacy acknowledgements are not guessed.
- If custom questions cannot be loaded, the application is flagged and live submit stays blocked.
- There is no captcha bypass, inbox monitoring, or multi-user auth.
- Do not turn on `AUTO_APPLY_LIVE` unless you have reviewed the payload and intend to apply.

## Tests

`npm test` covers resume parsing, job matching, heuristic tailoring, board payload normalization, screening-question drafts, and the dry-run application payload.
