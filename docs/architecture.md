# Architecture notes

Invariants that are not visible from any single file, and the failures each one prevents.
Read this before changing `supabase/migrations/`, `lib/invitations.ts` or `lib/kinship.ts`.

## The one configuration value

`APP_ORIGIN` is the deployment's public origin and the only place it is defined. It flows
through `lib/origin.ts`:

- `lib/auth/settings.ts` validates it for OAuth redirects and derives the cookie `secure` flag,
- `app/sitemap.ts` and `app/robots.ts` build absolute URLs from it,
- `app/connections/page.tsx` builds the invitation links people copy.

It is validated as a bare origin: no path, query, fragment or credentials, https except on
loopback. When it is missing, sitemap and robots **omit** their entries instead of falling back
to `http://localhost:3000`. `NEXT_PUBLIC_APP_URL` is accepted as a deprecated alias only.

`SUPABASE_URL` has one cross-cutting consumer beyond the client: `next.config.ts` derives the
Content-Security-Policy `connect-src` entry from it. That is why both must be present before
`next dev` / `next build`, not only at runtime.

## Relations are stored from the inviter's point of view

`atlas_private.invites.relation` and `connections.relation` always record what the **inviter**
claimed about themselves. `parent` means "I am their parent", never "they are my parent". The
picker copy in `lib/invitations.ts` (`inviterRelationLabels`) is written in exactly that voice.

Consequences:

- The recipient sees the mirrored term. `relationshipOfInviter()` is the only mirror, and
  `viewerRole(relation, fromMe)` is the only place it is applied.
- `atlas_connections_home()` therefore returns the stored value verbatim **plus `from_me`**. It
  used to invert inside a SQL `CASE` expression, duplicating the TypeScript rule; those two
  copies could drift apart with nothing testing the pair. Don't reintroduce SQL inversion.
- `check (inviter_id <> recipient_id)` and `atlas_one_connection_per_pair` mean a pair has at
  most one confirmed relationship, so a later invitation cannot silently rewrite the first one.
  The action maps that clash (`23505`) to "already connected".
- `sibling` and `partner` are symmetric; `grandparent`/`grandchild` are one direct assertion
  between two accounts and must **not** synthesise an intermediate person or a parent-child row.

## Shareable vs address-bound invitations

