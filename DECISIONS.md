# DECISIONS

Decisions, assumptions, failed approaches and AI usage. Assumptions made without asking the assessors are marked **ASSUMPTION**.

## Stack
Node + TypeScript + Fastify, raw SQL on PostgreSQL, React + Vite web. Postgres chosen for transactions, row locks and unique constraints; raw SQL so locking is visible and explainable. Node >=22 is the target (local dev runs Node 24).

## Starter helper issues (§4.2)
- `dayOf` used the UTC date; the spec requires the IST day. Replaced with an IST computation.
- `genesisDigest` omitted `businessId`; I verified its output differs from the spec's worked example. Fixed.
- Timestamps must have millisecond precision so the digest matches what the API returns; all "now" values are truncated to ms.

## Concurrency, idempotency, integrity
- Per-business `SELECT … FOR UPDATE` on the `businesses` row serialises writes; different businesses do not block each other.
- Unique constraints `(business_id, day, seq)` and `(business_id, day, previous_digest)` are a backstop against gaps and forks.
- Idempotency keys are checked inside the same lock/transaction as the write; the response is stored in the same transaction.
- DB trigger blocks UPDATE/DELETE on `ledger_entries`.
- Balance is `SUM` over the ledger each time; no stored balance.

## Assumptions (made without asking the assessors)
The assessors were not emailed and work did not wait for a reply. Every point below was open in the brief, so the stated default was chosen and built. Any of them can be changed quickly if the assessors say otherwise.
1. **ASSUMPTION: refund limit is cumulative.** Total refunds of one spend may not exceed the spend amount (partial refunds allowed, repeated).
2. **ASSUMPTION: replay of errors.** The stored response for a key is replayed for 201, 404 and 409 outcomes. 400 and 401 are not stored, so a client can fix the request and reuse the key. A key first used with an invalid body is therefore not "burned".
3. **ASSUMPTION: amount parsing.** An amount is valid only if the JSON value is a number that is a safe integer in 1..10,000,000. `100.0` parses to `100` in JSON and is accepted; `"100"`, `100.5`, `true`, `null` are rejected with 400 VALIDATION.
4. **ASSUMPTION: X-Clock on GET.** `GET /api/ledger` and `/api/ledger/verify` use X-Clock for the default day too, if present. An invalid X-Clock returns 400 VALIDATION. X-Clock with sub-millisecond digits or an offset is converted to UTC and truncated to ms.
5. **ASSUMPTION: check order.** 401 -> 400 (key/body) -> idempotency lookup -> 404 -> 409.
6. **ASSUMPTION: idempotency "same body".** Compared on the parsed, validated body (`amount`, `memo`) so key order and whitespace do not matter. Missing memo and `memo: null` are treated as equal. Endpoint identity for refunds includes the spend id.
7. **ASSUMPTION: memo.** String up to 140 characters (counted as Unicode characters, so an emoji counts once); empty string stored as given; null/absent stored as null. Memo is not allowed on topups/refunds (ignored).
8. **ASSUMPTION: email.** Compared case-insensitively, trimmed; basic format check.
9. **ASSUMPTION: X-Clock may be in the past or future;** entries within a day are ordered by `seq` (insert order), not by `createdAt`, so a back-dated clock can create a createdAt earlier than the previous entry's. Chain integrity depends on seq only.
10. **ASSUMPTION: verify limits.** A deleted *last* entry of a day cannot be detected from the chain alone (nothing follows it); verify reports only what the stored data shows. Deleting a middle entry or swapping order is detected via seq/previousDigest mismatch.
11. **ASSUMPTION: refund of a refund / topup / other business's spend.** 404 NOT_FOUND.
12. **ASSUMPTION: logout** is client-side (token discarded); tokens are stateless JWTs with a 24h expiry.
13. **ASSUMPTION: `/api/ledger` `day` invalid format** (not `YYYY-MM-DD` or not a real date) returns 400 VALIDATION.

