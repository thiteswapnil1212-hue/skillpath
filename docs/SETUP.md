# Local setup
- **Local Python execution:** Selecting Python uses a pinned Pyodide Web Worker for **Run**, **Submit**, hidden tests, and hostile-input timeout checks. No Judge0, JDoodle, Vercel environment variables, or server API are needed for Python. The first run downloads the runtime from the versioned Pyodide CDN URL; subsequent runs reuse the worker. Hidden-test mastery is kept in the current arena session.
## Requirements

- Node.js 20.9 or newer (Node 24 is used in the current development environment).
- npm. The repository uses `package-lock.json` once dependencies are installed.

## Run the app

```sh
npm install
cp .env.example .env.local
npm run dev
```

On Windows PowerShell, copy `.env.example` to `.env.local` with `Copy-Item .env.example .env.local`.

The app runs in local development mode without any environment variables. Open `/`, then explore `/student`, `/teacher`, `/assessment`, and `/arena`. Workspaces start empty and populate only after you create or complete activity.

## Checks

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

## Optional integrations

- **Neon (production accounts + durable data):** Create a Neon project, enable Neon Auth (Managed Better Auth) on it, and run `db/migrations/0001_skillpath_neon.sql` once in the Neon SQL editor. Then set all three server-only variables in the production environment: `DATABASE_URL` (Neon Postgres connection string), `NEON_AUTH_BASE_URL` (the Neon Auth URL), and `NEON_AUTH_COOKIE_SECRET` (32+ random characters). All three are required — partial configuration counts as unconfigured and the app stays in demo mode, so the public demo keeps working with no environment at all. Never put any of these in a `NEXT_PUBLIC_` variable. Real accounts sign in with email + password; the demo login stays available unless `STUDENT_DEMO_MODE=false` / `TEACHER_DEMO_MODE=false`. Demo identities never write database rows, and demo students only read published assignments that are not targeted at a class.
- **Granting teacher access:** A teacher signup is recorded as `requested_role = 'teacher'` with granted role `student` (pending message shown; they land in the student workspace). Grant it with one admin SQL update in the Neon SQL editor, then the account is a teacher on its next request:

  ```sql
  update public.student_profiles
  set role = 'teacher', granted_at = now(), granted_by = 'admin'
  where email = 'teacher@example.com';
  ```

  Pending requests: `select email, requested_role, created_at from public.student_profiles where requested_role = 'teacher' and role <> 'teacher';`
- **Teacher question workflow:** Apply `db/migrations/0001_skillpath_neon.sql` in Neon for production persistence and grading (answer keys are read server-side only). To use local Ollama, run `ollama pull llama3.2:latest` and keep the Ollama server running. `OLLAMA_BASE_URL` defaults to `http://127.0.0.1:11434`; `OLLAMA_MODEL` defaults to `llama3.2:latest`; `OLLAMA_TIMEOUT_MS` defaults to 90000 and is capped at 180000; `OLLAMA_MAX_OUTPUT_TOKENS` defaults to 8192 and is capped at 12000. The URL is resolved by the Next.js server, so `http://localhost:11434` works only when Next.js and Ollama run on the same machine; Docker may need `http://host.docker.internal:11434` or the Ollama service name. Vercel cannot reach a loopback URL on your computer: configure a reachable secured HTTPS Ollama endpoint in Vercel, or configure Gemini there. In the teacher studio, select **Local Ollama** to bypass Gemini, **Gemini only** to require Gemini, or **Automatic** to try Gemini first and fall back to Ollama on provider or validation failures. Text/notes and text-based PDFs are extracted locally and can use Ollama without Gemini. Scanned PDFs need OCR; select Gemini mode with `GEMINI_API_KEY`, or OCR/export the PDF before selecting local Ollama. PowerPoint extraction still requires `GEMINI_API_KEY`. These provider settings are server-only. Questions that need a source check remain drafts until teacher review; answer keys stay server-side. Without Neon, records use `.data/teacher-portal/state.json` for local development.
- **Ollama diagnostic:** In PowerShell, run `$env:RUN_OLLAMA_LIVE_TESTS = "1"; npm test -- tests/ollama-live.test.ts; Remove-Item Env:RUN_OLLAMA_LIVE_TESTS`. This sends hardcoded BFS text directly to Ollama and validates its JSON without involving PDF extraction.
- **Code execution:** Remote execution is OFF by default and login-only. Set `REMOTE_EXECUTION_ENABLED=true` to enable it, then configure either Judge0 or JDoodle. Judge0 takes precedence when `JUDGE0_API_URL` is set; add `JUDGE0_API_KEY` when the instance requires the `X-Auth-Token` header. Otherwise, set `JDOODLE_CLIENT_ID`, `JDOODLE_CLIENT_SECRET`, and `JDOODLE_EXECUTION_ENABLED=true`. These values are server-only. Only signed-in (non-demo) accounts may use remote execution; anonymous and demo users get a sign-in message, and Python and JavaScript keep running locally in the browser. Each signed-in user is limited to `REMOTE_EXECUTION_DAILY_QUOTA` remote runs per UTC day (default 20). Every remote run is recorded in `.data/execution-usage/<date>.jsonl` (local development) and in the server logs, and teachers can read the daily summary at `GET /api/teacher/execution-usage`. Both providers execute submitted code remotely; use a secured, rate-limited provider endpoint for Vercel and do not expose credentials to the browser. The API enforces a 12-second timeout and bounded request/response sizes. Restart Next.js locally or redeploy Vercel after changing the variables.
- **Gemini:** `GEMINI_API_KEY` is read only on the server, by `/api/teacher/questions` and by `/api/mentor/hint`. Gemini handles scanned PDF/PPTX understanding and is the primary question generator when configured. Text-based PDFs are extracted locally first. The mentor uses local notes plus deterministic heuristics; when `GEMINI_API_KEY` is set (or a local Ollama is reachable), it may also show a generated explanation grounded in those same retrieved notes — never from outside knowledge, and never from submitted student code, which is not sent to any model.

Never commit `.env.local` or copy real secrets into `.env.example`.
