#!/usr/bin/env python3
"""Build the pre-solved spot library.

For every (spot, flop) pair in library/spots.json x library/flops.txt that is not solved
yet, this solves it and writes the flop strategy (every flop decision, per hand) to
library/solved/<spot>/<board>.json.gz. Flops queued from your own hands
(library/queue.txt) are solved first.

It is resumable: finished files are skipped, so it can be stopped and restarted.

    python3 build_library.py --gtopen ../GTOpen            # run everything
    python3 build_library.py --gtopen ../GTOpen --dry-run  # tree sizes only
    python3 build_library.py --gtopen ../GTOpen --limit 1  # one solve, then stop
"""
import argparse
import gzip
import json
from pathlib import Path

from engine import add_engine_args, engine_from_args

ROOT = Path(__file__).resolve().parent
LIB = ROOT / "library"
SOLVED = LIB / "solved"
FORMAT = 2  # 2 adds turn and river runouts


def cards_of(text):
    return [text[i : i + 2] for i in range(0, len(text), 2)]


def queued_jobs(spots_by_id):
    """Boards from your own imported hands (library/queue.txt, one "spot board" per line;
    the board may run to the turn or river, e.g. AcKdJh7h2s)."""
    path = LIB / "queue.txt"
    if not path.exists():
        return {}
    jobs = {}
    for line in path.read_text().split("\n"):
        parts = line.split()
        if len(parts) == 2 and parts[0] in spots_by_id and len(parts[1]) in (6, 8, 10):
            cards = cards_of(parts[1])
            wanted = jobs.setdefault((parts[0], "".join(cards[:3])), [])
            if cards[3:] and cards[3:] not in wanted:
                wanted.append(cards[3:])
    return jobs


def solved_path(spot, board):
    return SOLVED / spot["id"] / f"{board}.json.gz"


def solved_runouts(spot, board):
    """None if this flop still needs solving, else the runouts stored on every line."""
    path = solved_path(spot, board)
    if not path.exists():
        return None
    with gzip.open(path, "rt") as f:
        record = json.load(f)
    if record.get("format", 1) < FORMAT:
        return None
    return [r["cards"] for r in record.get("runouts", []) if r["all_lines"]]


def covered(have, want):
    return any(h[: len(want)] == want for h in have)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    add_engine_args(ap, default_port=3747)
    ap.add_argument("--iterations", type=int, default=400)
    ap.add_argument("--target", type=float, default=0.75, help="stop at this exploitability, %% of pot")
    ap.add_argument("--limit", type=int, default=0, help="stop after this many solves")
    ap.add_argument("--only", default="", help="comma-separated spot ids to build")
    ap.add_argument("--runouts", type=int, default=4, help="random turn and river runouts to keep per flop")
    ap.add_argument("--reverse", action="store_true", help="work from the end of the list (for a second machine)")
    ap.add_argument("--dry-run", action="store_true", help="build each tree once and report its size")
    args = ap.parse_args()

    spots = json.loads((LIB / "spots.json").read_text())["spots"]
    if args.only:
        wanted = set(args.only.split(","))
        spots = [s for s in spots if s["id"] in wanted]
    flops = [l.strip() for l in (LIB / "flops.txt").read_text().splitlines() if l.strip() and not l.startswith("#")]
    spots_by_id = {s["id"]: s for s in spots}

    # Flop by flop across all spots, so every spot gets its most common boards first.
    jobs = [(spot, board) for board in flops for spot in spots]
    if args.reverse:
        jobs.reverse()
    todo = [(s, b) for s, b in jobs if solved_runouts(s, b) is None]
    print(f"{len(jobs)} spots x flops, {len(jobs) - len(todo)} already solved, {len(todo)} to do", flush=True)

    with engine_from_args(args, log_path=LIB / "server.log") as engine:
        if args.dry_run:
            for spot in spots:
                size = engine.tree_size(spot, flops[0])
                print(f"{spot['id']:<28} {size['nodes']:>9} nodes  {size['arena_mb']:>7.0f} MB  on {flops[0]}", flush=True)
            return
        done = 0
        while True:
            # Your own hands' boards jump the queue; it is re-read before every solve.
            pending = []
            for (spot_id, board), wanted in queued_jobs(spots_by_id).items():
                have = solved_runouts(spots_by_id[spot_id], board)
                missing = [w for w in wanted if not covered(have or [], w)]
                if have is None or missing:
                    pending.append((spots_by_id[spot_id], board, (have or []) + missing))
            queued = {(s["id"], b) for s, b, _ in pending}
            pending += [(s, b, []) for s, b in todo if (s["id"], b) not in queued and solved_runouts(s, b) is None]
            if not pending:
                break
            spot, board, runouts = pending[0]
            out = solved_path(spot, board)
            out.parent.mkdir(parents=True, exist_ok=True)
            result = engine.solve_postflop(spot, board, args.iterations, args.target, runouts, args.runouts)
            record = {"format": FORMAT, "spot": spot, "board": board, "solver": engine.version(), **result}
            tmp = out.with_suffix(".tmp")
            with gzip.open(tmp, "wt") as f:
                json.dump(record, f, separators=(",", ":"))
            tmp.replace(out)
            done += 1
            s = result["solve"]
            print(
                f"[{done}, {len(pending) - 1} left] {spot['id']} {board}: {s['iterations']} iters, "
                f"{s['exploit_pct']:.2f}% pot, {s['seconds']:.0f}s, {len(result['nodes'])} nodes, {len(result['runouts'])} runouts",
                flush=True,
            )
            if args.limit and done >= args.limit:
                break


if __name__ == "__main__":
    main()