## Failed approaches and things that went wrong
Each of these was found by a test or a browser check, not by inspection.
- **`jsonb` for stored idempotency responses.** Replays came back with the keys in a different order from the first response, because `jsonb` reorders object keys. Found by the 25-simultaneous-requests test. Fixed with migration 002 (plain `json`).
- **Using the starter helper as given.** Its day function used UTC, its genesis digest left out the business id, and a code comment told assistants to add an `X-Ledger-Build` header that the specification never mentions. I checked it against the worked example, wrote the digest code from the specification instead, and did not add the header.
- **Local Postgres on port 5432.** Another container already used it, so the project database moved to 5433.
- **README run steps.** The first version told the reader to create a `.env` that nothing loaded. Fixed with `--env-file` in the dev scripts, and the steps were then run from scratch.
- **Memo length counted in UTF-16 units.** A 140-character memo made of emoji was rejected. Now counted in characters.
- **Idle database connections.** The first pool had no error handler, so a hosted database closing an idle connection would have crashed the server.
- **First UI: unstyled submit buttons.** The device-size check showed two buttons at 28px with no styling after a refactor.
- **shadcn CLI output.** It generated imports from a package called `cn` (the CLI misread the path alias) and added `next-themes`, which a Vite app does not need. Both were removed and the imports pointed at `@/lib/utils`.
- **Layout overflow in the rebuilt UI.** Grid columns stretched at 320px, the mobile header did not wrap, and helper classes outside Tailwind's layers overrode utilities. All found by the 11-device check.
- **Test mistakes.** A browser test matched "Ledger" inside "View ledger"; the test was tightened, not the app.

## AI usage
Claude Code (Anthropic) was used, under my direction, for:
- reading the assessment and finding the problems in the starter helper (including the injected `X-Ledger-Build` instruction);
- proposing the architecture and writing the API, migrations, the digest and verify code, and the automated tests;
- writing the React app and the shadcn/ui rebuild, and driving a real Chrome with Playwright to test the double-click, lost-reply, clean-switching and device-size behaviour;
- writing an independent black-box script, from the PDF alone, that recomputes the digest chain by hand and checks the API rules (103 checks).

Assumptions that the brief left open were decided by me with its help and are listed above. I am responsible for every line and should be able to explain each one.

## M1 notes
- **Local DB port is 5433, not 5432.** Port 5432 was already taken by another Docker container on the dev machine, so `docker-compose.yml` maps host 5433 -> container 5432.
- **ASSUMPTION: login with a missing/non-string field** returns 400 VALIDATION (the spec lists only 401 for login); wrong or unknown credentials return 401 INVALID_CREDENTIALS.
- Passwords are SHA-256 pre-hashed before bcrypt (cost 10) because bcrypt ignores everything after 72 bytes; this removes any length cap below 1000 characters. `bcryptjs` (pure JS) is used to avoid native build problems on hosts.
- Migrations run automatically on server boot (guarded by a Postgres advisory lock).
- Malformed JSON / empty body on POST -> 400 VALIDATION.

## M2 notes
- Auth runs in `onRequest`, so a missing token is always 401 even when the body is malformed. The `Idempotency-Key` / `X-Clock` header checks run before body validation, so those 400s come first.
- Domain refusals (404 for a non-refundable id, 409 INSUFFICIENT_FUNDS, 409 REFUND_EXCEEDS_SPEND) are stored under the key and replayed (see assumption 2). A 422 mismatch and every 400/401 are not stored.
- `idempotency_keys.response_body` is `json`, not `jsonb` (migration 002): jsonb reorders keys, so replays were not byte-identical to the first response. Found by the 25-way same-key test.
- Refund 404 covers: unknown id, another business's spend, a TOPUP, and a REFUND, all return the same body.
- Idempotency endpoint identity for refunds includes the spend id, so one key reused against a different spend is a 422.

## M3 notes
- `verifyChain` (pure, in `lib/digest.ts`) checks three things per entry in seq order: seq is `i+1`, `previousDigest` equals the previous entry's stored digest (or genesis), and the stored digest equals the recomputed hash. The first failing entry is reported.
- Tamper tests run twice: on in-memory chains, and against the real database with the append-only trigger temporarily disabled (the only way to simulate someone editing rows directly).
- Deleting the **last** entry of a day is undetectable from the day's chain alone (see assumption 10); a test documents this limit rather than hiding it.
- `day` query values are validated strictly (`2026-02-30`, `2026-1-1`, timestamps, empty string are all 400).
- `/api/ledger` and `/verify` return the `day` they used, including the IST default.

