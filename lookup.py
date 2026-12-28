#!/usr/bin/env python3
"""Look up a pre-solved flop strategy from the library.

    python3 lookup.py                                   # list what is solved
    python3 lookup.py cash100_3bp_bb_vs_btn AcKdJh      # range strategy at the first decision
    python3 lookup.py cash100_3bp_bb_vs_btn AcKdJh QhQs # one hand, at every flop decision it reaches
"""
import gzip
import json
import sys
from pathlib import Path

SOLVED = Path(__file__).resolve().parent / "library" / "solved"


def load(spot_id, board):
    with gzip.open(SOLVED / spot_id / f"{board}.json.gz", "rt") as f:
        return json.load(f)


def line_name(rec, path):
    """Describe a path of action indices as the action labels taken."""
    by_path = {tuple(n["path"]): n for n in rec["nodes"]}
    labels = []
    for i in range(len(path)):
        node = by_path[tuple(path[:i])]
        who = rec["spot"]["positions"][node["player"]]
        labels.append(f"{who} {node['actions'][path[i]]['label']}")
    return " > ".join(labels) or "start of flop"


def fmt(actions, probs):
    return "  ".join(f"{a['label']} {p * 100:.0f}%" for a, p in zip(actions, probs))


def main():
    args = sys.argv[1:]
    if not args:
        for spot_dir in sorted(SOLVED.glob("*")):
            boards = sorted(p.name.split(".")[0] for p in spot_dir.glob("*.json.gz"))
            print(f"{spot_dir.name}: {len(boards)} flops: {' '.join(boards)}")
        return
    rec = load(args[0], args[1])
    s = rec["solve"]
    print(f"{rec['spot']['name']} on {rec['board']}  (solved to {s['exploit_pct']}% of pot)")
    if len(args) == 2:
        node = rec["nodes"][0]
        who = rec["spot"]["positions"][node["player"]]
        total = sum(h["reach"] for h in node["hands"]) or 1.0
        avg = [
            sum(h["reach"] * h["strategy"][i] for h in node["hands"]) / total
            for i in range(len(node["actions"]))
        ]
        print(f"{who} whole range: {fmt(node['actions'], avg)}")
        return
    want = {args[2], args[2][2:] + args[2][:2]}
    found = False
    for node in rec["nodes"]:
        for h in node["hands"]:
            if h["combo"] in want:
                found = True
                print(f"{line_name(rec, node['path'])}\n    {h['combo']}: {fmt(node['actions'], h['strategy'])}")
    if not found:
        print(f"{args[2]} is not in either player's range here (or is blocked by the board).")


if __name__ == "__main__":
    main()
