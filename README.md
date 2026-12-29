# Gospel Studio

Working local application for a single owner per ministry workspace. React and Vite serve the planner. Express provides the /api/v1 endpoints. A forked Node worker renders exact user-supplied text into PNGs with Canvas. No generative service is necessary. This is a development release, pending production hardening and provider validation.

## Local start

Use Node 24 and fonts with coverage for your language.

```sh
npm ci
npm run build
npm test
npm start
```

Open http://localhost:3000. No .env is necessary. The API starts the worker. SQLite and private PNGs live under .data. Keep this mode on a trusted machine. It skips email verification and disables mail recovery. A login replaces the prior session. To test local administration, register first, then set ADMIN_EMAIL to that exact lowercase address in .env and restart. Never reuse local unverified users in production.

For hot reload start the API then run npm run dev with APP_URL set to http://localhost:5173 in the API environment. The Vite proxy forwards /api. For Docker run docker build -t gospel-studio . and docker run --rm -p 127.0.0.1:3000:3000 -v gospel-data:/app/.data gospel-studio.

## Creator walkthrough

1. Start creating free, register, set a ministry name, select typography, and save. Only upload assets you have permission to use.
2. Choose Create posts. Start and end dates are inclusive. Without a schedule the same verse repeats. Choose Full month for a batch. Random is deterministic by date. Preview uses browser fonts, so check the actual exported PNG before approval.
3. For distinct days import a UTF-8 CSV with date,verseText,reference,translation columns or an array of JSON objects with those keys. Use YYYY-MM-DD, quote CSV fields containing commas, and supply verified text and correct licensing. The sample is a KJV excerpt. Distribution rights vary by jurisdiction.
4. Check Jobs for progress and retry errors. Review day variants, edit caption and layout, verify rights and approve. Share manually or download the PNG. Batch ZIP export requires a plan with batch enabled. Posted status records your manual action.
5. Import ZIP accepts dated PNG/JPEG/WebP names or metadata.csv / manifest.json at archive root. Use imagePath relative to the root, date and optional verseText, reference, translation, caption, hashtags, altText and license. Assign unmatched dates before import. Blank dates are skipped. The same archive hash commits once. Replace archives the old primary. Files are normalized to PNG.
6. Account contains notification settings, profile, password reset, JSON export and deletion. Download images separately. Admin and billing accounts require operator review for deletion. Disabling push clears all registered devices.

## Tests and operations

npm test uses a temporary local database and a test server on port 3197. For interactive browser validation install Python Playwright and Chromium, start the local app without SMTP, then run CHROMIUM='' python smoke.py after python -m playwright install chromium. The script registers a disposable test account, generates the current month, downloads a PNG, approves a post and imports a dated ZIP. Use a disposable data directory. CI also checks formatting and the production build.

Check GET /api/v1/health for metadata connectivity. Alert on failed or stale job items and API failures. Revisions provide optimistic concurrency. On HTTP 409 refresh and retry. Each user record holds workspace metadata, quotas, plan snapshots, jobs and revisions, capped at 12 MB. Image bytes live separately. MongoDB indexes initialize on startup. This design suits small pilots. For high volume, migrate to separate indexed job, post, payment and audit collections before reaching the document cap.

Read DEPLOY.md before configuring public access.