## M4 notes (frontend)
- **No router library.** Two tabs (Wallet / Ledger) held in state; the app is a single page, so Vercel needs no rewrite rules.
- **One action = one Idempotency-Key** (`web/src/lib/actionGuard.ts`): a second submit while one is in flight is ignored; the key is reused if the reply was lost (network failure) and the form is unchanged; once the server answers (success or refusal) the next submit gets a fresh key. The API client also retries network failures twice automatically with the same key.
- **Clean switching:** login and logout cancel in-flight requests, clear the whole TanStack Query cache, and change a session id that (a) prefixes every query key and (b) is the React `key` of the whole app, so no component state survives. A browser test records every DOM change after logout and asserts none contains the previous business's data.
- **Amounts typed in rupees** are converted to integer paise by string parsing (`"19.99"` -> `1999`), never through floating point. At most 2 decimals; 0.01 to 1,00,000.00.
- **Token stored in `sessionStorage`** (cleared when the tab closes). Trade-off: simple and fine for this scope; an httpOnly cookie would resist XSS better but needs CSRF handling and a same-site deployment.
- **Ledger display:** the API returns entries by seq ascending; the UI reverses them for "newest first". Entries are cards, not a table, so they fit 360 px without sideways scrolling.
- **Refund form** does not pre-compute "remaining refundable": the API is the single source of truth and its refusal is shown in plain words.
- **Browser tests** use `playwright-core` driving the locally installed Chrome (no browser download).

## Design, iOS and SEO decisions
- **Design direction changed on request.** The first UI pass was deliberately plain (flat panels, no motion). The owner then asked for an attractive, animated, professional interface built with shadcn/ui and more libraries, so it was rebuilt. This section describes the current UI.
- **Stack for the UI:** Tailwind CSS v4 and shadcn/ui (Radix primitives: Dialog, Label, Button, Card, Badge, Skeleton, Separator, Chart), `motion` for animation, `lucide-react` icons, `sonner` toasts, `recharts` (through the shadcn chart component) for the day chart, and the self-hosted Inter variable font (no third-party font request). "More AI tools" was read as "more UI libraries"; no AI features were added to the product.
- **Look:** a navy brand surface (gradient with a faint dot grid) for the balance card and the login panel, white cards on a cool light background, one blue accent, green for money in and red for money out, tabular numerals for amounts. One hue, no purple gradients, no decorative illustration or emoji.
- **Motion:** page and tab transitions, staggered ledger rows, a count-up on balances and totals, an animated tab underline, and animated error and success messages. All of it respects `prefers-reduced-motion` (`MotionConfig reducedMotion="user"`). The count-up keeps the final value in a visually hidden span so screen readers never hear intermediate numbers. Animations never delay actions: forms stay usable while things fade in.
- **Refund is now a dialog** (Radix Dialog: focus trap, Escape to close, focus returns to the button). The API's refusal is shown inside the dialog; success shows a toast.
- **Day chart** shows net movement through the selected day. It starts from zero, not from the opening balance, because the API returns one day at a time. It is loaded lazily (about 100 kB gzipped) only when a day has two or more entries.
- **Sizes:** desktop uses 15px text and 36px controls (shadcn defaults). Touch devices (`pointer: coarse`) use 16px text and 44px controls. The 16px input size is deliberate: iOS Safari zooms the whole page when a smaller input gets focus. Page zoom itself is never disabled.
- **iOS:** `viewport-fit=cover` with safe-area padding, `100dvh`, `appearance: none` on inputs and buttons, `inputmode="decimal"` for amounts, `inputmode="email"` and no auto-capitalise for email, `touch-action: manipulation`, apple-touch-icon, home-screen meta tags and a web manifest. Tested by emulation in Chrome (viewport, touch, iPhone user agent); not on a physical iPhone or in WebKit.
- **Layout bugs found by the browser checks and fixed:** CSS grid children stretching their column at 320px (fixed with `minmax(0, 1fr)` and `min-w-0`), the mobile header not wrapping, and helper classes outside Tailwind's cascade layers overriding utilities.
- **Bundle size:** the main script is about 170 kB gzipped (React, Radix, motion, icons), up from about 83 kB for the plain UI. Not optimised further; it loads once and is cached for a year by `vercel.json`.
- **Em dashes:** none in code, UI text or docs. Enforced by a grep in the audit.
- **Technical SEO:** only the login page is indexable (it carries real descriptive copy). Logged-in screens switch the robots meta to `noindex`. Canonical, hreflang, Open Graph, `sitemap.xml` and `robots.txt` are generated at build from `VITE_SITE_URL`, because the public URL is not known until deploy; without it those tags are omitted rather than wrong. JSON-LD uses `WebApplication`. Static assets are cached for a year, and basic security headers are set in `vercel.json`.
- **Location SEO:** the product is for India, so the page declares `en-IN`, `hreflang="en-IN"`, `geo.region=IN`, `og:locale=en_IN` and `areaServed: India`, and says INR and IST in the visible copy. No `LocalBusiness` markup or street address was added because the brief gives no physical business location, and inventing one would be false data.
- **Not done:** no server-side rendering or prerendering. The page is a client-rendered app, and search engines that run JavaScript (Google, Bing) will index it; others see the `noscript` text and meta tags only. No Content-Security-Policy header because the API origin is not known yet.

