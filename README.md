# Poker solver

A free, open-source study tool for no-limit hold'em: browse solved spots on a 13 by 13 range
grid, drill them in a trainer that grades each answer against the solver, and review your own
hand histories. It runs on your own computer, and can be hosted for a few friends behind an
invite-only sign-in.

Solving is done by [GTOpen](https://github.com/MatthewPDingle/GTOpen), an open-source solver
kept as a separate, unmodified checkout. This repository holds what is built on top of it: the
scripts that build a library of solved spots, a small Python server, and the web app.

It is a personal project, shared as it is. It is not affiliated with any poker site or
commercial solver.

## Quick start

You need Python 3.11 or later, Node 22 with pnpm, and a GTOpen checkout built next to this
folder (its README says how).

```bash
python3 build_ranges.py --gtopen ../GTOpen     # preflop ranges for each spot (about a minute each)
python3 build_library.py --gtopen ../GTOpen    # solve the flops (hours on a laptop; see "Solving on AWS")
cd web && pnpm install && pnpm build && cd ..
python3 trainer/server.py                      # then open http://localhost:8765
```

The solved library is not in the repository (it is about 120 MB); you build your own.

## Trainer

A local web page that drills you on the solved library.

```bash
python3 trainer/server.py        # then open http://127.0.0.1:8765
```

- **Drill:** a random solved flop, a hand from the acting player's range, and the action so
  far. Pick an action (or press its number) and it is graded against the solver: how often
  the solver takes it with that hand, and how much EV it gives up against the best option.
  The acting player's whole range is shown as a 13x13 grid afterwards.
- **Weak spots first:** spots where you lose the most EV per hand come up more often.
- **Progress:** results by spot and your recent mistakes. Progress is kept in the browser
  (local storage), so it is per person and per device.
- It picks up newly solved flops on reload, so it can be used while the library is building.
- `--host 0.0.0.0` lets other devices on your network open it.

## Web app

`web/` is the app: React, TypeScript, Vite, Tailwind and TanStack Router/Query, laid out as
`shell` > `features/<name>` > `components` > `lib`.

- **Study**: pick a spot and flop, follow actions, choose a stored turn or river card, and
  read the 13x13 grid by strategy, EV or equity. The position is in the URL, so it can be shared.
- **Preflop**: every preflop decision of each game on the same grid (open, call, 3-bet,
  4-bet), and a drill on them. `build_ranges.py` writes these to `library/preflop/`;
  `--charts-only` rebuilds them without touching the spots file.
- **Trainer**: drills by street, weighted to your weak spots, with a link into Study.
- **My hands**: GGPoker import and review on every street.
- **Progress**: results by spot and recent mistakes, kept in the browser.

```bash
cd web && pnpm install && pnpm build        # builds web/dist
python3 trainer/server.py                   # serves it with the API on http://localhost:8765
pnpm dev                                    # or: live-reload on :5173, proxying /api to :8765
pnpm test && pnpm typecheck && pnpm lint
```

It works on a phone and can be added to the home screen. Run this way there is no sign-in:
it is for your own computer and network. The first page built (`trainer/index.html`) is still
at `/classic`.

### Study and Trainer extras

- **By hand type** (Study): the range at a decision split into top pair, sets, draws and so on,
  with how each is played. Tap a type to show only those hands in the grid. The rules are in
  `web/src/lib/handtype.ts`; pairs are named by what the hole cards add.
- **By card** (Study): where a line reaches the next street, a table of how the first decision
  changes with each stored card.
- **Bring back hands I got wrong** (Trainer): a mistake returns after 4 hands; each good answer
  triples the wait and after three in a row it is dropped.
- **Progress** breaks results down by street, situation and hand type, and names the places
  losing the most.
- **Compare**: type in another solver's whole-range percentages for a decision (by hand; do not
  script another product) and see the gap. All bet sizes are added together, because two solvers
  rarely share sizes. Readings stay in the browser.
- **Offline**: the built app keeps itself and every solution you have opened (`web/public/sw.js`).

### Design

Every screen follows one set of rules, in [docs/design.md](docs/design.md): colours, sizes
and type come only from `web/src/styles/tokens.css`, shared components live in
`web/src/components/ui`, and charts are drawn only in `web/src/components/charts`.
`pnpm test` checks the rules a machine can check (`web/src/design.test.ts`). For the rest,
run the design reviewer before committing a change to a screen
(`.claude/agents/design-reviewer.md`).

