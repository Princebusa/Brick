# Agent instructions

## Always push changes to the repo

After every meaningful change in this project:

1. Verify first — run the relevant tests and typecheck (e.g. `bun test` and
   `bun run check-types` in `apps/server`, `bun run build` in `apps/client`).
   Never push code that fails verification; fix it or report the blocker.
2. Stage only the files you changed. Never commit secrets: `.env` files,
   keys, or credentials must stay gitignored and out of git history.
3. Commit with a suitable Conventional Commit message describing the change
   (e.g. `fix(server): ...`, `feat(client): ...`, `docs: ...`).
4. Push to GitHub (`origin main`) immediately — do not end a turn with
   uncommitted changes or commits that exist only locally.
5. Confirm with `git status` that the working tree is clean and the branch
   is not ahead of `origin/main`. If the push fails (auth, network,
   conflicts), tell the user exactly what blocked it instead of silently
   leaving changes unpushed.

Group related changes into one commit per logical change where practical,
rather than one commit per file.
