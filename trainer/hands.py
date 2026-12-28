"""Read GGPoker (PokerStars-style) hand histories, match them to library spots and review them.

parse_text()  -> hands as plain dicts
match_spot()  -> which library spot a hand's preflop line is, or why none fits
review() -> hero's flop, turn and river decisions graded against a solved record
"""
import re

RANKS = "AKQJT98765432"
NUM = r"[\d,]+(?:\.\d+)?"
HEADER = re.compile(r"^(?:Poker|PokerStars) Hand #(\w+):\s*(.*?) - (\d{4}/\d{2}/\d{2} \d{1,2}:\d{2}:\d{2})")
BLINDS = re.compile(rf"\(\s*[$€£]?({NUM})\s*/\s*[$€£]?({NUM})")
BUTTON = re.compile(r"Seat #(\d+) is the button")
SEAT = re.compile(rf"^Seat (\d+): (.+?) \([$€£]?({NUM}) in chips")
POST = re.compile(rf"^(.+?): posts (small blind|big blind|the ante|ante|straddle|big blind ante)\s+[$€£]?({NUM})")
DEALT = re.compile(r"^Dealt to (.+?) \[(\w\w) (\w\w)\]")
ACTION = re.compile(rf"^(.+?): (folds|checks|calls|bets|raises)(?:\s+[$€£]?({NUM}))?(?:\s+to\s+[$€£]?({NUM}))?(.*)$")
STREET = re.compile(r"^\*\*\* (.+?) \*\*\*(?:\s*\[([^\]]*)\])?")


def num(text):
    return float(text.replace(",", ""))


def parse_hand(block):
    lines = [l.strip() for l in block.strip().splitlines() if l.strip()]
    head = HEADER.match(lines[0]) if lines else None
    if not head:
        return None
    hand = {
        "id": head.group(1),
        "title": head.group(2),
        "date": head.group(3),
        "tournament": "tournament" in head.group(2).lower(),
        "skip": None,
    }
    if "hold'em no limit" not in head.group(2).lower() and "holdem no limit" not in head.group(2).lower():
        hand["skip"] = "not no-limit hold'em"
        return hand
    blinds = BLINDS.search(head.group(2))
    if not blinds:
        hand["skip"] = "could not read the blinds"
        return hand
    bb = num(blinds.group(2))
    hand["bb"] = bb
    seats, posts, street = {}, {}, "seats"
    committed, dead = {}, 0.0  # chips each player has in before the flop; antes are dead money
    actions = {"preflop": [], "flop": [], "turn": [], "river": []}
    button = None
    for line in lines[1:]:
        st = STREET.match(line)
        if st:
            name = st.group(1).upper()
            if name == "HOLE CARDS":
                street = "preflop"
            elif name == "FLOP":
                street = "flop"
                hand["board"] = (st.group(2) or "").replace(" ", "")
            elif name in ("TURN", "RIVER"):
                street = name.lower()
                hand[street] = re.findall(r"\[([^\]]*)\]", line)[-1].replace(" ", "")
            elif "FLOP" in name:  # FIRST FLOP / SECOND FLOP: run it twice, all-in already
                hand["skip"] = "board run more than once"
                street = "later"
            else:
                street = "later"
            continue
        if street == "seats":
            b = BUTTON.search(line)
            if b:
                button = int(b.group(1))
            s = SEAT.match(line)
            if s:
                seats[int(s.group(1))] = {"name": s.group(2), "stack": num(s.group(3)) / bb}
            p = POST.match(line)
            if p:
                posts.setdefault(p.group(2), []).append(p.group(1))
                if "ante" in p.group(2):
                    dead += num(p.group(3)) / bb
                else:
                    committed[p.group(1)] = committed.get(p.group(1), 0.0) + num(p.group(3)) / bb
            continue
        d = DEALT.match(line)
        if d:
            hand["hero"], hand["hero_cards"] = d.group(1), d.group(2) + d.group(3)
            continue
        if street in actions:
            a = ACTION.match(line)
            if a:
                amount = a.group(4) or a.group(3)
                if street == "preflop" and amount:
                    chips = num(amount) / bb
                    who = a.group(1)
                    # "calls X" adds X; "raises X to Y" and "bets Y" make the total Y.
                    committed[who] = committed.get(who, 0.0) + chips if a.group(2) == "calls" else chips
                actions[street].append(
                    {
                        "player": a.group(1),
                        "act": a.group(2),
                        "amount": num(amount) / bb if amount else 0.0,  # raises: the total "to" amount
                        "allin": "all-in" in a.group(5).lower(),
                    }
                )
    hand["actions"] = actions
    hand["flop_pot"] = round(sum(committed.values()) + dead, 3)
    if "hero" not in hand:
        hand["skip"] = "no hole cards shown for you"
        return hand
    if posts.get("straddle"):
        hand["skip"] = "straddled pot"
        return hand
    order = sorted(seats)
    if button not in seats or len(order) < 3:
        hand["skip"] = "heads-up or button not found"
        return hand
    sb, bb_player = (posts.get("small blind") or [None])[0], (posts.get("big blind") or [None])[0]
    if not sb or not bb_player:
        hand["skip"] = "blinds not found"
        return hand
    hand["positions"] = {seats[button]["name"]: "BTN", sb: "SB", bb_player: "BB"}
    hand["stacks"] = {s["name"]: s["stack"] for s in seats.values()}
    hand["players"] = len(order)
    return hand


