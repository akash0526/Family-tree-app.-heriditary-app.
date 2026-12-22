# Family Atlas web preview

The Atlas at `/` is a single exploratory canvas for the fictional Hart, Wren, and Reed families. Each person is drawn once, keyed by their person ID. Follow parent–child and spouse links in either direction. Click a person on the canvas or in **Follow this branch** to bring that person into focus without switching trees. View the full graph with **See whole tree**, or reset with **Back to me**. Drag, scroll, pinch, or focus the tree and use the arrow and +/− keys to move and zoom. Camera movement respects the reduced-motion setting. **More → Find a connection** returns a shortest path; select a result to locate that person on the same map.

Use **Relationship language** to switch between English and Nepali (नेपाली). The choice is saved in the current browser and changes relationship labels, not the rest of the interface. In the fictional tree, labels are relative to Mira even when another person is selected. Try Julian Wren (**Father / बुबा**), Arjun Hart (**Maternal uncle / मामा**), and Sam Reed (**Wife’s sister / श्रीमतीकी दिदी वा बहिनी**). Age-specific labels require recorded birth order; a path outside the starter catalog is shown as translated steps. Connections and invite forms use the same language preference for their existing relationship types.

The **Living Tree** experiment at `/living-tree` uses original illustrated scenery and the same sample graph. Select a person or zoom out to explore. The invitation spot opens a practice flow for parents, children, grandparents, or grandchildren. For a distant invitation, the person in between is optional; claiming the invite does not confirm missing links. Practice invites are in memory only, never sent, and separate from the live Supabase invitation flow at `/connections`. The scene shows the small sample graph, not a production-scale renderer.

The canvas uses [Solitary Quercus robur](https://commons.wikimedia.org/wiki/File:Solitary_Quercus_robur.jpg) by Krzysztof Golik. The resized, color-adjusted WebP and its display crop are provided under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

The separate `/builder` preview lets you start a tree and add parents, children, or partners. Parent–child relationships can be unspecified, biological, adoptive, or step. Changes are in memory and lost on refresh. Builder trees don't appear in the Atlas yet.

Use fictional family data in the demo and builder. Google and Facebook sign-in can be enabled at `/account`. Real account holders can invite and confirm private one-to-one relationships at `/connections` once the database migration is applied. Those connections don’t appear in the demo Atlas or builder. Sign-in does not import contacts or publish a social profile.

## Run locally

Use Node.js 22.14 or newer.

```sh
npm ci
npm run dev -- --hostname localhost
```

Open <http://localhost:3000>.

## Verify

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The browser tests start a separate local server on port 3100 and cover desktop and mobile-emulated viewports. If Microsoft Edge is installed, you can set `PLAYWRIGHT_CHANNEL=msedge` instead of downloading Chromium.

## Enable social sign-in

1. Create or choose a Supabase project. Copy `.env.example` to `.env.local` and set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (not a secret/service-role key), and `APP_ORIGIN`. Use the exact origin people will visit, such as `http://localhost:3000` in development or `https://atlas.example.com` in production.
2. Under **Authentication → URL Configuration** in Supabase, set your Site URL and add the exact callback URL to Redirect URLs: for example, `http://localhost:3000/auth/callback`. Use HTTPS and exact callback URLs for production.
3. Configure [Google](https://supabase.com/docs/guides/auth/social-login/auth-google) and/or [Facebook](https://supabase.com/docs/guides/auth/social-login/auth-facebook) in Supabase. Register the **Supabase** callback shown in each provider’s settings (usually `https://<project-ref>.supabase.co/auth/v1/callback`) in Google Cloud or Meta, and keep the provider client secrets in the Supabase dashboard. Complete the provider’s public-app requirements before onboarding real users.
4. Set `AUTH_PROVIDERS=google,facebook` (or just the one you configured), restart the app, and open `/account`. Verify sign-in, cancellation and sign-out with a test account on your exact deployment origin.

The browser suite defaults to no credentials. To exercise provider redirects and PKCE cookies without reaching a real provider, set `ATLAS_TEST_AUTH=1` before running `npm run test:e2e`. These tests use a synthetic provider endpoint and do not replace a live OAuth smoke test.

## Enable private invitations

1. Set up social sign-in above and keep verified email enabled. Apply the migrations in a **test** Supabase project first, using your usual migration workflow or the SQL editor. For a fresh project, apply `supabase/migrations/202612220001_relationship_invites.sql` and then `supabase/migrations/202612220002_grandfamily_invites.sql`. If the first migration has already been applied, apply only the second before deploying this update. Do not add `atlas_private` to the Data API’s exposed schemas. No service-role key is needed in the app.
2. Sign in in one browser and choose **Invite a relative or view your connections**. Enter the second test account’s sign-in email and how they’re related to the first account. Create and copy a link. Atlas does not send an email or message for you. Choose **Grandparent** or **Grandchild** to try a distant invitation. It records one connection between the two verified accounts, not a placeholder person or new parent–child relationships.
3. Open the link in a separate browser. Verify that a different account cannot read or accept it, then use the intended account to confirm. Check that each account sees the correct relationship under **Confirmed connections** and that reusing the link doesn’t add duplicates. Verify that revoking an unconfirmed invitation disables its link.

`npm test` runs the migration in a local PostgreSQL engine with simulated Supabase roles. The browser suite tests the private entry points and the return from a mocked OAuth cancellation, not live Supabase OAuth. Invitation links are single-use, expire after seven days, and must be shared privately. The app supports one confirmed relationship per pair of accounts in this version.

## Before the beta

Build the authenticated graph over confirmed connections and plan how to handle person nodes that are not account holders yet. Opt into social profile visibility and cross-tree discovery separately. Resolve paths on the server from only the people and relationships a viewer is allowed to see. Before accepting real family records at scale, add controls for removing confirmed connections, export and deletion, a retention job for expired invitation emails, and backup restore. Test authorization in the deployed project with separate accounts.
