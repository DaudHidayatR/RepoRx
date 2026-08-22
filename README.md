# RepoRx

RepoRx is a browser-first repository security reviewer that turns static repository signals into prioritized, evidence-backed remediation. Give it a public GitHub repository URL or a local ZIP; it reports what it found, where it found it, why it matters, what to change, and which trusted source supports the recommendation.

**[Live demo](https://reporx.daud28ramadhan.workers.dev)** · **Contact:** [me@daudhr.com](mailto:me@daudhr.com)

## Why RepoRx exists

Repository security guidance is spread across hosting controls, CI workflows, container files, dependency metadata, and secret-handling practices. Existing platforms are valuable, but their coverage may depend on repository visibility, paid features, hosted configuration, history, or specialist interpretation. A numeric score can also hide the difference between one urgent credential exposure and several low-impact hygiene gaps.

RepoRx takes a narrower approach:

1. **Review accessible repository files without executing them.**
2. **Show redacted evidence and explicit coverage limits.**
3. **Prioritize concrete fixes instead of presenting a dominant score.**
4. **Keep local ZIP analysis in the browser.**

RepoRx complements GitHub security features, OpenSSF Scorecard, CodeQL, Semgrep, Gitleaks, and similar tools; it does not replace them.

## Installation

### Prerequisites

- [Bun](https://bun.sh/docs/installation)
- A modern browser with Web Worker and File API support

### Run locally

From a RepoRx checkout:

```bash
cd reporx
bun install
bun run dev
```

Open the local URL printed by Vite. No database, account, API key, or local security scanner is required.

Local development supports **ZIP upload** and **Try Demo**. Public GitHub URL scanning is available on the deployed Cloudflare version, not through `bun run dev`: Vite starts only the browser frontend, while `/api/github/:owner/:repository` is implemented by `worker.ts`. That Worker validates the requested repository, retrieves and bounds the archive from `codeload.github.com`, and streams it to the shared browser scanner. Plain Vite has no local handler for that route.

### Production build and checks

```bash
bun run lint
bun run typecheck
bun run test
bun run build
```

Preview deployment packaging without Cloudflare credentials:

```bash
bun run deploy:dry-run
```

### Get Cloudflare credentials

RepoRx deploys one Worker plus bundled static assets. It does not need DNS, Pages, R2, D1, KV, billing, or account-administration permissions.

#### 1. Create the minimally scoped API token

1. Sign in to the [Cloudflare dashboard](https://dash.cloudflare.com/).
2. Open [**My Profile → API Tokens**](https://dash.cloudflare.com/profile/api-tokens/) and select **Create Token**.
3. Select **Create Custom Token**.
4. Name it `RepoRx deploy`.
5. Under **Permissions**, add exactly:

   | Scope | Permission | Access |
   | --- | --- | --- |
   | Account | Workers Scripts | Edit |

6. Under **Account Resources**, choose **Include → Specific account → your account**. Do not select all accounts.
7. Leave **Zone Resources** empty. IP filtering and token expiry are optional hardening controls.
8. Select **Continue to summary → Create Token**.
9. Copy the token immediately. Cloudflare shows the secret only once; this is `CLOUDFLARE_API_TOKEN`.

The `Workers Scripts: Edit` permission is sufficient for this project's `wrangler deploy` because `wrangler.jsonc` deploys only `worker.ts` and `dist/` static assets. Add another permission only if you later add a Cloudflare resource that requires it.

#### 2. Copy the account ID

1. Open [**Workers & Pages**](https://dash.cloudflare.com/?to=/:account/workers-and-pages).
2. Under **Account Details**, copy **Account ID**; this is `CLOUDFLARE_ACCOUNT_ID`.
3. If that section is unavailable, press `Ctrl/Cmd + K` in the dashboard and select **Copy account ID**.

#### 3. Configure and deploy

```bash
cp .env.example .env
```

Paste both values into `.env`:

```dotenv
CLOUDFLARE_API_TOKEN=your_scoped_workers_api_token
CLOUDFLARE_ACCOUNT_ID=your_cloudflare_account_id
```

Deploy:

```bash
bun run deploy
```

Wrangler automatically loads `.env` from the project directory. `.env` is ignored by Git. Never commit or share real credentials.

Cloudflare references: [create an API token](https://developers.cloudflare.com/fundamentals/api/get-started/create-token/), [API-token permissions](https://developers.cloudflare.com/fundamentals/api/reference/permissions/), and [find the account ID](https://developers.cloudflare.com/fundamentals/account/find-account-and-zone-ids/).

## How it works

```text
Public GitHub URL ── Cloudflare streaming proxy ─┐
                                                ├─ archive safety checks
Local ZIP ───────── browser only ───────────────┘
        → selective extraction
        → normalized repository model
        → deterministic Web Worker rules + bounded OSV lookup
        → redacted findings
        → prioritized remediation and reports
```

Local ZIP contents stay in the browser tab. Public GitHub mode streams the selected public archive through the minimal Cloudflare Worker. Both paths use the same archive controls and deterministic TypeScript scanner. Repository code is never executed, and RepoRx has no database, authentication, telemetry, or runtime AI decision-making.

## Usage

1. Paste a public `https://github.com/owner/repository` URL, upload or drag a `.zip`, or select **Try Demo**.
2. Wait for retrieval, archive inspection, extraction, native review, and OSV coverage stages.
3. Start with **Top Fixes**, then filter findings by severity, category, confidence, or text.
4. Open a finding for redacted evidence, bounded code context, explanation, limitations, remediation, and its trusted reference.
5. Export the review as Markdown or standalone offline HTML.

Reset removes the current analysis state. GitHub mode supports a branch or ref URL when the ref satisfies the bounded route format.

## Features

RepoRx currently registers **19 checks** across six review areas: 18 native deterministic rules and one OSV advisory check. OSV is an availability-dependent enrichment; native findings remain available if OSV fails.
| Area | Rules | What RepoRx checks |
| --- | ---: | --- |
| GitHub Actions | 4 | Broad token permissions, mutable third-party action references, `pull_request_target`, and direct untrusted-context interpolation in scripts. |
| Potential secrets | 4 | Private-key markers, provider-token formats, credential-bearing database URLs, and contextual high-entropy values. Evidence is irreversibly redacted. |
| Docker | 4 | Final root user, mutable base-image references, world-writable permissions, and secret-like build variables. |
| Repository hygiene | 3 | Security policy, tracked environment files, and supported dependency-update automation. |
| Dependency hygiene | 3 | Missing npm-family lockfiles, wildcard versions, and cleartext HTTP dependency sources. |
| OSV intelligence | 1 | Published advisories matching exact npm versions resolved from `package-lock.json` v2/v3. |

Additional product capabilities:

- Public GitHub archive review and local drag-and-drop ZIP review through one scanner pipeline.
- Metadata-first ZIP defenses: path validation, encryption rejection, entry/expansion/file/text budgets, compression-ratio checks, nested-archive rejection, and binary/generated-directory skipping.
- Severity and confidence kept separate, with qualitative posture and remediation-first Top Fixes.
- Evidence context, beginner-friendly explanations, copy actions, deep links, rule coverage, search, filters, keyboard shortcuts, and responsive result views.
- Synthetic Demo Mode that runs through the real scanner rather than showing static findings.
- Redacted Markdown and self-contained HTML reports; untrusted report text is escaped and references are restricted to HTTPS.
- Explicit OSV coverage states: complete, limited, failed, or not applicable.

## Security, privacy, and limits

RepoRx performs bounded static inspection. It cannot inspect Git history, private repository settings, runtime behavior, exploitability, credential validity, organization policy, or every dependency ecosystem. It is not full SAST, DAST, malware analysis, or a compliance certification. A clean review is not a security guarantee.

Current experimental archive limits are 25 MiB compressed, 10,000 entries, 100 MiB declared expansion, 2 MiB per ordinary file, 5 MiB per selected manifest, 30 MiB analyzed text, and a 100:1 compression ratio. These are RepoRx product safeguards, not limits prescribed by OWASP or another standard.

## Architecture

- **UI:** React 19, TypeScript, and Vite
- **Archive processing:** `unzipit` in a dedicated Web Worker
- **Analysis:** deterministic TypeScript rules plus bounded OSV requests
- **GitHub retrieval and hosting:** minimal Cloudflare Worker with Workers Static Assets
- **State:** browser memory only; no server-side repository persistence

## References and source trust

RepoRx rule guidance is based on primary sources owned by the platform, standard, or project being described. Those sources are authoritative for their documented behavior and recommendations; RepoRx's severities, prioritization, posture labels, heuristics, and numeric processing limits remain product decisions.

| Source | Used for | Why it is trusted |
| --- | --- | --- |
| [GitHub: Secure use reference](https://docs.github.com/en/actions/reference/security/secure-use) | Workflow token scope, untrusted input, privileged triggers, and immutable action pinning | First-party GitHub Actions security documentation. |
| [GitHub security features](https://docs.github.com/en/code-security/getting-started/github-security-features) | RepoRx scope boundaries and comparison with hosted security controls | First-party documentation for GitHub's own security platform. |
| [Dockerfile `USER`](https://docs.docker.com/reference/dockerfile/#user) | Container runtime-user guidance | First-party Dockerfile reference. |
| [Docker build secrets](https://docs.docker.com/build/building/secrets/) | Avoiding secrets in build arguments and environment variables | First-party Docker Build documentation. |
| [OWASP Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html) | Secret storage, access control, rotation, and lifecycle guidance | Official OWASP Cheat Sheet Series guidance. RepoRx redaction and no-validation behavior remain product policy. |
| [Cloudflare Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/) | Packaging the built frontend and Worker as one deployment | First-party Cloudflare deployment documentation. |
| [OpenSSF Scorecard checks](https://github.com/ossf/scorecard/blob/main/docs/checks.md) | Repository-practice checks, limitations, and comparison boundary | Maintained documentation in the official OpenSSF Scorecard repository. |
| [OSV API](https://google.github.io/osv.dev/api/) | Exact package-version vulnerability queries and advisory data | Official API documentation for the OSV service used by RepoRx. |
| [MDN File API](https://developer.mozilla.org/en-US/docs/Web/API/File_API/Using_files_from_web_applications) | Local file selection and drag-and-drop behavior | Widely reviewed browser-platform documentation maintained by Mozilla contributors. |
| [MDN Web Workers](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers) | Background scanner execution and browser isolation model | Widely reviewed browser-platform documentation maintained by Mozilla contributors. |
| [Cloudflare Workers Streams](https://developers.cloudflare.com/workers/runtime-apis/streams/) | Streaming GitHub archives without intentional full buffering in the Worker | First-party Cloudflare runtime documentation. |
| [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/) | Deployment-runtime resource constraints | First-party Cloudflare platform documentation. |


## Contributing

Keep findings deterministic, evidence-backed, redacted, and proportionate. Before submitting a change, run `bun run lint`, `bun run typecheck`, `bun run test`, and `bun run build`. New rules need authoritative references plus positive and negative behavioral coverage.

## License

Licensed under the [MIT License](LICENSE).