def parse_text(text):
    blocks = re.split(r"\n(?=(?:Poker|PokerStars) Hand #)", text.replace("\r\n", "\n"))
    return [h for h in (parse_hand(b) for b in blocks) if h]


# Preflop lines the library knows, as (BTN action, SB action, BB action, [raiser's reply]).
LINES = {
    ("R", "F", "C"): ("srp_btn_vs_bb", "BTN", "BB"),
    ("R", "F", "R", "C"): ("3bp_bb_vs_btn", "BTN", "BB"),
    ("R", "C", "F"): ("srp_btn_vs_sb", "BTN", "SB"),
    ("R", "R", "F", "C"): ("3bp_sb_vs_btn", "BTN", "SB"),
    ("F", "R", "C"): ("srp_sb_vs_bb", "SB", "BB"),
    ("F", "R", "R", "C"): ("3bp_bb_vs_sb", "SB", "BB"),
}
DEPTHS = {  # game prefix -> (format, lowest and highest effective stack in bb it stands in for)
    "cash100": (False, 60, 160),
    "mtt40": (True, 32, 55),
    "mtt25": (True, 18, 32),
}


def match_spot(hand, spot_ids):
    """Returns (spot_id, None) or (None, reason)."""
    if hand.get("skip"):
        return None, hand["skip"]
    if not hand.get("board"):
        return None, "no flop was dealt"
    pos = hand["positions"]
    code = []
    for a in hand["actions"]["preflop"]:
        where = pos.get(a["player"])
        letter = {"folds": "F", "calls": "C", "raises": "R", "bets": "R", "checks": "X"}[a["act"]]
        if where is None:
            if letter != "F":
                return None, "someone before the button entered the pot"
            continue
        code.append((where, letter))
    letters = tuple(l for _, l in code)
    line = LINES.get(letters)
    if not line or [w for w, _ in code][:3] != ["BTN", "SB", "BB"]:
        return None, "preflop line not in the library (limp, 4-bet or multiway)"
    line_id, a_pos, b_pos = line
    by_pos = {v: k for k, v in pos.items()}
    if pos.get(hand["hero"]) not in (a_pos, b_pos):
        return None, "you folded before the flop"
    eff = min(hand["stacks"][by_pos[a_pos]], hand["stacks"][by_pos[b_pos]])
    hand["effective_bb"] = round(eff, 1)
    for game, (tourney, lo, hi) in DEPTHS.items():
        if tourney == hand["tournament"] and lo <= eff < hi:
            spot_id = f"{game}_{line_id}"
            if spot_id in spot_ids:
                return spot_id, None
            return None, f"this line is not solved at {eff:.0f}bb yet"
    return None, f"no library game at {eff:.0f}bb effective"


