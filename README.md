# VELTRON Website — Version 4

Responsive multi-page static website with Cloudflare Pages Functions, a private message inbox, and an admin-managed Daily News section.

## Repository structure
- `public/` — static website; Cloudflare Pages output directory
- `public/assets/images/veltron-logo-4k.png` — original 4096×4096 transparent VELTRON logo
- `public/contact.html` — visitor contact form (name, email, message)
- `public/news.html` — public Daily News page (published articles only)
- `public/admin/` — private admin dashboard for visitor messages and news publishing
- `functions/` — Cloudflare Pages Functions at repository root
- `migrations/0001_create_comments.sql` — initial D1 schema
- `migrations/0002_contact_email_and_news.sql` — adds visitor email and Daily News table

## Cloudflare Pages build settings
- Framework preset: `None`
- Build command: leave blank
- Build output directory: `public`
- Root directory: leave blank

## D1 setup / upgrade
1. In Cloudflare Dashboard → Workers & Pages → D1, select the existing VELTRON database.
2. If this database is new, first execute `migrations/0001_create_comments.sql`.
3. Execute `migrations/0002_contact_email_and_news.sql` after migration 0001. This adds an email column to existing visitor messages and creates the `news` table. Do not re-run migration 0002 after it has succeeded, because SQLite will report that the email column already exists.
4. Ensure the Pages project has a D1 binding with variable name exactly `DB`, pointing at this database. Save and redeploy.

## Admin protection (required)
Use Cloudflare Zero Trust → Access → Applications to protect the production hostname paths `/admin*` and `/api/admin*`. Allow only the administrator's own account. Configure Pages production variables:
- `CF_ACCESS_TEAM_DOMAIN` — Zero Trust team name (without protocol or `.cloudflareaccess.com`)
- `CF_ACCESS_AUD` — Access application Audience (AUD) tag
- `ADMIN_EMAIL` — administrator email, lowercase
The root `functions/_middleware.js` verifies the Cloudflare Access JWT and checks its issuer, audience, expiry and email. Keep the middleware and Access rules in place. Protect preview hostnames too or disable public preview deployments.

## Contact inbox behavior
Visitors submit their name, email address and message. The information is stored in D1 and is visible only in the protected Admin Inbox. The email address is not exposed in the public API or displayed on the public website. In the Admin Inbox, `Reply by email` opens the administrator's default mail application addressed to the sender. This does not send an email automatically; the administrator reviews and sends the reply manually.

## Daily News behavior
The administrator can create, edit, save as draft, publish, archive, restore or delete articles. Public visitors can see only articles with `published` status. News categories are Project Update, Development, Ecosystem, Security and Service Notice. Publish only accurate, verified project announcements and service information; do not use the news feed for gambling/jackpot promotions, unverified claims or promises about token returns.

## Test after setup
1. Submit a test Contact form with a valid email.
2. Sign in to `/admin/` through Cloudflare Access; confirm the name, email and message appear.
3. Use `Reply by email` to open a draft reply in your email application.
4. In Admin → Daily News, save one test article as a draft, then publish it.
5. Confirm it appears on `/news.html` and the Home page latest-news section.
6. Confirm an unapproved account cannot open `/admin/` or `/api/admin/*`.

## Visual CMS foundation
- The Home page is marked as CMS page `home`; its existing 26 text fields are bound to the existing Home Manager schema.
- The public renderer supports structured Home sections after a published document is saved by the Admin Visual Builder.
- The public CMS API exposes only the published version after migration 0005; before that migration it uses the legacy content reader.
- Coordinate the Public and Admin changes. Apply `migrations/0005_visual_cms_versions.sql` from the Admin repository exactly once before deploying the versioned Admin API.

## Important
- Admin dashboard requires the Admin D1 binding and the three production secrets in the Admin repository.
- The Public Pages project must bind the same D1 database as `DB`.
- Existing comments are preserved by migration 0002; the admin inbox is not an email server and replies are sent manually from the administrator's mail app.
- The website does not publish the token mint address as visible text or embed it in explorer links.
- The Home Visual Builder is the first structured page rollout. Other page renderers and global branding controls are subsequent steps.


## Public member registration and sign-in

The website entry point sends signed-out visitors to `/auth.html`, where they can register or log in. The existing Home page and other site pages remain in place and require a valid member session. After registration, members must sign in separately.

The public account API is implemented in `functions/api/auth/`. It stores full name, username, email, consent version/time, account status, password hash and salt, session-token hashes, and successful login timestamps in the shared D1 database. The Admin Control Center reads only non-secret account metadata and login history.

**Database dependency:** apply `migrations/0006_public_user_accounts.sql` from the Admin Control Center repository exactly once to the same `veltron-db`, after migration 0005 and before deploying this public authentication branch. Keep the `DB` binding pointed at the shared database.

**Cloudflare secret:** set `PUBLIC_AUTH_SECRET` as a Production Secret in the Public Website Pages project. It must be a newly generated random value with at least 32 characters. Add a separate Preview Secret only when preview deployments need live authentication. Never put this secret in source control or reuse the Admin session secret.

Passwords are never stored in plaintext. Each password is processed with PBKDF2-HMAC-SHA-256 using a unique random salt and stored work factor. Authentication uses an HttpOnly, Secure, SameSite cookie with a random token whose hash alone is stored in D1. Sign-in and registration endpoints enforce same-origin requests and rate limits. The existing Cloudflare Access protection for the legacy `/admin` paths is preserved; a public member session cannot access Admin routes.

The first release does not include email verification or password-reset email delivery. Those features require a configured email provider and a separate reviewed release. The Terms of Use and Privacy Policy pages included in this branch are initial drafts and should be reviewed by the site operator before public registration is enabled.
