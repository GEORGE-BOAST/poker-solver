"""Run with: python3 tests/test_hands.py"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "trainer"))
import hands as H

hands = H.parse_text((ROOT / "hands" / "samples" / "ggpoker_made_up.txt").read_text())
assert [h["id"] for h in hands] == ["HD1000000001", "HD1000000002", "TM2000000001"]
spots = {"cash100_srp_btn_vs_bb", "mtt25_srp_btn_vs_bb"}

cash, folded, mtt = hands
assert H.match_spot(cash, spots) == ("cash100_srp_btn_vs_bb", None)
assert cash["hero_cards"] == "AsQd" and cash["board"] == "AcKdJh"
assert cash["positions"][cash["hero"]] == "BTN" and abs(cash["flop_pot"] - 5.5) < 1e-6
assert [a["act"] for a in cash["actions"]["flop"]] == ["checks", "bets", "raises", "calls"]
assert abs(cash["actions"]["flop"][2]["amount"] - 7.3) < 1e-6  # raises are recorded as the "to" amount

assert H.match_spot(folded, spots)[0] is None

assert H.match_spot(mtt, spots) == ("mtt25_srp_btn_vs_bb", None)
assert mtt["tournament"] and mtt["effective_bb"] == 24.5
assert abs(mtt["flop_pot"] - 5.125) < 1e-6  # 2 + 2 + 0.5 small blind + five antes of 0.125

assert H.hand_class("QdAs") == "AQo" and H.hand_class("7s8s") == "87s" and H.hand_class("9h9c") == "99"
assert H.range_weight("22,AQo:0.4,87s", "AsQd") == 0.4 and H.range_weight("22,87s", "AsQd") == 0.0
print("ok")

# Turn and river: cards and actions are parsed, and review follows the hand through a record.
assert cash["turn"] == "2s" and cash["river"] == "7c"
assert [a["act"] for a in cash["actions"]["river"]] == ["bets", "folds"]


def node(path, player, actions, street):
    hands = [{"combo": "AsQd", "reach": 1, "strategy": [0.5] * len(actions), "evs": [1.0] + [0.0] * (len(actions) - 1)}]
    kinds = {"Check": "check", "Call": "call", "Fold": "fold"}
    return {"path": path, "player": player, "pot": 10, "street": street, "hands": hands,
            "actions": [{"label": a, "kind": kinds.get(a, "bet"), "amount": 2.0} for a in actions]}


record = {
    "spot": {"positions": ["BB", "BTN"], "starting_pot": 5.5},
    "runouts": [{"cards": ["2s", "7c"], "all_lines": True}],
    "nodes": [
        node([], 0, ["Check", "Bet"], 0), node([0], 1, ["Check", "Bet"], 0),
        node([0, 1], 0, ["Fold", "Call", "Raise"], 0), node([0, 1, 2], 1, ["Fold", "Call"], 0),
        node([0, 1, 2, 1, "2s"], 0, ["Check", "Bet"], 1), node([0, 1, 2, 1, "2s", 0], 1, ["Check", "Bet"], 1),
        node([0, 1, 2, 1, "2s", 0, 0, "7c"], 0, ["Check", "Bet"], 2),
        node([0, 1, 2, 1, "2s", 0, 0, "7c", 1], 1, ["Fold", "Call"], 2),
    ],
}
got = H.review(cash, record)
assert [(d["street"], d["chose"]) for d in got] == [("flop", "Bet"), ("flop", "Call"), ("turn", "Check"), ("river", "Fold")]
assert got[-1]["line"] == "BB bet" and got[2]["grade"] == "good"
assert H.has_runout(record, ["2s"]) and not H.has_runout(record, ["2s", "8c"])
record["nodes"] = record["nodes"][:4]  # without the turn card in the record, review stops after the flop
assert [d["street"] for d in H.review(cash, record)] == ["flop", "flop"]
print("ok, all streets")
