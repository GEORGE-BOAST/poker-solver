#!/usr/bin/env python3
"""Serve the trainer page and the solved library. Standard library only.

    python3 trainer/server.py            # then open http://127.0.0.1:8765
    python3 trainer/server.py --host 0.0.0.0   # let friends on your network use it
"""
import argparse
import gzip
import json
import mimetypes
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import hands as H

HERE = Path(__file__).resolve().parent
LIB = HERE.parent / "library"
SOLVED = LIB / "solved"
DIST = HERE.parent / "web" / "dist"
IMPORTED = HERE.parent / "hands" / "imported"
SAFE = re.compile(r"^[A-Za-z0-9_]+$")
BOARD = re.compile(r"^([2-9TJQKA][shdc]){3}$")
CARD = re.compile(r"^[2-9TJQKA][shdc]$")


def H_cards(text):
    return [text[i : i + 2] for i in range(0, len(text), 2)]
MAX_UPLOAD = 30 * 1024 * 1024


def library_index():
    """Spots that have at least one solved flop, in spots.json order."""
    spots = json.loads((LIB / "spots.json").read_text())["spots"]
    out = []
    for spot in spots:
        folder = SOLVED / spot["id"]
        boards = sorted(p.name[: -len(".json.gz")] for p in folder.glob("*.json.gz")) if folder.is_dir() else []
        if boards:
            out.append(
                {
                    "id": spot["id"],
                    "name": spot["name"],
                    "format": spot["format"],
                    "positions": spot["positions"],
                    "icm": bool(spot.get("icm")),
                    "boards": boards,
                }
            )
    return out


def analyse_hands():
    """Parse every imported file, review hands whose flop is solved and queue the rest."""
    spots = {s["id"]: s for s in json.loads((LIB / "spots.json").read_text())["spots"]}
    files = sorted(IMPORTED.glob("*.txt")) if IMPORTED.is_dir() else []
    seen, reasons, matched, queue = set(), {}, [], []
    total = 0
    for path in files:
        for hand in H.parse_text(path.read_text(errors="replace")):
            if hand["id"] in seen:
                continue
            seen.add(hand["id"])
            total += 1
            spot_id, why = H.match_spot(hand, set(spots))
            if spot_id and not BOARD.match(hand["board"]):
                spot_id, why = None, "could not read the flop"
            if not spot_id:
                reasons[why] = reasons.get(why, 0) + 1
                continue
            spot = spots[spot_id]
            hero_pos = hand["positions"][hand["hero"]]
            side = "range_ip" if hero_pos == spot["positions"][1] else "range_oop"
            item = {
                "id": hand["id"], "date": hand["date"], "spot_id": spot_id, "spot": spot["name"],
                "pos": hero_pos, "cards": hand["hero_cards"], "board": hand["board"],
                "effective_bb": hand["effective_bb"],
                "preflop_weight": round(H.range_weight(spot[side], hand["hero_cards"]), 3),
                "status": "queued", "decisions": [],
            }
            later = [hand[s] for s in ("turn", "river") if CARD.match(hand.get(s, ""))]
            if len(later) == 2 and later[1] in (later[0], *H_cards(hand["board"])):
                later = later[:1]
            item["turn"], item["river"] = (later + ["", ""])[:2]
            solved = SOLVED / spot_id / f"{hand['board']}.json.gz"
            record = json.loads(gzip.decompress(solved.read_bytes())) if solved.is_file() else None
            if record:
                item["status"] = "reviewed"
                item["decisions"] = H.review(hand, record)
                # Later streets need this hand's own turn and river in the record.
                item["later_queued"] = bool(later) and not H.has_runout(record, later)
            if (not record or item.get("later_queued")) and (spot_id, hand["board"] + "".join(later)) not in queue:
                queue.append((spot_id, hand["board"] + "".join(later)))
            matched.append(item)
    LIB.joinpath("queue.txt").write_text("".join(f"{s} {b}\n" for s, b in queue))
    leaks = {}
    for item in matched:
        for d in item["decisions"]:
            if "grade" not in d:
                continue
            k = leaks.setdefault(item["spot"], {"spot": item["spot"], "n": 0, "bad": 0, "loss_pct": 0.0})
            k["n"] += 1
            k["bad"] += d["grade"] == "bad"
            k["loss_pct"] += d["loss_pct"]
    matched.sort(key=lambda m: m["date"], reverse=True)
    return {
        "files": len(files), "total": total, "matched": len(matched),
        "reviewed": sum(m["status"] == "reviewed" for m in matched), "queued": len(queue),
        "reasons": sorted(reasons.items(), key=lambda kv: -kv[1]),
        "leaks": sorted(leaks.values(), key=lambda k: -k["loss_pct"] / max(1, k["n"])),
        "hands": matched[:500],
    }


