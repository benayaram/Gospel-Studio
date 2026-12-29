# Deployment and environment values

Start with a private staging deployment. No cloud resources are bundled. Use separate staging and production credentials. Never put a service account, database password, R2 secret or provider secret in VITE_ settings, source control or chat.

## Required for the hosted configuration

1. Create an Atlas database and dedicated read/write user scoped to that database. Allow the Render outbound IP ranges. Create a private R2 Standard bucket and a bucket-scoped object read/write token. Configure a verified sender with a transactional email provider. Check outbound SMTP connectivity from the host first. Render free services block common SMTP ports 25, 465 and 587. Use a provider-supported alternate port such as 2525 with STARTTLS or choose a compatible host. Production signup and recovery require working mail.
2. Create the Vercel project and reserve its stable HTTPS origin. Deploy the Render web service using render.yaml and Docker with the following Render-only values. Let Render assign PORT.

| Setting | What to enter |
|---|---|
| NODE_ENV | production |
| APP_URL | Exact Vercel origin including https, without a trailing slash |
| ADMIN_EMAIL | Lowercase address controlled by the administrator. Register and verify this mailbox first |
| MONGODB_URI | Atlas connection string including database name, e.g. mongodb+srv://USER:ENCODED_PASSWORD@CLUSTER/gospelstudio?retryWrites=true&w=majority |
| R2_ENDPOINT | https://ACCOUNT_ID.r2.cloudflarestorage.com |
| R2_BUCKET | Private bucket name |
| R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY | R2 S3 API credentials |
| SMTP_URL | Provider SMTP URL with encoded user and password, e.g. smtp://USER:PASSWORD@HOST:2525/?requireTLS=true |
| MAIL_FROM | Verified sender email |
| WORKER | embedded runs the worker as a child of the web process. For continuous operation set external and run npm run worker separately with matching environment |

3. Replace YOUR-RENDER-SERVICE.onrender.com in vercel.json with the actual backend host. Deploy Vercel using Vite, npm ci, npm run build and dist. Set VITE_CONTACT to the support email. Keep API calls same-origin through the rewrite so session cookies work. Verify /api/v1/health through both hosts, then test signup, mail, image download, logout, password reset, tenant denial, CSV generation and ZIP import on staging. Large requests may exceed proxy limits even below plan limits.
4. Alternatively serve the built frontend from Render directly and set APP_URL to that service origin. No Vercel rewrite is involved in this mode.

## Optional services

- FCM uses FIREBASE_SERVICE_ACCOUNT on Render as a single-line JSON service account, VITE_FIREBASE_CONFIG on Vercel as the public Firebase web config JSON and VITE_VAPID_KEY as the public Web Push certificate key. Enable Cloud Messaging, rebuild and test Account → Enable push over HTTPS. Keep credentials in secret settings. Job notices still appear in the app without FCM.
- Gemini reflections require GEMINI_KEY, GEMINI_MODEL and a positive integer GEMINI_MONTHLY_LIMIT on Render plus a plan with AI access. Use a documented model ID without the models/ prefix. Zero disables calls. The worker counts attempts per workspace and uses local captions on errors. Set provider-side limits too. No image generation or consumer app automation.
- For Razorpay sandbox only, set RAZORPAY_KEY_ID, RAZORPAY_SECRET and RAZORPAY_WEBHOOK_SECRET on Render. Configure the backend /api/v1/billing/webhooks/razorpay endpoint for payment.captured, payment.refunded and refund.processed. Verify signed capture before expecting access. Run node reconcile.mjs to flag mismatches and request signed webhook replay through the provider. This implements 30-day purchases, not recurring billing. Keep disabled for live sales until tested. Partial refunds, overlapping purchases, taxes and invoices need further work.
- Rebuild Vercel after any VITE_ changes. Restart Render and the worker after backend changes. Keep .env.example blank for secrets.

## Limits and release gates

Free tiers are metered. Render can sleep, interrupting generation and reminders until wake-up. Vercel Hobby has use restrictions including noncommercial use. Atlas storage and connections, R2 operations and storage, email and provider APIs all have limits. The example Free plan allows 40 new posts per calendar month, 1 brand, 5 MB ZIP uploads and 50 MB of unique stored PNGs per account. These are application settings, not infrastructure guarantees. Start with a small invite-only staging group and monitor total storage and traffic. Billing and AI may incur charges. Check current terms at [Vercel](https://vercel.com/docs/plans/hobby), [Render](https://render.com/docs/free), [Atlas](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/), [R2](https://developers.cloudflare.com/r2/pricing/) and [Firebase](https://firebase.google.com/pricing).

Before a public launch, verify providers end to end, add global spending controls and abuse protection, isolate ZIP processing, test large and multilingual layouts, implement object cleanup for failed writes, add monitoring, and finalize privacy, terms and retention. For backups, pause writes, export the Atlas database with mongodump and copy matching private R2 objects to independent encrypted storage. Restore both to an isolated environment with mail, payment and push disabled, check image hashes, open several restored posts and rehearse deletion recovery. Establish a retention period with the operator and test it before launch. No automated restore drill has been performed.

Remaining scope includes team memberships, configurable admin template library and abuse reports, complete version and payment reporting, yearly billing and subscriptions, provider-wide rate limits, dedicated month chunks for year jobs, worker heartbeat, hardened backup automation, and full production observability. The current app uses JavaScript, polling, account-level records and fixed leases. A full year consumes the current month's generation quota. Demo plan prices and quotas require operator approval.
