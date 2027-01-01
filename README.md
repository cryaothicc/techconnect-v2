<div align="center">
  <img src="apps/web/public/logo-blink.gif" width="84" height="84" alt="TechConnect" />
  <h1>TechConnect</h1>
  <p>Peer tutoring platform for SLSU College of Industrial Technology.</p>
</div>

---

### Overview

- **Peer Directory & Booking** — Search verified CIT tutors by subject track, inspect availability (`Asia/Manila`), and book scheduled or instant 1-on-1 sessions.
- **Live Studio Classroom** — Collaborative Excalidraw whiteboard, LiveKit audio/video room, session chat, and shared study assets.
- **Commons & Resource Hub** — Coursework Q&A threads with accepted answers alongside moderated reviewer packs and lab guides.
- **Campus Safety & Verification** — Student ID verification onboarding, user blocks, immutable evidence reporting, and moderation notices.

### Stack

- **Web:** React 19, TanStack Start / Router, Tailwind CSS, Excalidraw, LiveKit
- **API:** Hono, Better Auth, Zod
- **Data & Architecture:** PostgreSQL / Drizzle ORM (`domain`, `application`, `contracts`, `infrastructure`)
- **Tooling:** Bun, Turborepo, Biome, Playwright

### Quick Start

```bash
bun install
cp .env.example .env
bun run db:migrate
bun run db:seed
bun run dev
```

### Scripts

| Command | Description |
| --- | --- |
| `bun run dev` | Start web and API dev servers |
| `bun run build` | Build all workspace apps and packages |
| `bun run typecheck` | Run TypeScript typechecking across workspaces |
| `bun run lint` | Check formatting and lint rules with Biome |
| `bun run check:arch` | Verify clean-architecture dependency rules |
| `bun test` | Run unit and API route tests |
| `bun run test:e2e` | Run Playwright end-to-end tests |
