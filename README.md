# Linkora

**Stop. Scan. Stay Safe.**

Linkora is a full-stack consumer cybersecurity web application built to help everyday internet users identify phishing links, suspicious QR-code destinations, fraudulent emails, and unsafe websites.

---

## Four Core Scanners

1. **URL Scanner**
   - Normalizes and validates HTTP/HTTPS URLs.
   - Detects deceptive `@` userinfo tricks, raw IP hostnames, IDN homoglyph spoofing, unusual ports, excessive subdomains, brand impersonation, and shortened links.
   - Performs SSRF-protected redirect inspection before evaluating final destinations.
   - Queries Google Web Risk, VirusTotal, and abuse.ch URLhaus on the server.

2. **QR Code Scanner**
   - Supports QR image uploads (up to 5MB) and live camera scanning using `jsqr` locally in the browser.
   - Displays the decoded destination clearly before any action is taken and never auto-opens links.
   - Submits decoded destinations through the backend URL threat engine.

3. **Email Phishing Checker**
   - Accepts pasted email text or `.eml` file uploads (up to 2MB).
   - Inspects sender display-name spoofing, `Reply-To` mismatches, urgency/social-engineering cues, risky attachment types, embedded links, and original SPF/DKIM/DMARC headers when present.
   - Runs extracted links through the URL threat detection engine and uses Gemini for supplementary language cue analysis when available.

4. **Website & Domain Inspector**
   - Checks domain registration age via ICANN RDAP, DNS records (`MX`, `SPF`, `DMARC`, `NS`), HTTPS/TLS certificate status, and safe redirect behavior.
   - Evaluates domain reputation and hosting IP reputation (strictly on resolved public IPs) using Google Web Risk, VirusTotal, URLhaus, and AbuseIPDB.

---

## Verdict Categories

Every scan produces one of four plain-English assessments:

- **`MALICIOUS`**: Reliable evidence of malicious activity was found.
- **`SUSPICIOUS`**: Warning indicators or concerning evidence were observed.
- **`LIKELY SAFE`**: Available checks found no significant threat indicators.
- **`UNABLE TO VERIFY`**: Insufficient evidence, unavailable verification services, or failed checks.

Every report includes:
1. Overall security assessment
2. Main findings (distinguishing confirmed threat intelligence from heuristic observations)
3. Why the result was produced
4. Recommended next action
5. Clear explanation of any verification limitations

---

## Setup & Installation

Node.js 22.x is used for local Node.js and Vercel deployments.

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` (or configure secrets in your hosting platform):
```bash
cp .env.example .env
```

Environment variables:
- `DATABASE_URL` *(optional for guest scanning; required for accounts and persistence)*: PostgreSQL connection string, preferably a Neon pooled connection string for serverless deployments.
- `GOOGLE_WEB_RISK_API_KEY`, `VIRUSTOTAL_API_KEY`, `URLHAUS_AUTH_KEY`, `ABUSEIPDB_API_KEY` *(optional)*: server-side threat-intelligence provider credentials. Each provider is unavailable without its key.
- `GEMINI_API_KEY` *(optional)*: supplementary explanations and email language analysis.
- `ENABLE_WEB_RISK`, `ENABLE_VIRUSTOTAL`, `ENABLE_URLHAUS`, `ENABLE_ABUSEIPDB` *(optional)*: set a provider switch to `false` to disable that provider; otherwise a configured provider is enabled.
- `APP_URL` *(currently unused by the application)*: retained in the template for compatibility.
- `NODE_ENV` and `PORT`: local Node server settings. Vercel supplies its runtime configuration.

`DISABLE_LOCAL_DB_FALLBACK` and `LINKORA_RUNTIME` are Cloudflare Worker runtime settings from `wrangler.jsonc`; do not set them as Vercel secrets. Vercel disables the SQLite fallback in its API entry point because serverless filesystems are not persistent. `DISABLE_HMR` is a local Vite development setting. `TEST_REAL_FETCH` is only for tests that explicitly exercise live network behavior. `VERCEL` is supplied by Vercel and must not be added as a secret.

### 3. Database Setup (Optional PostgreSQL)
If `DATABASE_URL` is configured, the backend automatically runs `migrations/001_initial_schema.sql`-compatible table initialization on startup. You can also apply `migrations/001_initial_schema.sql` directly to your PostgreSQL database. The Node.js server supports PostgreSQL through `pg`; Cloudflare Workers use Neon's serverless PostgreSQL driver and require a Neon connection string for account storage.

### 4. Run Locally
```bash
# Cloudflare-compatible Vite + Express Worker development server
npm run dev

# Run automated tests
npm test

# Type-check
npm run lint

# Build & run production server
npm run build
npm start

# Run the Node.js development server instead
npm run dev:node
```

### Cloudflare Workers

The Cloudflare Vite plugin builds the React SPA as static assets and routes `/api/*` requests through the existing Express API. Configure secrets in Cloudflare (never in `wrangler.jsonc` or source control):

```bash
npx wrangler secret put DATABASE_URL
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put GOOGLE_WEB_RISK_API_KEY
npx wrangler secret put VIRUSTOTAL_API_KEY
npx wrangler secret put URLHAUS_AUTH_KEY
npx wrangler secret put ABUSEIPDB_API_KEY
```

`DATABASE_URL` is required for registered accounts and persistent history; without it, guest scans remain available but account persistence is disabled. Local Worker secrets belong in an ignored `.dev.vars` file. Build and validate locally with `npm run build` and `npm run preview`; deploy explicitly with `npm run deploy`.

### Vercel

Import the `main` branch without changing the existing Cloudflare configuration. Configure:

- **Framework Preset:** Vite
- **Root Directory:** repository root
- **Build Command:** `npm run build:vercel`
- **Output Directory:** `dist/client`
- **Install Command:** `npm ci`
- **Node.js Version:** 22.x

The `api/[...path].ts` Node function passes every `/api/*` request to the existing Express app; Vercel serves the Vite output for assets and the SPA rewrite for frontend routes. Configure `DATABASE_URL` and any provider keys above as Vercel environment variables (Production, Preview, and Development as needed); no key values belong in this repository. `DATABASE_URL` is needed for account/session persistence. The API function reuses its database pool within a warm instance and Vercel does not use the local SQLite fallback.

Vercel serverless instances are ephemeral: in-memory rate-limit buckets and guest scan lookups are per-instance and are not durable or shared across instances. Logged-in history and account sessions are database-backed. Domain inspection, DNS/TLS checks, and provider calls are subject to the selected Vercel plan's function execution limits; long or cold external checks may time out. Configure a Neon pooled connection string and ensure the Vercel plan permits the duration needed by the complete checks.

---

## Security & Privacy Architecture

- **Server-Side Secrets Only:** All threat-intelligence API keys and Gemini keys are read exclusively on the backend and never sent to the browser.
- **SSRF Prevention:** Hostnames and every redirect hop are resolved and validated against loopback, RFC 1918 private networks, link-local, carrier-grade NAT, and cloud metadata (`169.254.169.254`) ranges prior to network requests.
- **Rate Limiting:** Built-in sliding-window rate limits protect scan and authentication routes.
- **Privacy-Conscious Persistence:** Only scan IDs, scan types, timestamps, sanitized target references, verdicts, and summarized findings are persisted (never full raw emails, sensitive URL tokens, or uploaded QR images).