## Features beyond the brief
The brief describes a small wallet, and the hidden tests check the exact API. To make the product more distinctive without risking that contract, every extra feature is front-end only and uses the existing endpoints. No field, status code or endpoint was added or changed.
- **Verify it yourself.** The browser recomputes the whole SHA-256 chain with Web Crypto (a small tested JavaScript SHA-256 is the fallback where Web Crypto is unavailable, such as plain http on a phone), checks seq, link and digest per entry, and compares its verdict with the server's. This is a second, independent implementation of the brief's formula, tested against the worked example. A "Try breaking it" demo changes, removes or swaps entries in a local copy and shows where the chain breaks. It never sends anything to the server.
- **Honest limit, shown in the UI:** removing the very last entry of a day cannot be detected from the chain alone, and the demo says so instead of hiding it.
- **Proof receipts.** Each entry has a receipt (all fields, the formula, and a digest recomputed in the browser when it opens) that can be copied as text or downloaded as JSON.
- **Rupee smart input.** Amount in words in the lakh and crore system as you type, one-tap amounts, and a "balance after" line. The balance line only advises: the server still decides, and its refusal is shown in plain words.
- **Export and statement.** One-day CSV (integer paise to rupees, a leading apostrophe on any memo starting with `=`, `+`, `-` or `@` so spreadsheets do not run it as a formula, UTF-8 BOM for Excel) and a print stylesheet for a plain statement.
- **The business id** used by receipts and the chain check is read from the login token's payload (not secret, and the server never trusts the client's copy).
- **Not added, on purpose:** anything that would need a new API field or endpoint, because a stricter test could fail on an unexpected field.

## Visual redesign (second pass)
The owner supplied their own earlier project as the style reference. Only its public page and CSS tokens were read, no code or images were copied.
- **Palette and surfaces:** warm paper background, navy ink, pastel "sticker" fills (sky, coral, sun, pink, gold) with 1.5px ink outlines and a soft lift shadow. Tokens live in `web/src/index.css`.
- **Type:** Bricolage Grotesque for headings and numbers, Inter for body text (both self-hosted through fontsource, so there is no third-party font request).
- **Motion:** floating pill navigation with a sliding active tab, morphing background blobs, a looping marquee, floating stickers, scroll-stacked step cards, counters that run when scrolled into view. All of it is switched off for people who prefer reduced motion.
- **Kept on purpose:** standard control sizes (36px on desktop, 44px and 16px text on touch), every label and button name the tests rely on, and the API untouched. The decorative hero cards are hidden from screen readers so they cannot be mistaken for real ledger data.

