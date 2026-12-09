# 🌳 Vansh — Family Tree

A family tree web app where **every person node carries their social media profiles**.
Click anyone in the tree to open their profile card — bio, family connections, and one-tap
links to their Facebook, Instagram, X, LinkedIn, YouTube, TikTok or personal website.

Built with **React + Vite**, backed by **Supabase**, deployable to **Render**.

## Features

- 🌿 Generational family tree view with parent/child lines and spouse links
- 👤 Profile card per person: photo, lifespan, bio, gender
- 🔗 **Social profiles on every node** — mini icons right on the tree card, and a full
  profile popup with branded buttons (Facebook, Instagram, X/Twitter, LinkedIn, YouTube,
  TikTok + custom website). Handles like `@username` are auto-completed into full URLs.
- ➕ Add / edit / delete people; assign parents and spouse from the form
- 🔎 Family shortcuts inside the profile (parents, spouse, children, siblings) — click to
  jump between profiles
- 🔍 Zoom controls for large trees
- ☁️ **Supabase mode** when credentials are configured, **Demo mode** (browser storage +
  sample family) otherwise

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
```

Out of the box the app runs in **Demo mode** with a sample family saved in your browser.
Use *Load sample family* / *Add person* to explore.

## Connecting Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New query**, paste the contents of [`supabase/schema.sql`](supabase/schema.sql), and run it.
3. Copy your credentials from **Project Settings → API** into a `.env` file:

   ```bash
   cp .env.example .env
   # then fill in:
   # VITE_SUPABASE_URL=https://<your-ref>.supabase.co
   # VITE_SUPABASE_ANON_KEY=<your-anon-key>
   ```

4. Restart the dev server — the banner switches to “Connected to Supabase”.

> **Note on security:** the schema enables permissive RLS policies for the `anon` role so
> the app works without login. Anyone with your anon key can read/write this data — that's
> acceptable for a personal family tree, but add Supabase Auth and tighten the policies
> before sharing the project publicly.

## Deploying to Render

1. Push this repo to GitHub.
2. In Render: **New → Blueprint**, select the repo — [`render.yaml`](render.yaml) defines
   the static site (`npm run build` → `dist`).
3. Add the two env vars (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) in the service's
   **Environment** tab and redeploy (env vars are baked in at build time).

## Data model

| Table           | Purpose                                                                 |
| --------------- | ----------------------------------------------------------------------- |
| `people`        | One row per person: name, dates, bio, photo, social link fields         |
| `relationships` | `parent` (person_a = parent, person_b = child) or `spouse` (the couple) |

## Project structure

```
src/
  App.jsx                  # shell: toolbar, banners, modal state, zoom
  components/
    TreeView.jsx           # zoomable canvas with SVG edges + nodes
    PersonNode.jsx         # tree card with quick social icons
    ProfileModal.jsx       # ★ profile popup with social buttons
    PersonFormModal.jsx    # add/edit person + family connections
  lib/
    api.js                 # Supabase ⇄ localStorage data layer
    supabaseClient.js      # client + cloud/demo mode switch
    layout.js              # generational tree layout algorithm
    socials.jsx            # platforms, icons, handle → URL normaliser
  data/seed.js             # sample family
supabase/schema.sql        # database schema + RLS policies
render.yaml                # Render deployment blueprint
```
