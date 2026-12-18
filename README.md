# CMUL8 · Campus help desk

**Forward Deployed Engineer (FDE) · Entry-level take-home**

You are working directly with Riya, who runs a campus help desk. Turn her message into a small working app. Explain your choices to Riya and to the engineer who will maintain it.

> Yesterday two volunteers went to fix the same printer. We have identical printers in different rooms. People leave the queue open all morning. At shift change, I need to see what is still waiting, who is working on what and how the last person fixed a problem. Please keep finished jobs around.

**Submit two links in one reply:** your working live app and a 15-minute narrated screen recording. No pull request, repository invitation or review round is required.

[Read the two-page assignment PDF](CMUL8-FDE-Assignment.pdf)

## 1. Start from this repository

1. Select **Use this template → Create a new repository**. Make a private copy in your account and clone it with Git.
2. Read the client message and inspect the starter. Identify two clues that affect your design. Decide what you would ask Riya and what you will assume.
3. Build in your copy. Use a coding agent for at least one step. Make meaningful commits as you work and push them to your copy. Save an example of an agent suggestion you checked.

## 2. Run locally

Use Node.js 22.13 or newer. Install dependencies and create a local environment file:

```powershell
npm.cmd install
Set-Content -Encoding Ascii .env.local "TURSO_DATABASE_URL=file:./local.db"
npm.cmd run local
```