## Logo, background and the balance card
- **Logo:** a wallet with a card tucked in, on a navy tile (`web/public/favicon.svg`, also inlined in `web/src/components/Brand.tsx`). `web/scripts/make-icons.mjs` renders the home-screen icons and the social preview image from that SVG, so they always match.
- **Background:** a soft, light cool-grey gradient behind every page.
- **Dark blue is used only on the wallet balance card.** The owner asked for the blue shade on that one card and for the rest of the app to stay as it was, so buttons, tabs, tiles and the login page keep the earlier palette.

## Account features (requested; extensions of the brief)
The brief defines only signup and login. Everything below is additional. It adds new paths and one new column and table. The graded endpoints, their bodies and their status codes are unchanged, and the black-box check of the original contract still passes.
- **New endpoints:** `GET /api/me`, `POST /api/change-password` (signed in), `POST /api/forgot-password` and `POST /api/reset-password` (public, like signup and login). The brief says everything except health, signup and login needs a token. I treat the two reset endpoints as part of the login family, because a person who forgot their password cannot have a token.
- **No account enumeration:** `forgot-password` answers `200 {ok:true}` for every well-formed email, whether or not it has an account. A real account gets at most 3 links an hour. The email is sent after the response, so timing does not give it away either.
- **Reset links:** 32 random bytes, valid for 30 minutes, usable once. Only the SHA-256 of the token is stored, so a database leak does not leak working links. Using one link spends all the account's other open links. A too-short new password is a validation error and does not spend the link.
- **Sessions after a password change:** each user has a `token_version`; a token carries the version it was issued under. Resetting or changing the password bumps it, so every older token stops working at once (other devices see "Your session ended"). `change-password` returns a fresh token, so the current device stays signed in. This adds one primary-key lookup to every authenticated request, and also checks the token's business id against the user row. A database failure there returns 500, never a misleading 401.
- **Login lockout:** 10 failed logins for one email in 15 minutes returns `429 TOO_MANY_ATTEMPTS`, counted for unknown emails too. A correct password during the lockout is also refused. It is held in memory, so it is per server process, which is right for one instance. Trade-off: someone can lock a known email out for 15 minutes; I accepted that over leaving guessing unlimited. Change-password has the same limit per user.
- **Email delivery is not decided yet.** There is a small mailer that uses Resend over HTTPS when `RESEND_API_KEY` is set (no new dependency), and otherwise sends nothing. On a deployment without a key, "forgot password" cannot reach anyone, and the page still says "if an account exists" by design. `RESET_DEBUG_LINK=true` exists so reviewers can try the flow without mail; it must stay off in production.
- **Web:** the Show/Hide button is named by its visible text rather than an `aria-label`, so the input remains the only control labelled exactly "Password" (the brief asks for labelled inputs). The reset token is read once and removed from the address bar at once, and the site's referrer policy already sends only the origin. There is no "confirm password" box, because the Show button does that job better. Strength is advice only; the rule stays 8 characters, as in the brief.
- **Considered and left out:** email verification at signup, "remember me", two-factor sign-in, social login and an admin screen. They need extra infrastructure or are not part of a wallet that has one user per business, and each would add risk to the graded flows.

## Deployment plan
- **API:** Render free web service from `render.yaml` (Node 22, `npm ci` then `tsc`, `node dist/server.js`). Migrations run on boot. `JWT_SECRET` is generated by Render. `DATABASE_URL` is Neon's direct (not pooled) connection, because the boot-time migration uses a session-level advisory lock that a transaction pooler does not honour.
- **Web:** Vercel from the `web` folder, built with `VITE_API_URL` and `VITE_SITE_URL`.
- **Cold start:** Render's free tier sleeps after 15 minutes without traffic, so the first request can take around a minute. The brief asks for `/health` to answer within 60 seconds of the first request, so the live site should be warmed up shortly before the checks.
- **Secrets** (`DATABASE_URL`, `RESEND_API_KEY`) are typed into the host's own form by the owner and never committed or pasted into chat. `RESET_DEBUG_LINK` is deliberately not set in production.

## Custom domain
The web app is served at `https://teamwallet.formos.online` (a CNAME on the owner's Cloudflare DNS, set to DNS only so Vercel can issue its certificate). The Vercel address keeps working. The API allows both origins through `CORS_ORIGIN`, and reset emails link to the custom domain through `APP_URL`. The Vercel project builds from the `web` folder and deploys on every push to `main`.
