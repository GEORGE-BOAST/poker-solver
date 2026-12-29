"""GTOpen (https://github.com/MatthewPDingle/GTOpen) behind the Engine interface.

Drives a local gto-server over its HTTP API. GTOpen itself is an unmodified checkout pinned
at a commit we have benchmarked; all GTOpen-specific knowledge lives in this file.
"""
import json
import os
import random
import subprocess
import time
import urllib.error
import urllib.request
from pathlib import Path

from .base import Engine


def _r(x, nd=4):
    return None if x is None else round(float(x), nd)


class GTOpen(Engine):
    name = "GTOpen"

    def __init__(self, checkout, port=3747, threads=0, log_path=None):
        self.checkout = Path(checkout)
        self.base = f"http://127.0.0.1:{port}"
        self.port, self.threads, self.log_path = port, threads, log_path
        self._proc = None
        self._version = None

    # ---- plumbing ----

    def _call(self, path, body=None, timeout=600):
        data = None if body is None else json.dumps(body).encode()
        req = urllib.request.Request(self.base + path, data=data, headers={"content-type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                text = resp.read().decode()
        except urllib.error.HTTPError as err:
            raise RuntimeError(f"{path} -> HTTP {err.code}: {err.read().decode()[:400]}")
        return json.loads(text) if text else None

    def _alive(self):
        try:
            self._call("/api/version", timeout=3)
            return True
        except Exception:
            return False

    def start(self):
        if self._alive():  # reuse a server someone else started; never stop it
            return
        binary = self.checkout / "target" / "release" / ("gto-server.exe" if os.name == "nt" else "gto-server")
        if not binary.exists():
            raise RuntimeError(f"GTOpen server not built: {binary}")
        env = dict(os.environ, PORT=str(self.port))
        if self.threads:
            env["SOLVER_THREADS"] = str(self.threads)
        log = open(self.log_path, "ab") if self.log_path else subprocess.DEVNULL
        self._proc = subprocess.Popen([str(binary)], cwd=self.checkout, env=env, stdout=log, stderr=log)
        for _ in range(40):
            if self._alive():
                return
            time.sleep(0.5)
        self.stop()
        raise RuntimeError("GTOpen server did not start")

    def stop(self):
        if self._proc is not None:
            self._proc.terminate()
            self._proc = None

    def version(self):
        if self._version is None:
            v = self._call("/api/version")
            self._version = {"name": self.name, "version": v.get("version"), "commit": v.get("commit")}
        return self._version

    # ---- postflop ----

    @staticmethod
    def _spot_request(spot, board):
        def streets(side):
            return [
                {"bet": s.get("bet", ""), "raise": s.get("raise", ""), "donk": s.get("donk", "")}
                for s in spot["sizes"][side]
            ]

        req = {
            "board": board,
            "range_oop": spot["range_oop"],
            "range_ip": spot["range_ip"],
            "starting_pot": spot["starting_pot"],
            "effective_stack": spot["effective_stack"],
            "rake_pct": spot.get("rake_pct", 0),
            "rake_cap": spot.get("rake_cap", 0),
            "allin_threshold": spot.get("allin_threshold_pct", 67),
            "add_allin": spot.get("add_allin", False),
            "max_raises": spot.get("max_raises", 2),
            "oop": streets("oop"),
            "ip": streets("ip"),
            "positions": spot["positions"],
        }
        if spot.get("icm"):
            req["icm"] = spot["icm"]
        return req

    def _build(self, spot, board):
        self._call("/api/spot", self._spot_request(spot, board))
        tree = self._call("/api/status")["tree"]
        return {"nodes": tree["nodes"], "arena_mb": tree["arena_mb"]}

    def tree_size(self, spot, board):
        return self._build(spot, board)

    def solve_postflop(self, spot, board, iterations, target_pct, runouts=(), random_runouts=0):
        t0 = time.time()
        tree = self._build(spot, board)
        self._call("/api/solve", {"max_iterations": iterations, "target_exploit_pct": target_pct})
        seen_running = False
        while True:
            st = self._call("/api/status")
            if st.get("error"):
                raise RuntimeError(f"solver error: {st['error']}")
            if st["state"] == "running":
                seen_running = True
            elif seen_running or st.get("iteration", 0) > 0:
                break
            time.sleep(2)
        return {
            "solve": {
                "iterations": st["iteration"],
                "exploit_pct": _r(st["exploit_pct"], 3),
                "seconds": _r(time.time() - t0, 1),
                "nodes": tree["nodes"],
                "target_pct": target_pct,
            },
            "root": self._root_summary(),
            **self._extract(runouts, random_runouts, random.Random(f"{spot.get('id')}|{board}")),
        }

    def _root_summary(self):
        view = self._call("/api/node", {"path": []})
        out = []
        for p in view["players"]:
            hands = p.get("hands", [])
            weight = sum(h["reach"] * h["valid"] for h in hands) or 1.0
            avg = lambda key: sum(h["reach"] * h["valid"] * (h.get(key) or 0.0) for h in hands) / weight
            out.append({"combos": len(hands), "eq": _r(avg("eq")), "ev": _r(avg("ev"), 3)})
        return out

    def _extract(self, runouts, random_runouts, rng):
        """The starting street in full, plus later streets on chosen and sampled cards."""
        nodes, exits = self._street([])
        seen = {tuple(n["path"]) for n in nodes}
        done = []

        def follow(exits, cards, all_lines, depth, used):
            if not exits:
                if used:
                    done.append({"cards": used, "all_lines": all_lines})
                return
            wanted = cards[depth] if depth < len(cards) else None
            if all_lines:
                if not wanted:
                    done.append({"cards": used, "all_lines": True})
                    return
                lines = exits
            else:
                lines = rng.choices(exits, weights=[max(e[1], 1e-6) for e in exits])
                wanted = wanted or rng.choice(lines[0][2])
            next_exits = []
            for path, prob, available in lines:
                if wanted not in available:
                    continue
                more, ex = self._street(path + [wanted], prob)
                nodes.extend(n for n in more if tuple(n["path"]) not in seen)
                seen.update(tuple(n["path"]) for n in more)
                next_exits.extend(ex)
            follow(next_exits, cards, all_lines, depth + 1, used + [wanted])

        for cards in runouts:
            follow(exits, [c for c in cards if c], True, 0, [])
        for _ in range(random_runouts):
            follow(exits, [], False, 0, [])
        return {"nodes": nodes, "runouts": done}

    def _street(self, prefix, prob=1.0, max_nodes=80):
        """Every decision on one street below `prefix`, breadth first, with per-hand strategy.
        Returns (nodes, exits): exits are (path, probability, cards that can come) where the
        street ends and another card is dealt."""
        nodes, exits, queue = [], [], [(list(prefix), prob)]
        while queue and len(nodes) < max_nodes:
            path, prob = queue.pop(0)
            view = self._call(
                "/api/node",
                {"path": [{"type": "card", "card": p} if isinstance(p, str) else {"type": "action", "index": p} for p in path]},
            )
            actor = view.get("player")
            if actor is None:
                if view["node_type"] == "chance" and view.get("available_cards"):
                    exits.append((path, prob, view["available_cards"]))
                continue
            hands, total, freq = [], 0.0, [0.0] * len(view["actions"])
            for h in view["players"][actor].get("hands", []):
                if h.get("strategy") is None:
                    continue
                total += h.get("reach", 0)
                for i, p in enumerate(h["strategy"]):
                    freq[i] += h.get("reach", 0) * p
                if h.get("reach", 0) < 1e-4:
                    continue
                hands.append(
                    {
                        "combo": h["combo"],
                        "reach": _r(h["reach"]),
                        "eq": _r(h.get("eq")),
                        "ev": _r(h.get("ev"), 3),
                        "strategy": [_r(p) for p in h["strategy"]],
                        "evs": [_r(e, 3) for e in (h.get("evs") or [])],
                    }
                )
            nodes.append(
                {
                    "path": path,
                    "street": view["street"],
                    "board": "".join(view["board"]),
                    "node_type": view["node_type"],
                    "player": actor,
                    "pot": view["pot"],
                    "put": view["put"],
                    "actions": [{"label": a["label"], "kind": a["kind"], "amount": a["amount"]} for a in view["actions"]],
                    "hands": hands,
                }
            )
            queue.extend((path + [i], prob * (freq[i] / total if total else 0)) for i in range(len(view["actions"])))
        return nodes, exits

    # ---- preflop ----

    def solve_preflop(self, config, iterations, target_gap):
        self._call("/api/preflop/spot", config)
        self._call("/api/preflop/solve", {"iterations": iterations, "target_gap": target_gap})
        time.sleep(1)
        while True:
            st = self._call("/api/preflop/status")
            if st.get("error"):
                raise RuntimeError(st["error"])
            if st["state"] != "running":
                return {"iterations": st["iteration"], "gap_bb": st["gap_total"], "stop_reason": st["stop_reason"]}
            time.sleep(1)

    def _preflop_node(self, path):
        view = self._call("/api/preflop/node", {"path": path})
        return view.get("result", view)

    def preflop_line(self, actions):
        path, raiser, freqs = [], None, []
        for want in actions:
            view = self._preflop_node(path)
            if view["kind"] != "action":
                raise RuntimeError(f"line ends early at {path} ({view['kind']})")
            match = [i for i, a in enumerate(view["actions"]) if a["label"].lower().startswith(want.lower())]
            if not match:
                raise RuntimeError(f"no action starting '{want}' at {path}; have {[a['label'] for a in view['actions']]}")
            act = view["actions"][match[0]]
            if act["kind"] not in ("fold", "call", "check"):
                raiser = view["actor_pos"]
            freqs.append(f"{view['actor_pos']} {act['label']} {act['freq'] * 100:.0f}%")
            path.append(match[0])
        return path, raiser, freqs

    def preflop_tree(self, min_prob=0.002, max_nodes=400):
        """Every preflop decision of the solved game that is reached at least min_prob of the time.

        Hands are the 169 classes in the engine's order (see web/src/lib/preflop.ts). "strategy"
        and "evs" hold one list of 169 per action; "reach" is the acting player's.
        """
        nodes, todo = [], [[]]
        while todo and len(nodes) < max_nodes:
            path = todo.pop(0)
            view = self._preflop_node(path)
            if view["kind"] != "action":
                continue
            n = len(view["actions"])
            evs = self._call("/api/preflop/action-evs", {"path": path})
            evs = evs.get("result", evs).get("evs") or [0.0] * (n * 169)
            split = lambda flat: [[_r(x) for x in flat[a * 169:(a + 1) * 169]] for a in range(n)]
            ends = []
            for i, act in enumerate(view["actions"]):
                child = self._preflop_node(path + [i])
                ends.append(child["kind"])
                if child["kind"] == "action" and view["branch_probability"] * act["freq"] >= min_prob:
                    todo.append(path + [i])
            nodes.append({
                "path": path,
                "actor": view["actor_pos"],
                "pot": _r(view["pot"], 2),
                "invested": [_r(x, 2) for x in view["invested"]],
                "live": view["live"],
                "prob": _r(view["branch_probability"]),
                "actions": [{"label": a["label"], "kind": a["kind"], "to": _r(a["to"], 2), "freq": _r(a["freq"]), "after": ends[i]}
                            for i, a in enumerate(view["actions"])],
                "strategy": split(view["strategy"]),
                "evs": split(evs),
                "reach": [_r(x) for x in view["reach"]],
            })
        return nodes

    def export_flop(self, path):
        exp = self._call("/api/preflop/export", {"path": path})
        return exp.get("result", exp)