Open the local URL printed by Vercel CLI (usually http://localhost:3000). The local `file:` URL uses `@libsql/client` with an SQLite database in the project directory; no Turso account or auth token is needed for local testing. `.env.local` and the local database are ignored by Git. The script is called `local` rather than `dev` to avoid Vercel CLI recursively invoking itself. On Windows, Vercel CLI may need permission to create symlinks for its runtime cache; enable Developer Mode, run the terminal with symlink privileges, or use WSL if `vercel dev` reports `EPERM` while creating symlinks.

The app uses Vercel functions in `api/`: `GET`/`POST /api/tickets`, `POST /api/claim`, and `POST /api/resolve`. The first request creates the table, adds missing columns to an older table, and inserts any missing sample IDs without replacing existing tickets.

To verify Turso connectivity locally, create or update `.env` using [.env.example](./.env.example) with `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`, then run:

```powershell
npm.cmd run test:turso
```

The test loads `.env` through dotenv and runs only `SELECT 1`; it does not initialize the schema or read or change ticket records. It prints a generic failure message and never prints the token.

To test the workflow locally, use a second PowerShell window while `npm.cmd run local` is running:

```powershell
$tickets = Invoke-RestMethod http://localhost:3000/api/tickets
$created = Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/tickets -ContentType "application/json" -Body '{"title":"Test duplicate-title ticket","room":"Library 204"}'
$claimed = Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/claim -ContentType "application/json" -Body ("{{`"ticketId`":{0},`"volunteerName`":`"Test volunteer`"}}" -f $created.id)
$resolved = Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/resolve -ContentType "application/json" -Body ("{{`"id`":{0},`"resolution_note`":`"Test fix completed`"}}" -f $created.id)
Invoke-RestMethod http://localhost:3000/api/tickets
```

Confirm the created ID is new, the status moves from Open to In progress to Resolved, the owner remains `Test volunteer`, and the resolution note is retained. Submit another ticket with the same title to confirm IDs remain unique. Try blank title/room/name/note values and repeat the claim and resolution requests; the API should reject them or return a conflict. In the browser, test all four filters and confirm each status count reflects the full queue.

## 3. Build the volunteer workflow

| Capability | What Riya should be able to do |
| --- | --- |
| Report a problem | Enter a title and room. Reject empty or whitespace-only input. Give each report its own ID, even when titles match. |
| Claim work | Enter a volunteer name and claim an open ticket. Show the owner. The first successful claim must stand, even from two open tabs. |
| Resolve a ticket | Move an in-progress ticket to resolved with a required resolution note. Keep the owner and note visible. Prevent repeat claims and repeat resolution. |
| Manage the queue | Filter by Open, In progress or Resolved. Provide an All view and show accurate totals for each status across the whole queue. |

Treat the unowned sample rows as open and Mira’s row as in progress. Use a placeholder for missing sample rooms. Keep the same ticket IDs.

The app implements this workflow through its frontend and Vercel API functions. Validate input on the server and show useful errors. Use fictional data. Manual refresh is fine. Skip sign-in and live updates.

## 4. Deploy to Vercel with Turso

Create a Turso database and obtain its database URL and an auth token using the [Turso CLI](https://docs.turso.tech/cli) or Turso dashboard. For example:

```sh
turso db create campus-helpdesk
turso db show campus-helpdesk --url
turso db tokens create campus-helpdesk
```

Copy the printed URL and token into the Vercel project settings as environment variables for **Production**, and for **Preview** if you want preview deployments to use a database:

- `TURSO_DATABASE_URL` — the Turso database URL.
- `TURSO_AUTH_TOKEN` — the database auth token. Keep it in Vercel's environment settings; never put the token in source code or browser code.

Then:

1. Import this repository into Vercel. Set **Root Directory** to the repository root. `vercel.json` selects the **Other** preset and disables framework build-command detection. Keep `index.html` and the `api/` directory at that root. Vercel's default routing serves `index.html` at `/` and deploys `api/tickets.js`, `api/claim.js`, and `api/resolve.js` as Node.js serverless functions at `/api/tickets`, `/api/claim`, and `/api/resolve`.
2. Do not add a custom **Output Directory**, rewrite, or route that sends `/api/*` to `index.html`; these can override Vercel's API-function routing. `vercel.json` is intentionally omitted so the default function discovery applies.
3. Set the project Node.js version to 22.x or newer. Vercel installs dependencies from `package.json`/`package-lock.json`; no persistent server start command is needed.
4. Add the environment variables above and deploy. You can also deploy from a linked local checkout with `npm.cmd run deploy`; the first deployment may ask you to log in and link the Vercel project.
5. Open the public deployment and verify ticket creation, competing claims, resolution, filters, and persistence after redeployment.

Initialization is non-destructive: it creates the table if missing, adds missing columns to older schemas, and inserts sample ticket IDs 1–4 only when those IDs do not already exist. Existing Turso ticket rows are not replaced. The ignored local `desk.sqlite` is not automatically copied into Turso; if you need its current data in production, migrate/export it separately before directing users to the production app.

After deploying:

1. Open the live URL in a private browser window without your hosting account. A reviewer must be able to use the app without signing in or installing anything.
2. Create a ticket. Open the same URL in a second browser session and verify that the ticket appears. Try competing claims from two tabs. Confirm the first owner stays assigned.
3. Resolve the ticket, redeploy the app and check that the same ID, owner and resolution note remain. Keep the app available for evaluation.

## 5. Record a 15-minute walkthrough

Show your screen and narrate in your own words. Use the deployed app, your code and Git history. A webcam is optional.

| Time | What to explain |
| --- | --- |
| 0–2 min | Explain Riya’s problem, two clues, your questions and the assumptions you made. |
| 2–5 min | Demo all four features on the live URL. Show a failed claim or invalid input and the message the volunteer sees. |
| 5–8 min | Trace one click through the request, server checks, database write, response and screen update. Explain how you prevent duplicate claims. |
| 8–10 min | Show your Git commits and one coding agent suggestion. Explain how you checked it and what you kept or changed. |
| 10–13 min | Explain how you deployed the app, where data lives and what changed from local development. Show evidence that the same ticket survived redeployment. |
| 13–15 min | Explain one issue you found, how you adjusted your approach and what you would improve next. Summarize the result for Riya. |

## 6. Send one reply

Reply privately through the original channel. Include only these two links:

- **Live app:** the working URL, accessible without login.
- **15-minute video:** a recording link the reviewer can open, for example Google Drive or Loom.

Check both links before sending. Show the code and Git history in the video. Keep your repository private.
