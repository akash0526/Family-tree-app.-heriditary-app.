# Family Atlas web preview

The Atlas at `/` is a single exploratory canvas for the fictional Hart, Wren, and Reed families. Each person is drawn once, keyed by their person ID. Follow parent–child and spouse links in either direction. Click a person on the canvas or in **Follow this branch** to bring that person into focus without switching trees. View the full graph with **See whole tree**, or reset with **Back to me**. Drag, scroll, pinch, or focus the tree and use the arrow and +/− keys to move and zoom. Camera movement respects the reduced-motion setting. **More → Find a connection** returns a shortest path; select a result to locate that person on the same map.

Use **Relationship language** to switch between English and Nepali (नेपाली). The choice is saved in the current browser and changes relationship labels, not the rest of the interface. In the fictional tree every label is measured from the anchor person and the panel says so — **Relationship to Mira Wren** — including when another person is selected. Try Julian Wren (**Father / बुबा**), Arjun Hart (**Maternal uncle / मामा**), and Sam Reed (**Wife’s sister / श्रीमतीकी दिदी वा बहिनी**). Age-specific labels require recorded birth order; a path outside the starter catalog is shown as translated steps. Connections and invite forms use the same language preference for their existing relationship types.

The **Living Tree** experiment at `/living-tree` uses original illustrated scenery and the same sample graph. Select a person or zoom out to explore. The invitation spot opens a practice flow for parents, children, grandparents, or grandchildren. For a distant invitation, the person in between is optional; claiming the invite does not confirm missing links. Practice invites are in memory only, never sent, and separate from the live Supabase invitation flow at `/connections`. The scene shows the small sample graph, not a production-scale renderer.