### Hosting

To share it with friends, `infra/main.tf` hosts Study and Trainer on AWS behind an invite-only
sign-in: a private S3 bucket and CloudFront for the app, Cognito for accounts, and a small
Lambda behind API Gateway that reads the solved library from a second private bucket. Nobody
can sign themselves up. At this size it costs well under a dollar a month.

Copy `aws/local.env.example` to `aws/local.env` and set the AWS profile, the address
(`DOMAIN`) and its Route 53 zone (`ZONE`). Then:

```
aws/deploy_site.sh                     # build, create or update the hosting, publish app + library/solved
aws/invite.sh friend@example.com       # emails a temporary password
aws/invite.sh --resend friend@example.com
aws/invite.sh --remove friend@example.com
```

`aws/signin_test.sh` runs the app on http://localhost:5174 against the hosted sign-in and data
API, to try them before (or without) the public site.

## Your own hands

The **My hands** tab imports GGPoker hand histories (the text files from PokerCraft).

- Hands that reach a flop heads-up in a spot the library covers are matched to it by
  position, preflop line and effective stack.
- Each such flop is added to `library/queue.txt`; `build_library.py` solves queued flops
  before anything else, so keep it running. Those flops then also appear in Drill.
- Your flop decisions are graded like drill answers, with a table of the spots where you
  lose the most. It also flags hands the solver would not have at that flop at all.
- Real bet sizes are mapped to the nearest size in the solved tree, after scaling for pot
  size, so reviews of unusual sizes are approximate.
- Uploaded files are kept in `hands/imported/`, which is not committed.
- The parser was written to the GGPoker format and tested only on the made-up hands in
  `hands/samples/`. Run `python3 tests/test_hands.py` to check it.

## Pre-solved spot library

Solving a flop takes minutes on a laptop, so common spots are solved ahead of time and
studied as instant lookups.

- `library/preflop_games.json`: the preflop games (stacks, blinds, antes, payouts) and the
  lines to the flop that become spots.
- `build_ranges.py`: solves those games in GTOpen's Preflop Lab, exports both players' ranges
  for each line and writes `library/spots.json`, choosing the richest bet menu whose tree
  fits the memory budget.
- `library/flops.txt`: the flops to solve for each spot, most valuable first.
- `build_library.py`: drives a local GTOpen server over its HTTP API and writes one file per
  spot and flop to `library/solved/` (not committed; rebuild it with the script).
- `lookup.py`: reads the library.

```bash
python3 build_ranges.py --gtopen ../GTOpen --port 3757    # about 2 minutes; rewrites spots.json
python3 build_library.py --gtopen ../GTOpen --port 3747   # hours; resumable, skips finished spots
python3 lookup.py                                         # what is solved
python3 lookup.py mtt25_ft6_srp_btn_vs_bb AcKdJh QhTh     # one hand's strategy
```

If you change ranges or menus for a spot, delete its folder in `library/solved/` so it is
solved again.

The builders use ports 3747 and 3757 so they do not disturb a GTOpen page you have open on
the default port 3737.

## Turn and river

Each solved flop file also holds later streets, because the solver solves the whole hand:

- **Four random runouts per flop** (`--runouts`): a turn card and a river card, each on one
  line chosen in proportion to how often it happens. These feed turn and river drills; use
  the Streets menu in the trainer to pick a street.
- **Your own hands' runouts**, on every line, so an imported hand is reviewed on the flop,
  turn and river. The queue holds the full board (`spot AcKdJh2s7c`).

This is a sample, not full coverage: a turn or river you pick yourself is only there if it
came from one of your hands. Files written before this (format 1) are re-solved.

## Solver engine and benchmark

Nothing outside `engine/` talks to a solver directly.

- `engine/base.py`: the interface an engine must offer and the data shapes it returns.
- `engine/gtopen.py`: GTOpen behind that interface. GTOpen is an unmodified checkout pinned
  at a commit; we never edit it, and upgrade only when the benchmark says it is safe.
- To try another engine, add `engine/<name>.py`, register it in `engine/__init__.py`, and
  benchmark it.

