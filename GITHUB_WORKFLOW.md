# CineScope — GitHub & Codex Development Workflow

This guide outlines a clean workflow for importing `CineScope_Codex_Handoff.zip` into a GitHub repository and collaborating with OpenAI Codex or human contributors.

## 1. Connecting an Existing GitHub Repository

1. Clone the existing CineScope repository, then extract the project files into that checkout.
2. Inspect the branch, remotes, history, and working tree before staging anything. Keep existing commits and uncommitted work; do not run `git init` in an existing checkout or force-push.
3. Verify no secrets are present and confirm `.gitignore` excludes `.env`, `node_modules/`, `dist/`, `.cinescope-auth.json`, and `.cinescope-data.json`:
   ```bash
   git status
   ```
4. Stage and commit only after reviewing the changes. Push to the existing remote only after verifying the target branch and remote state.
5. Use Bun, which is pinned by `bun.lock`:
   ```bash
   bun install --frozen-lockfile
   bun run lint
   bun run build
   ```

## 2. Branching Strategy

- `main`: Always deployable; passes `bun run lint`, unit tests, and `bun run build`.
- Feature branches: `feat/<short-scope>` (e.g., `feat/postgres-auth-store`, `feat/batch-tmdb-enrichment`).
- Bugfix branches: `fix/<short-scope>` (e.g., `fix/mobile-seat-zoom`).
- Chore/doc branches: `chore/<short-scope>`.

## 3. Recommended Pull Request Checklist

Before merging any PR (human or Codex-generated):

- [ ] `bun run lint` passes with zero TypeScript errors.
- [ ] All unit tests pass:
  ```bash
  find src -name '*.test.ts' -print0 | xargs -0 bun x tsx --test --test-reporter=dot
  ```
- [ ] `bun run build` compiles cleanly with zero errors.
- [ ] UI changes verified on both desktop (`1440×900`) and mobile (`390×844`) viewports with zero console errors or horizontal overflow.
- [ ] No fabricated movie/showtime data introduced; strict District + TMDB integrity preserved.
- [ ] No secrets or `.env` files committed.

## 4. Working Effectively with Codex

When opening a task in Codex:
- Point Codex to [`CODEX_HANDOFF.md`](./CODEX_HANDOFF.md) and [`ARCHITECTURE.md`](./ARCHITECTURE.md) for context.
- Keep pure logic in `src/engine/` or `src/domain/` with companion `*.test.ts` unit tests so Codex can verify changes rapidly without fragile browser setup.
- Update [`CHANGELOG.md`](./CHANGELOG.md) on user-facing releases.