class Handler(BaseHTTPRequestHandler):
    def send(self, status, body, content_type, cache="no-store"):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", cache)
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        url = urlparse(self.path)
        if url.path == "/config.json":  # running on your own computer: no sign-in, hand import on
            return self.send(200, b'{"auth":null,"hands":true}', "application/json")
        if url.path == "/classic":
            return self.send(200, (HERE / "index.html").read_bytes(), "text/html; charset=utf-8")
        if url.path == "/api/library":
            return self.send(200, json.dumps(library_index()).encode(), "application/json")
        if url.path == "/api/record":
            q = parse_qs(url.query)
            spot, board = q.get("spot", [""])[0], q.get("board", [""])[0]
            path = SOLVED / spot / f"{board}.json.gz"
            if not (SAFE.match(spot) and SAFE.match(board) and path.is_file()):
                return self.send(404, b'{"error":"not solved"}', "application/json")
            return self.send(200, gzip.decompress(path.read_bytes()), "application/json")
        if url.path == "/api/preflop":
            game = parse_qs(url.query).get("game", [""])[0]
            if not game:  # the list of games
                index = LIB / "preflop" / "index.json"
                games = json.loads(index.read_text())["games"] if index.is_file() else []
                return self.send(200, json.dumps(games).encode(), "application/json")
            path = LIB / "preflop" / f"{game}.json.gz"
            if not (SAFE.match(game) and path.is_file()):
                return self.send(404, b'{"error":"not solved"}', "application/json")
            return self.send(200, gzip.decompress(path.read_bytes()), "application/json")
        if url.path == "/api/hands":
            return self.send(200, json.dumps(analyse_hands()).encode(), "application/json")
        if url.path.startswith("/api/"):
            return self.send(404, b'{"error":"not found"}', "application/json")
        # The built web app (web/dist). Any other path is a page inside it.
        if not (DIST / "index.html").is_file():
            return self.send(200, (HERE / "index.html").read_bytes(), "text/html; charset=utf-8")
        target = (DIST / url.path.lstrip("/")).resolve()
        if target.is_file() and DIST.resolve() in target.parents:
            kind = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
            cache = "public, max-age=31536000, immutable" if "/assets/" in url.path else "no-cache"
            return self.send(200, target.read_bytes(), kind, cache)
        self.send(200, (DIST / "index.html").read_bytes(), "text/html; charset=utf-8", "no-cache")

    def do_POST(self):
        url = urlparse(self.path)
        if url.path != "/api/hands/upload":
            return self.send(404, b"not found", "text/plain")
        size = int(self.headers.get("Content-Length") or 0)
        if not 0 < size <= MAX_UPLOAD:
            return self.send(413, b'{"error":"file is empty or over 30 MB"}', "application/json")
        text = self.rfile.read(size).decode("utf-8", errors="replace")
        hands_found = len(H.parse_text(text))
        if not hands_found:
            return self.send(400, b'{"error":"no hands found in that file"}', "application/json")
        name = re.sub(r"[^A-Za-z0-9_.-]", "_", parse_qs(url.query).get("name", ["hands"])[0])[:80]
        IMPORTED.mkdir(parents=True, exist_ok=True)
        (IMPORTED / (name.removesuffix(".txt") + ".txt")).write_text(text)
        self.send(200, json.dumps({"hands": hands_found}).encode(), "application/json")

    def log_message(self, *args):
        pass


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=8765)
    args = ap.parse_args()
    print(f"Trainer running at http://{args.host}:{args.port}", flush=True)
    ThreadingHTTPServer((args.host, args.port), Handler).serve_forever()


if __name__ == "__main__":
    main()