`benchmark.py` runs a fixed set of spots (`benchmark/spots.json`) and makes three checks:

1. **Known answers.** A river spot whose equilibrium can be worked out by hand (nuts-or-air
   betting pot into a bluff-catcher: bluff half the time, call half the time).
2. **Reference.** Frequencies read by hand off another solver, in `benchmark/reference.json`:

   ```json
   {"cash100_3bp_sb_vs_btn_9c7c2d": {"source": "another solver, read by hand, 2026-12-23",
     "decisions": {"root": {"Check": 0.55, "Bet 6.93 (33%)": 0.30, "Bet 15.75 (75%)": 0.15}}}}
   ```

   Action names must match ours; expect real differences where their bet menu is richer.
3. **Baseline.** The last accepted run (`benchmark/baseline.json`), so an engine upgrade or
   change that alters strategies or speed is caught.

```bash
python3 benchmark.py --gtopen ../GTOpen --port 3767                  # run and compare
python3 benchmark.py --gtopen ../GTOpen --port 3767 --save-baseline  # accept this run
```

## Solving on AWS

Optional: rent a machine to solve the library faster than a laptop can.

```bash
aws/launch_solver.sh                          # 8-vCPU CPU machine
TYPE=g6.xlarge GPU=1 aws/launch_solver.sh    # GPU, if AWS grants the quota
aws/fetch_solved.sh                           # copy results into library/solved
```

- Runs in the account in `aws/local.env`, in `SOLVER_REGION` (default `eu-north-1`). A new
  account's spot limit may be 5 vCPUs: ask AWS to raise it, or use `TYPE=c7i.xlarge`.
  Everything is tagged `project=poker`. The full library took about three hours on a
  `c7i.2xlarge` spot machine, roughly $0.25.
- One spot machine with no inbound access and no key pair. It builds GTOpen at the pinned
  commit, solves from the end of the list (`--reverse`, so it meets a laptop run in the
  middle), copies results to a private S3 bucket every two minutes, and powers off when done
  or after `MAX_MINUTES` (default 180), which terminates it.
- The script sets no budget. `MAX_MINUTES` is the spending limit; set an AWS budget alert on
  the account as well.
- GPU machines need a quota that AWS must approve, and it often declines on a new account.

## Known limits

- Preflop games are cut down to button, small blind and big blind (everyone earlier has
  folded). A full 6-max preflop solve ran at about 18 seconds an iteration on an 8 GB M1 and
  needs hundreds of iterations, so open-raise spots from earlier seats are not covered.
- Preflop ranges come from GTOpen's preflop model, which prices flops with a neural net
  instead of solving them; it is known to make flatting ranges a little tight.
- Hands played less than 5% of the time preflop are dropped from the exported ranges.
- Bet menus are lean so each tree fits in roughly 500 MB: most single-raised pots have one
  bet size per street and raises on the flop only.
- The tournament spots are chip EV except one final-table example with ICM. No bounties.
- Only flop decisions are stored and reviewed; turn and river play is solved but not kept.
- Hand import skips limped, 4-bet, multiway, straddled and heads-up pots, and opens from
  seats before the button.
- Solves stop at 0.75% of the pot, looser than commercial solvers.
- `library/spots_presets.json` holds the first two hand-written spots; it is no longer used.

## Comparing with other solvers

The Compare tab and `benchmark/reference.json` take numbers you read off another solver by
eye and type in. Study has an "Open in GTO Wizard" link beside each decision to save finding the
spot by hand (`web/src/lib/wizard-link.ts`): an ordinary link you follow in your own signed-in
browser. Their address format is undocumented and may change, and their games are not ours
(six-handed, their own bet sizes), so it opens the nearest decision it can be sure exists. Do not script, scrape or bulk-copy another product: most forbid it in their
terms, and nothing here does it.

## Licence and credits

The code in this repository is under the [MIT licence](LICENSE).

- [GTOpen](https://github.com/MatthewPDingle/GTOpen) (Apache-2.0) does the solving. It is not
  included here; `aws/launch_solver.sh` builds it at a pinned commit.
- The web app bundles the Inter and JetBrains Mono typefaces (SIL Open Font License) and
  Lucide icons (ISC).
- `hands/samples/` holds made-up hand histories for the tests, not real hands.
