# Poker study

A study tool for no-limit hold'em: browse solved spots, drill them, review hand histories. Public repository. `README.md` has the detail; this file is what to know before changing or running anything.

## Layout

- `engine/`: the only code that talks to a solver. GTOpen is a separate, unmodified checkout, passed as `--gtopen ../GTOpen`.
- `build_ranges.py`, `build_library.py`, `lookup.py`, `benchmark.py`: build, read and check the solved library.
- `library/`: inputs (spots, flops, preflop games). `library/solved/` and `library/preflop/` are generated and not committed, so a fresh clone has neither.
- `trainer/server.py`: local server, Python standard library only. It serves `web/dist` and the API on port 8765.
- `web/`: the app (React, TypeScript, Vite, Tailwind), laid out as `shell` > `features/<name>` > `components` > `lib`.
- `infra/` and `aws/`: optional AWS hosting (Terraform, Lambda) and solver machines.

## Commands

```bash
cd web && pnpm install
pnpm test && pnpm typecheck && pnpm lint && pnpm build   # in web/
python3 tests/test_hands.py                              # from the root; no packages needed
python3 trainer/server.py                                # after pnpm build; http://localhost:8765
```

On Windows `python3` may be the Microsoft Store stub; use `uv run --no-project python` or `python` instead.

## Conventions

- Follow `docs/design.md` for any change to a screen. `web/src/design.test.ts` checks part of it; run the `design-reviewer` agent for the rest before committing.
- Do not script, scrape or bulk-copy another solver product. Comparison figures are typed in by hand.
- Never commit `aws/local.env` or anything in `hands/imported/` (real hand histories). `hands/samples/` is made up.

## Hazards

Run nothing in `aws/` unless asked. Every script there uses the account named by `AWS_PROFILE` in `aws/local.env`.

- `aws/deploy_site.sh` publishes the live site. It runs `terraform apply -auto-approve`, then syncs `library/solved` (and `library/preflop` if present) with `--delete`, so hosted files missing locally are deleted. Never run it with a partial or missing library.
- `aws/launch_solver.sh` starts a paid EC2 spot machine. `MAX_MINUTES` (default 180) is the only spending limit. Do not run it from Git Bash, which rewrites its `/aws/...` parameter names; use macOS, Linux or WSL.
- `aws/invite.sh` emails real people, and `--remove` deletes their account.
- `build_ranges.py` overwrites `library/spots.json`.