`shareable` is a column, not an absence. Migration 0001 encoded "address-bound" as
`recipient_email IS NOT NULL`, and `202612240001` reused that for "shareable" by inserting a
null email — which the table's unnamed check `((recipient_email is not null) = (state =
'pending'))` rejected. Every shareable invite failed with SQLSTATE 23514 and the UI showed a
generic error. Two constraints now hold the model together and are covered by tests:

- `invites_email_cleared_when_closed` — `state = 'pending' or recipient_email is null`. The
  address is a privacy artefact: it is cleared the moment a link stops being usable.
- `invites_one_recipient_model` — while pending, `(recipient_email is null) = shareable`. An
  invite is exactly one of the two kinds.

Migrations never rewrite an already-applied file. `202612240001` is historically accurate and
stays byte-identical; `202612240002` corrects it. Follow-ups are split by concern, one behaviour
per file: `202612240002` is the invitation model plus retention, `202612240003` is the definer
functions that answer a privacy promise (`atlas_revoke_connection`, `atlas_export_data`,
`atlas_delete_account`).

## The database is the authorisation boundary

`atlas_private` is deliberately invisible: no `alter schema … grant usage`, no RLS policies, not
exposed to the Data API. Reads and writes go through `security definer` functions in `public`,
granted to `authenticated` only. Three rules follow, and each has broken before:

1. **Nothing may query `atlas_private.*` from the app.** `auth.from('atlas_private.people')`
   always fails. That is why `/api/user/export` and `/api/user/delete` returned HTTP 200 with
   null data and a false success message; they now call `atlas_export_data()` and
   `atlas_delete_account()`.
2. **Every error must be surfaced.** A discarded `{ error }` from a Supabase call is a silent
   data-loss report. `lib/user-data.ts` is written as pure functions over an injected client so
   the failure paths are testable without a browser or a project.
3. **Limits that must hold across instances live in SQL.** The web tier's rate limiter is
   in-process and per instance; `openInviteCap` (25 open invitations per account, SQLSTATE
   `54000`) is the authoritative bound.

`atlas_read_invite` is a volatile write-on-read function on purpose: opening an expired link
marks it expired and clears its address immediately, rather than leaving a usable-looking record
for an inviter who never comes back. Postgres rejects an `UPDATE` inside a `stable` function
with SQLSTATE `0A000`, so the volatility declaration is load-bearing.

In `atlas_revoke_invite`, `GET DIAGNOSTICS` is captured **before** calling the retention purge:
`FOUND` is session-wide and the nested function's own `UPDATE` overwrites it, so `return found`
would report success for a link the caller never owned.

## Server pages that read the environment must not prerender

`app/connections/page.tsx`, `app/account/page.tsx`, `app/invite/[id]/page.tsx` and both
`/api/user/*` routes set `export const dynamic = 'force-dynamic'`.

Without it, a page whose first statement is `if (!settings) redirect('/account')` is evaluated
at build time: with credentials injected only at runtime, Next bakes a permanent 307 into the
prerender manifest and the page is unreachable in production, with no error anywhere. Verify
with `npm run build`: `/connections` must be listed as `ƒ`, and
`.next/prerender-manifest.json` must not contain it.

`proxy.ts` (Next 16's renamed middleware; it always runs on the Node runtime) refreshes and
persists sessions for the three signed-in paths. Pages it covers use `accountAuthClient(…,
'read')`, whose cookie adapter silently drops writes — see `lib/auth/cookies.ts`.

## Kinship derivation

`lib/kinship.ts` labels a person by walking only the prefixes in `expandable` (`parent`,
`child`, `partner`, `parent/parent`, `partner/parent`), not every simple path. That set exists to
bound the search for the Nepali/English starter catalog, and it is why some true relationships
fall back to a translated step list rather than a single term.

The module never infers what the data does not state:

- Gender comes from `kinshipGender`, not from a name.
- Older/younger terms require recorded `birthYear`s on both people; a tie or a gap yields the
  generic term.
- Mother-in-law, wife's sister and similar affinal terms require `married === true` on the
  partnership edge.
- Callers must supply only the people and edges the viewer may see. `deriveKinships` has no
  notion of permission; the client-side tree filter in `lib/atlas.ts` is for browsing the
  fictional preview and is **not** access control.

If a fallback path can't be resolved to recorded edges, the result is `unknown` — a partially
translated chain would read like a derivation the data supports.

## The two interaction layers on the tree canvas

`lib/tree-motion.ts` (what a gesture *does*) and `lib/tree-look.ts` (what the canvas *looks like*
while it does it) are deliberately independent, because they are offered to the visitor as two
separate choices: five scroll models × six treatments. Neither may assume anything about the other.

- **`free` and `paper` are no-ops by construction.** The default pair must render exactly the
  canvas that existed before these modules did: every treatment rule in
  `app/atlas/real-oak.module.css` is qualified by `.viewport[data-look="…"]` except one
  properties-only `transition` on `.node`, which cannot change anything under `paper` because
  `paper` alters neither `opacity` nor `filter`; and `free` keeps the original wheel/drag/arrow
  handling. If a new option needs the default to change, it is the wrong place for it.
- The Living Tree page forces `mode="free" look="paper"` and renders neither picker. That page is a
  privacy demo; an experiment selector on top of someone's real relative would read as a toy.
- Preferences persist in `localStorage` (`atlas-tree-scroll`, `atlas-tree-look`) through
  `useSyncExternalStore`, following the shape of `app/relationship-language.tsx`: module cache,
  change event, try/catch around storage, and a **server snapshot that is the default** so hydration
  never disagrees with the prerendered HTML.

Camera invariants worth knowing before editing `app/atlas/oak-canvas.tsx`:

- `glide()` commits its destination **verbatim** on the last frame rather than the interpolation
  evaluated at `t = 1`. `start + (target - start) * 1` is not `target` in floating point — the
  subtraction rounds first — so "Back to me puts you exactly where you started" was false by a
  few thousandths of a pixel, and by how much depended on which frame a new gesture began in.
- Distance-dependent effects are measured in **screen** pixels (`screenDistance`), not scene units,
  or blur reads as a bug the moment a visitor zooms out to the canopy. They are bucketed
  (`here`/`near`/`far`) instead of interpolated: a dozen cards rewriting an inline `filter` every
  pointermove is waste, and CSS can transition three states for free.
- The wheel listener lives in its own effect keyed on `[commit, stop, mode]`. Merging it into the
  mount effect means choosing a scroll model snaps the camera back to the start of the tree.
- `generations` and `thread` spend the vertical axis on stepping, so they need a touch swipe
  accumulator (`pull`, 56px) — touch devices emit no `wheel` events and the modes would simply be
  dead on a phone.
- Below 700px the panel is a flex column and the pickers are ordered *after* the canvas. Stacked
  above, they push a 63svh canvas below the fold, and the card you start on sits at its centre.

One testing lesson, because it will bite again: `commit()` publishes camera state every frame, so
the `Zoom level` output reaches its final percentage well before a pan finishes. Any assertion that
wants a settled view must wait for two identical consecutive reads (`atRest` in
`tests/atlas.spec.ts`) — otherwise it is capturing a frame from mid-animation and exact comparisons
against it are a race.

## Tests

- `npm test` runs `tests/*.test.mts` by glob, so a new file is picked up without editing the
  script. (It once listed files explicitly, which is how unrun tests are born.)
- `tests/invitations-db.test.mts` applies **all** files in `supabase/migrations/` in name order
  and gives each subtest a fresh database. Sharing one instance is not merely slower to reason
  about: `atlas_one_connection_per_pair` makes unrelated subtests collide.
- `tests/invite-status.test.mts` reads the migrations and asserts that every SQLSTATE an
  invitation function raises is mapped to a status token that has copy on the page it redirects
  to. Adding a `raise exception` without handling it fails the suite.
- Anything that reads the auth cookie lives in `lib/auth/cookies.ts`, which takes an explicit
  adapter, so a test can drive the real `getUser`/`getAuthSettings` code against a fake cookie jar.
  Do not reach for `next/headers` inside `lib/auth/settings.ts`: that made the settings module
  untestable and coupled validation to a request.

## Release-blocking gaps

Tracked in README "Before the beta". Notably: no revoke-connection audit trail, no service-role
removal of the upstream identity, `script-src 'unsafe-inline'`/`'unsafe-eval'` still in the CSP,
`design-previews/` (~11 MB of PNGs) still committed to history, and no LICENSE decision.
