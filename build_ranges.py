#!/usr/bin/env python3
"""Solve preflop games in GTOpen's Preflop Lab and turn their lines into library spots.

Reads library/preflop_games.json, solves each game, walks each line to the flop,
exports both players' ranges, and writes library/spots.json (the input of
build_library.py). Each game takes well under a minute.

    python3 build_ranges.py --gtopen ../GTOpen --port 3757
"""
import argparse
import gzip
import json
import sys
import time
from pathlib import Path

from engine import add_engine_args, engine_from_args

LIB = Path(__file__).resolve().parent / "library"
PREFLOP = LIB / "preflop"


def prune(range_text, min_weight):
    """Drop hands played less often than min_weight; they add tree size but little strategy."""
    keep = []
    for token in range_text.split(","):
        weight = float(token.split(":")[1]) if ":" in token else 1.0
        if weight >= min_weight:
            keep.append(token)
    return ",".join(keep)


def menus(oop_pos, ip_pos, raiser, spr):
    """Postflop bet menus from richest to leanest; the first that fits the memory budget is used."""
    one = lambda bet, raise_="60": {"bet": bet, "raise": raise_}
    lead = [one("33,75"), one("66"), one("66")]
    plain = [one("33"), one("66"), one("66")]
    no_river = [one("33"), one("66"), one("66", "")]
    no_turn = [one("33"), one("66", ""), one("66", "")]
    allin = spr <= 2.5
    both = lambda streets: {"oop": streets, "ip": streets}
    return [
        ({"oop": lead if raiser == oop_pos else plain, "ip": lead if raiser == ip_pos else plain}, 2, allin,
         "two flop bet sizes for the preflop raiser, up to two raises per street"),
        (both(plain), 2, allin, "one bet size per street, up to two raises per street"),
        (both(plain), 1, allin, "one bet size per street, one raise per street"),
        (both(no_river), 1, allin, "one bet size per street, one raise per street, no river raises"),
        (both(no_turn), 1, allin, "one bet size per street, flop raises only"),
    ]


def fit_menu(engine, spot, board, max_mb):
    """Pick the richest menu whose tree fits in max_mb; returns the tree size used."""
    spr = spot["effective_stack"] / spot["starting_pot"]
    choice = None
    for sizes, max_raises, add_allin, note in menus(spot["positions"][0], spot["positions"][1], spot["preflop_raiser"], spr):
        spot.update(sizes=sizes, max_raises=max_raises, add_allin=add_allin, tree_note=note)
        tree = engine.tree_size(spot, board)
        choice = tree
        if tree["arena_mb"] <= max_mb:
            break
    return choice


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    add_engine_args(ap, default_port=3757)
    ap.add_argument("--iterations", type=int, default=1500)
    ap.add_argument("--max-mb", type=float, default=500, help="memory budget for one postflop tree")
    ap.add_argument("--min-weight", type=float, default=0.05, help="drop hands played less often than this")
    ap.add_argument("--target-gap", type=float, default=0.03, help="summed best-response gap in bb")
    ap.add_argument("--out", default=str(LIB / "spots.json"), help="where to write the spots")
    ap.add_argument("--charts-only", action="store_true", help="write the preflop charts and leave the spots file alone")
    args = ap.parse_args()

    games = json.loads((LIB / "preflop_games.json").read_text())["games"]
    spots, failures, index = [], [], []
    with engine_from_args(args, log_path=LIB / "server.log") as engine:
        version = engine.version()
        for game in games:
            t0 = time.time()
            st = engine.solve_preflop(game["config"], args.iterations, args.target_gap)
            print(
                f"{game['id']}: {st['iterations']} iterations, gap {st['gap_bb']:.3f} bb "
                f"({st['stop_reason']}), {time.time() - t0:.0f}s",
                flush=True,
            )
            charts = {
                "format": 1,
                "id": game["id"], "name": game["name"], "game": game["format"],
                "positions": game["config"]["positions"], "stack": game["config"]["stack"],
                "icm": bool(game["config"].get("icm")),
                "solver": {"name": engine.name, "version": version["version"], "commit": version["commit"]},
                "solve": {"iterations": st["iterations"], "gap_bb": round(st["gap_bb"], 4)},
                "nodes": engine.preflop_tree(),
            }
            PREFLOP.mkdir(exist_ok=True)
            (PREFLOP / f"{game['id']}.json.gz").write_bytes(gzip.compress(json.dumps(charts, separators=(",", ":")).encode()))
            index.append({k: charts[k] for k in ("id", "name", "game", "positions", "stack", "icm")})
            print(f"  {len(charts['nodes'])} preflop decisions saved", flush=True)
            if args.charts_only:
                continue
            for line in game["lines"]:
                try:
                    path, raiser, freqs = engine.preflop_line(line["actions"])
                    exp = engine.export_flop(path)
                except RuntimeError as err:
                    failures.append(f"{game['id']}_{line['id']}: {err}")
                    print(f"  SKIPPED {line['id']}: {err}", flush=True)
                    continue
                spot = {
                    "id": f"{game['id']}_{line['id']}",
                    "name": f"{game['name']}: {line['name']}",
                    "format": game["format"],
                    "positions": [exp["oop_pos"], exp["ip_pos"]],
                    "preflop_raiser": raiser,
                    "preflop_line": freqs,
                    "range_oop": prune(exp["range_oop"], args.min_weight),
                    "range_ip": prune(exp["range_ip"], args.min_weight),
                    "starting_pot": round(exp["pot_bb"], 3),
                    "effective_stack": exp["eff_stack_bb"],
                    "rake_pct": exp.get("rake_pct", 0),
                    "rake_cap": exp.get("rake_cap", 0),
                    "preflop": {
                        "game": game["id"],
                        "gap_bb": round(st["gap_bb"], 4),
                        "iterations": st["iterations"],
                        "solver": f"{version['name']} {version['version']}",
                    },
                }
                if exp.get("icm"):
                    spot["icm"] = exp["icm"]
                tree = fit_menu(engine, spot, "Kc8c3c", args.max_mb)
                spots.append(spot)
                print(
                    f"  {spot['id']}: pot {exp['pot_bb']:g}, stack {exp['eff_stack_bb']:g}, "
                    f"{tree['arena_mb']:.0f} MB ({spot['tree_note']}){' | ICM' if exp.get('icm') else ''}",
                    flush=True,
                )

    (PREFLOP / "index.json").write_text(json.dumps({"games": index}, indent=1) + "\n")
    if args.charts_only:
        print(f"wrote preflop charts for {len(index)} games to {PREFLOP}")
        return
    out = {
        "note": "Generated by build_ranges.py from library/preflop_games.json. Do not edit by hand; edit the games file and rerun.",
        "spots": spots,
    }
    Path(args.out).write_text(json.dumps(out, indent=1) + "\n")
    print(f"wrote {len(spots)} spots to {args.out}; {len(failures)} skipped")
    if failures:
        sys.exit(1)


if __name__ == "__main__":
    main()