The canvas uses [Solitary Quercus robur](https://commons.wikimedia.org/wiki/File:Solitary_Quercus_robur.jpg) by Krzysztof Golik. The resized, color-adjusted WebP and its display crop are provided under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). See [Licence and third-party assets](#licence-and-third-party-assets).

The separate `/builder` preview lets you start a tree and add parents, children, or partners. Parent–child relationships can be unspecified, biological, adoptive, or step. Changes are in memory and lost on refresh. Builder trees don't appear in the Atlas yet.

Use fictional family data in the demo and builder. Google and Facebook sign-in can be enabled at `/account`. Real account holders can invite and confirm private one-to-one relationships at `/connections` once the database migrations are applied. Those connections don’t appear in the demo Atlas or builder. Sign-in does not import contacts or publish a social profile.

`docs/architecture.md` records the invariants behind the invitation data model, where
`APP_ORIGIN` is allowed to come from, and which functions are the authorisation boundary. Read it
before touching `supabase/migrations/`, `lib/invitations.ts` or `lib/kinship.ts`.

## Run locally

Use Node.js 22.14 or newer (the test suite uses Node's TypeScript stripping).

```sh
npm ci
cp .env.example .env.local   # optional: only needed for sign-in and invitations
npm run dev -- --hostname localhost
```

Open <http://localhost:3000>. Without credentials the app still runs: the sample trees, the
builder and `/living-tree` work, and `/account` explains that sign-in is not configured.

## Verify

```sh
npm run verify                 # lint, typecheck, unit + database tests, production build
npm test                       # the same tests on their own
npx playwright install chromium
npm run test:e2e               # browser tests, OAuth specs skipped (no credentials)
npm run test:e2e:auth          # browser tests with a synthetic provider endpoint
```

The browser tests start a separate local server on port 3100 and cover desktop and
mobile-emulated viewports. If Microsoft Edge is installed, you can set `PLAYWRIGHT_CHANNEL=msedge`
instead of downloading Chromium.

`.github/workflows/ci.yml` runs `npm run verify` plus the browser suite in **both** modes on every
push and pull request. Keep it that way: the OAuth-dependent specs skip themselves without
`ATLAS_TEST_AUTH=1`, and a text assertion that had never been executed sat in
`tests/invitations.spec.ts` until the December 2026 review.

Two checks are worth knowing how to read:

- After `npm run build`, `/connections`, `/account` and `/invite/[id]` must be listed as `ƒ`
  (dynamic). A `○` there means a redirect was frozen into the build and the page is unreachable
  when secrets are injected at runtime.
- `npm test` applies every file in `supabase/migrations/` in name order. A migration that fails,
  or a function whose error codes the web tier does not map, fails the suite.

## Enable social sign-in

1. Create or choose a Supabase project. Copy `.env.example` to `.env.local` and set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (not a secret/service-role key), and `APP_ORIGIN`. Use the exact origin people will visit, such as `http://localhost:3000` in development or `https://atlas.example.com` in production. `APP_ORIGIN` also decides the URLs in `/sitemap.xml` and `/robots.txt`, so set it even if you skip OAuth.
2. Under **Authentication → URL Configuration** in Supabase, set your Site URL and add the exact callback URL to Redirect URLs: for example, `http://localhost:3000/auth/callback`. Use HTTPS and exact callback URLs for production.
3. Configure [Google](https://supabase.com/docs/guides/auth/social-login/auth-google) and/or [Facebook](https://supabase.com/docs/guides/auth/social-login/auth-facebook) in Supabase. Register the **Supabase** callback shown in each provider’s settings (usually `https://<project-ref>.supabase.co/auth/v1/callback`) in Google Cloud or Meta, and keep the provider client secrets in the Supabase dashboard. Complete the provider’s public-app requirements before onboarding real users.
4. Set `AUTH_PROVIDERS=google,facebook` (or just the one you configured), restart the app, and open `/account`. Verify sign-in, cancellation and sign-out with a test account on your exact deployment origin.

`SUPABASE_URL` is read when the Content-Security-Policy is generated, which happens at
`next dev` / `next build` — not per request. A browser pointed at a project the build did not see
will block every auth and data request with a console error and no server-side failure. Set all
three values before building, and publish `SUPPORT_EMAIL` too: the privacy page shows that address
or states that none has been published, and never invents one.

The browser suite defaults to no credentials. To exercise provider redirects and PKCE cookies without reaching a real provider, run `npm run test:e2e:auth`. These tests use a synthetic provider endpoint and do not replace a live OAuth smoke test.

## Enable private invitations

1. Set up social sign-in above and keep verified email enabled. Apply the migrations in a **test** Supabase project first, using your usual migration workflow or the SQL editor. Apply **all five** in name order on a fresh project:

   ```
   supabase/migrations/202612220001_relationship_invites.sql
   supabase/migrations/202612220002_grandfamily_invites.sql
   supabase/migrations/202612240001_shareable_invites.sql
   supabase/migrations/202612240002_shareable_invites_and_retention.sql
   supabase/migrations/202612240003_connection_removal_and_account_data.sql
   ```

   If you already applied some of them, run only the ones you are missing — in order. Never edit an
   applied file: `202612240002` exists precisely to correct `202612240001` in place, because that
   migration left a table check that made every shareable invitation fail on insert. Do not add
   `atlas_private` to the Data API’s exposed schemas. No service-role key is needed in the app.
2. Optionally schedule retention, so invitation records for accounts that go quiet still get
   deleted. The web tier also sweeps on every invitation write, so this is a backstop rather than
   the only path:

   ```sql
   select cron.schedule('atlas-invite-retention', '17 3 * * *', $$select public.atlas_retention_sweep()$$);
   ```

   Grant `execute` on `public.atlas_retention_sweep()` to whichever role runs the job.
3. Sign in in one browser and choose **Invite a relative or view your connections**. Either kind of
   link works: **Create shareable link** opens to the first verified account that confirms through
   it, and **Create private link** for a specific email address can only be opened by that address.
   Copy the link — Atlas does not send an email or message for you. Choose **Grandparent** or
   **Grandchild** to try a distant invitation: it records one connection between the two verified
   accounts, not a placeholder person or new parent–child relationships.
4. Open the link in a separate browser. Verify that a third account cannot read or accept an
   address-bound link, that a second account cannot reuse a shareable link, then use the intended
   account to confirm. Check that each account sees the correct relationship under **Confirmed
   connections**, that reusing a link doesn’t add duplicates, that **Remove** deletes a confirmed
   connection for both people, and that revoking an unconfirmed invitation disables its link.
5. From `/account`, confirm **Download my data** returns your rows (not an empty document) and that
   **Delete my Atlas data** reports what it removed. Machine clients can call
   `GET /api/user/export?download=1` and `DELETE /api/user/delete` with a session cookie; both fail
   loudly rather than returning a misleading 200.

`npm test` runs the migrations in a local PostgreSQL engine with simulated Supabase roles.
Invitation links are single-use, expire after 7 days, and must be shared privately. Cleared
invitation records are deleted 7 days after expiry, and each account can hold at most 25 open
invitations. The app supports one confirmed relationship per pair of accounts in this version.

## Before the beta

Build the authenticated graph over confirmed connections and plan how to handle person nodes that are not account holders yet. Opt into social profile visibility and cross-tree discovery separately. Resolve paths on the server from only the people and relationships a viewer is allowed to see. Test authorization in the deployed project with separate accounts.

Remaining gaps:

- Removing the upstream sign-in identity on erasure. The app holds no service-role key by design, so `atlas_delete_account()` removes every Atlas row it can and the identity itself is handled by a person. Decide between a privileged worker and a documented support process.
- A restore procedure that cannot reintroduce deleted data, plus an audit trail for removed connections.
- Tighten the Content-Security-Policy: `script-src` still carries `'unsafe-inline'` and `'unsafe-eval'`. That needs per-request nonces and a production smoke test, since only the browser suite exercises the header.
- Pick a licence for the code (see below) and decide whether `design-previews/` belongs in Git history.
- Rate limiting is per process. Add a shared store if the web tier scales out; the 25-open-invitation cap in `atlas_private` already holds regardless.
- ESLint 9.39.x prints a deprecation warning on `npm ci` and is no longer supported, but 10 cannot be adopted yet: `eslint-plugin-import`, `eslint-plugin-jsx-a11y` and `eslint-plugin-react`, all pulled in by `eslint-config-next`, cap their peer range at 9 and npm has to override them. Revisit when `eslint-config-next` supports 10.

## Licence and third-party assets

- `public/real-oak.webp` is derived from [Solitary Quercus robur](https://commons.wikimedia.org/wiki/File:Solitary_Quercus_robur.jpg) by Krzysztof Golik, used under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Keep the attribution visible in the Atlas footer and restate it wherever the image is redistributed.
- The illustrated scenery in `lib/living-art.ts` and `/living-tree` is original to this project.
- **The source code has no licence file.** Until one is chosen, it is all-rights-reserved by default; `private: true` in `package.json` stops an accidental publish but is not a licence. `NOTICE` records the third-party obligations that already apply (the CC BY-SA photograph and its derivative). Choosing and adding a `LICENSE` is a decision for the project owner, and must happen before sharing this repository outside the team.
- `design-previews/` holds about 11 MB of concept PNGs — most of the repository’s packfile for roughly 2,700 lines of code. They stay tracked for now because removing them from `HEAD` would not shrink existing clones; moving them out (Git LFS plus `git filter-repo`, or a release asset) is a deliberate history-rewriting task, not a cleanup commit.
