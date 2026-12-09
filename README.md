# 🌳 Vansh — Family Tree

A family tree web app where **every person node carries their social media profiles**.
Click anyone in the tree to open their profile card — bio, family connections, and one-tap
links to their Facebook, Instagram, X, LinkedIn, YouTube, TikTok or personal website.

**Stack:** React + Vite frontend · Express + Supabase backend · Render hosting

## Architecture

```
┌─────────────────────┐       ┌──────────────────────┐       ┌────────────┐
│  frontend (root)    │  API  │  backend/ (Express)  │  SQL  │  Supabase  │
│  React + Vite       │ ────► │  REST routes + auth- │ ────► │  people +  │
│  port 5173          │ /api  │  less storage layer  │       │  relations │
└─────────────────────┘       └──────────────────────┘       └────────────┘
     demo mode (no VITE_API_URL) stores data in localStorage instead
```

## Features

- 🌿 Generational family tree view with parent/child lines and spouse links
- 👤 Profile card per person: photo, lifespan, bio, gender
- 🔗 **Social profiles on every node** — mini icons right on the tree card, and a full
  profile popup with branded buttons (Facebook, Instagram, X/Twitter, LinkedIn, YouTube,
  TikTok + custom website). Handles like `@username` are auto-completed into full URLs.
- ➕ Add / edit / delete people; assign parents and spouse from the form
- 🔎 Family shortcuts inside the profile (parents, spouse, children, siblings)
- 🔍 Zoom controls for large trees
- ☁️ Three storage modes: **Supabase** (configured backend), **in-memory demo store**
  (backend without credentials), **browser demo mode** (no backend at all)

## Project layout

```
backend/                 # ← all backend code
  src/server.js          # Express app entry
  src/routes/            # /api/people, /api/tree endpoints
  src/storage/           # Supabase store ⇄ in-memory demo store
  schema.sql             # database schema + RLS policies (run in Supabase)
  .env.example           # backend environment template
shared/seed.js           # sample family (used by backend AND frontend demo mode)
src/                     # React frontend
  components/            # TreeView, PersonNode, ProfileModal, PersonFormModal
  lib/api.js             # data layer: API mode or demo mode
  lib/layout.js          # generational tree layout algorithm
  lib/socials.jsx        # platforms, icons, handle → URL normaliser
render.yaml              # Render blueprint (API + static site)
```

## Local development

You need **two terminals**:

```bash
# terminal 1 — backend (port 3001)
cd backend
npm install
npm run dev               # node --watch

# terminal 2 — frontend (port 5173)
npm install
cp .env.example .env      # sets VITE_API_URL=/api (proxied to :3001)
npm run dev
```

Out of the box the backend runs with a built-in **in-memory store** seeded with the
sample family — try the whole flow before touching Supabase.

### Storage modes

| Mode | When | Data lives in |
| --- | --- | --- |
| `memory` | backend running, no Supabase credentials | backend RAM (resets on restart) |
| `supabase` | backend running, `backend/.env` filled in | your Supabase project |
| `local` (demo) | `VITE_API_URL` unset in frontend `.env` | browser localStorage |

## API endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | liveness + active storage mode |
| `GET` | `/api/tree` | full tree: `{ people, relationships }` |
| `POST` | `/api/tree/sample` | load the sample family (only when empty) |
| `GET` | `/api/people` | all people, ordered by name |
| `POST` | `/api/people` | create `{ person, parents[], spouse }` |
| `PUT` | `/api/people/:id` | update person + replace parents/spouse |
| `DELETE` | `/api/people/:id` | delete person (relationships cascade) |

## Connecting Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New query**, paste [`backend/schema.sql`](backend/schema.sql), run it.
3. Copy credentials from **Project Settings → API** into `backend/.env`
   (see [`backend/.env.example`](backend/.env.example)):

   ```bash
   cd backend && cp .env.example .env
   # fill in SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
   ```

4. Restart the backend — `/api/health` now reports `"storage":"supabase"` and the
   frontend banner confirms it.

> **Note on security:** `schema.sql` enables permissive RLS policies for the `anon` role
> as a fallback. The backend normally uses the **service-role key** (server-side only, never
> shipped to the browser). If you expose Supabase directly or share the anon key, tighten
> the policies or add Supabase Auth first.

## Deploying to Render

1. Push this repo to GitHub.
2. In Render: **New → Blueprint**, select the repo — [`render.yaml`](render.yaml)
   defines both services:
   - **vansh-api** — Node web service (`cd backend && npm start`), health check
     `/api/health`. Set `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` in its
     Environment tab.
   - **vansh-family-tree** — static site (`npm run build` → `dist`). Set
     `VITE_API_URL` to the API's public URL (e.g. `https://vansh-api.onrender.com`)
     and redeploy (env vars are baked in at build time).
3. Without Supabase credentials the API still runs — in memory mode — so you can verify
   the whole chain end to end before wiring the database.