def hand_class(combo):
    r1, s1, r2, s2 = combo
    if RANKS.index(r1) > RANKS.index(r2):
        r1, s1, r2, s2 = r2, s2, r1, s1
    return r1 + r2 if r1 == r2 else r1 + r2 + ("s" if s1 == s2 else "o")


def range_weight(range_text, combo):
    """How often the solver arrives at the flop with this hand (0 = never), from an exported range."""
    want = hand_class(combo)
    for token in range_text.split(","):
        name, _, weight = token.partition(":")
        if name == want:
            return float(weight) if weight else 1.0
    return 0.0


def grade(freq, loss_pct):
    if freq >= 0.3 or loss_pct <= 0.5:
        return "good"
    if freq >= 0.05 or loss_pct <= 1.5:
        return "ok"
    return "bad"


def map_action(node, act, amount, allin):
    """Index of the tree action closest to what was really done (amount already scaled to the tree)."""
    kinds = [a["kind"] for a in node["actions"]]
    simple = {"folds": "fold", "checks": "check", "calls": "call"}.get(act)
    if simple:
        return kinds.index(simple) if simple in kinds else None
    aggressive = [i for i, k in enumerate(kinds) if k not in ("fold", "check", "call")]
    if not aggressive:
        return None
    if allin:
        return aggressive[-1]
    return min(aggressive, key=lambda i: abs(node["actions"][i]["amount"] - amount))


STREETS = ["flop", "turn", "river"]


def review(hand, record):
    """Hero's flop, turn and river decisions against the solved record, for as long as the
    line stays in the tree and the record holds that turn and river card."""
    pos = hand["positions"]
    seat = {p: i for i, p in enumerate(record["spot"]["positions"])}
    by_path = {tuple(n["path"]): n for n in record["nodes"]}
    hero_cards = hand["hero_cards"]
    want = {hero_cards, hero_cards[2:] + hero_cards[:2]}
    # Real pots differ a little from the solved one (open size, antes), so sizes are compared
    # after scaling the real hand to the solved pot.
    scale = record["spot"]["starting_pot"] / hand["flop_pot"] if hand.get("flop_pot") else 1.0
    path, decisions = [], []
    for street in STREETS:
        if street != "flop":
            card = hand.get(street)
            if not card or tuple(path + [card]) not in by_path:
                break
            path.append(card)
        labels, complete = [], True
        for a in hand["actions"][street]:
            node = by_path.get(tuple(path))
            if node is None or pos.get(a["player"]) not in seat or seat[pos[a["player"]]] != node["player"]:
                complete = False
                break
            idx = map_action(node, a["act"], a["amount"] * scale, a["allin"])
            if idx is None:
                complete = False
                break
            if a["player"] == hand["hero"]:
                where = " > ".join(labels) or "first to act"
                mine = next((h for h in node["hands"] if h["combo"] in want), None)
                if mine is None:
                    decisions.append({"street": street, "line": where, "out_of_range": True,
                                      "chose": node["actions"][idx]["label"]})
                else:
                    best = max(mine["evs"])
                    loss = best - mine["evs"][idx]
                    loss_pct = loss / node["pot"] * 100
                    decisions.append(
                        {
                            "street": street,
                            "line": where,
                            "chose": node["actions"][idx]["label"],
                            "freq": mine["strategy"][idx],
                            "best": node["actions"][mine["evs"].index(best)]["label"],
                            "loss_bb": round(loss, 3),
                            "loss_pct": round(loss_pct, 2),
                            "grade": grade(mine["strategy"][idx], loss_pct),
                            "mix": [
                                {"label": x["label"], "freq": mine["strategy"][i]}
                                for i, x in enumerate(node["actions"])
                            ],
                        }
                    )
            labels.append(f"{pos[a['player']]} {node['actions'][idx]['label'].lower()}")
            path.append(idx)
        if not complete:
            break
    return decisions


def has_runout(record, cards):
    """True if the record holds these turn/river cards on every line."""
    return any(r["all_lines"] and r["cards"][: len(cards)] == cards for r in record.get("runouts", []))
