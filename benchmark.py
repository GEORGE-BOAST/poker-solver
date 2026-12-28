#!/usr/bin/env python3
"""Measure a solver engine on a fixed set of spots.

Three kinds of check, in order of how much they prove:
  1. Known answers: toy spots whose equilibrium can be worked out by hand.
  2. Reference: frequencies you read off another solver by hand (benchmark/reference.json).
  3. Baseline: the last accepted run of our own engine (benchmark/baseline.json), to catch
     an upgrade or change that makes results different.

    python3 benchmark.py --gtopen ../GTOpen --port 3767                  # run and compare
    python3 benchmark.py --gtopen ../GTOpen --port 3767 --save-baseline  # accept this run
"""
import argparse
import json
import sys
import time
from pathlib import Path

from engine import add_engine_args, engine_from_args

BENCH = Path(__file__).resolve().parent / "benchmark"
RANKS = "AKQJT98765432"


def hand_class(combo):
    r1, s1, r2, s2 = combo
    if RANKS.index(r1) > RANKS.index(r2):
        r1, s1, r2, s2 = r2, s2, r1, s1
    return r1 + r2 if r1 == r2 else r1 + r2 + ("s" if s1 == s2 else "o")


def node_at(result, path):
    for node in result["nodes"]:
        if node["path"] == path:
            return node
    raise KeyError(f"no decision at path {path}")


def frequency(node, kind, only_class=None):
    """Reach-weighted share of the range (or of one hand class) taking actions of this kind."""
    def wanted(action):
        if kind == "aggressive":
            return action["kind"] not in ("fold", "check", "call")
        return action["kind"] == kind

    idx = [i for i, a in enumerate(node["actions"]) if wanted(a)]
    hands = [h for h in node["hands"] if only_class is None or hand_class(h["combo"]) == only_class]
    total = sum(h["reach"] for h in hands)
    if not total:
        raise ValueError(f"no hands{' of ' + only_class if only_class else ''} at {node['path']}")
    return sum(h["reach"] * sum(h["strategy"][i] for i in idx) for h in hands) / total


def summarise(result):
    """The numbers we compare between runs: accuracy, EVs and range-wide frequencies at each decision."""
    return {
        "solve": result["solve"],
        "ev": [p["ev"] for p in result["root"]],
        "decisions": {
            ",".join(map(str, n["path"])) or "root": {
                a["label"]: round(sum(h["reach"] * h["strategy"][i] for h in n["hands"]) / (sum(h["reach"] for h in n["hands"]) or 1), 4)
                for i, a in enumerate(n["actions"])
            }
            for n in result["nodes"][:4]
        },
    }


def check_known(spot, result):
    """Returns [(description, got, want, ok)] for a spot's hand-derived expectations."""
    rows = []
    for e in spot.get("expect", []):
        if "ev_player" in e:
            got = result["root"][e["ev_player"]]["ev"]
            what = f"{spot['positions'][e['ev_player']]} EV (bb)"
        else:
            got = frequency(node_at(result, e["path"]), e["kind"], e.get("class"))
            what = f"{e.get('class', 'range')} {e['kind']} at {e['path'] or 'root'}"
        rows.append((what, got, e["value"], abs(got - e["value"]) <= e["tol"]))
    return rows


def compare(label, now, then, pot, freq_tol, ev_tol_pct):
    """Differences between two summaries beyond tolerance, as text lines."""
    out = []
    for i, (a, b) in enumerate(zip(now["ev"], then["ev"])):
        if abs(a - b) / pot * 100 > ev_tol_pct:
            out.append(f"player {i} EV {a:.3f} vs {label} {b:.3f} bb")
    for where, freqs in then["decisions"].items():
        for action, b in freqs.items():
            a = now["decisions"].get(where, {}).get(action)
            if a is None:
                out.append(f"{where}: action '{action}' missing")
            elif abs(a - b) > freq_tol:
                out.append(f"{where} {action}: {a * 100:.1f}% vs {label} {b * 100:.1f}%")
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    add_engine_args(ap, default_port=3767)
    ap.add_argument("--iterations", type=int, default=400)
    ap.add_argument("--target", type=float, default=0.5, help="exploitability target, %% of pot")
    ap.add_argument("--freq-tol", type=float, default=0.05, help="allowed frequency change against baseline or reference")
    ap.add_argument("--ev-tol", type=float, default=1.0, help="allowed EV change, %% of pot")
    ap.add_argument("--only", default="", help="comma-separated spot ids")
    ap.add_argument("--save-baseline", action="store_true")
    args = ap.parse_args()

    spots = json.loads((BENCH / "spots.json").read_text())["spots"]
    if args.only:
        spots = [s for s in spots if s["id"] in args.only.split(",")]
    load = lambda name: json.loads((BENCH / name).read_text()) if (BENCH / name).exists() else {}
    baseline, reference = load("baseline.json"), load("reference.json")

    run = {"spots": {}}
    failed = changed = 0
    with engine_from_args(args) as engine:
        run["engine"] = engine.version()
        run["settings"] = {"iterations": args.iterations, "target_pct": args.target}
        print(f"{run['engine']['name']} {run['engine']['version']} ({run['engine']['commit']})\n")
        for spot in spots:
            result = engine.solve_postflop(spot, spot["board"], args.iterations, args.target)
            summary = summarise(result)
            run["spots"][spot["id"]] = summary
            s = summary["solve"]
            print(f"{spot['id']}: {s['exploit_pct']:.2f}% of pot after {s['iterations']} iterations, {s['seconds']:.0f}s, {s['nodes']} nodes")
            for what, got, want, ok in check_known(spot, result):
                failed += not ok
                print(f"  {'PASS' if ok else 'FAIL'}  known answer: {what} = {got:.3f}, should be {want:.3f}")
            if s["exploit_pct"] > max(args.target, 0.01) * 1.5:
                failed += 1
                print(f"  FAIL  did not reach the accuracy target of {args.target}%")
            ref = reference.get(spot["id"])
            if ref:
                diffs = compare("reference", summary, {"ev": [], "decisions": ref["decisions"]}, spot["starting_pot"], args.freq_tol, args.ev_tol)
                print(f"  reference ({ref.get('source', 'unnamed')}): " + ("matches" if not diffs else "; ".join(diffs)))
            then = baseline.get("spots", {}).get(spot["id"])
            if then:
                diffs = compare("baseline", summary, then, spot["starting_pot"], args.freq_tol, args.ev_tol)
                changed += bool(diffs)
                speed = s["seconds"] / then["solve"]["seconds"] if then["solve"]["seconds"] else 1
                print(f"  baseline: {'same strategy' if not diffs else 'CHANGED: ' + '; '.join(diffs)}; {speed:.2f}x the time")
            elif baseline:
                print("  baseline: no entry for this spot")

    BENCH.joinpath("results").mkdir(exist_ok=True)
    stamp = time.strftime("%Y%m%d-%H%M%S")
    out = BENCH / "results" / f"{run['engine']['name']}-{run['engine']['version']}-{stamp}.json"
    out.write_text(json.dumps(run, indent=1) + "\n")
    print(f"\n{failed} failed check(s), {changed} spot(s) changed against baseline. Saved {out.relative_to(BENCH.parent)}")
    if args.save_baseline:
        if failed:
            sys.exit("Not saving a baseline from a run with failed checks.")
        (BENCH / "baseline.json").write_text(json.dumps(run, indent=1) + "\n")
        print("Saved as the new baseline.")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
