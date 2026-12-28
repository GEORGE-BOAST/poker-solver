"""The interface every solver engine must offer. Nothing outside engine/ talks to a solver directly.

To try another engine, write a class with these methods in engine/<name>.py, register it in
engine/__init__.py, and run benchmark.py against it before trusting its output.

Shared data shapes (plain dicts, chips in big blinds):

spot    {"positions": [oop, ip], "range_oop": str, "range_ip": str, "starting_pot": float,
         "effective_stack": float, "sizes": {"oop": [street x3], "ip": [street x3]},
         "max_raises": int, "add_allin": bool, optional "icm", "rake_pct", "rake_cap"}
         where a street is {"bet": "33,75", "raise": "60", "donk": ""} in % of pot.
board   3 to 5 cards, e.g. "AcKdJh".
result  {"solve": {"iterations", "exploit_pct", "seconds", "nodes", "target_pct"},
         "root": [{"combos", "eq", "ev"} for oop, ip],
         "nodes": [node, ...],  every decision on the starting street, breadth first, then
                                later streets for the runouts below
         "runouts": [{"cards": [turn, river], "all_lines": bool}]}
node    {"path": [action index or card, ...], e.g. [0, 0, "7h", 1], "street": 0 flop / 1 turn / 2 river,
         "board": "AcKdJh7h", "player": 0 or 1, "pot": float, "put": [oop, ip],
         "actions": [{"label", "kind", "amount"}],
         "hands": [{"combo", "reach", "eq", "ev", "strategy": [...], "evs": [...]}]}
"""
from abc import ABC, abstractmethod


class Engine(ABC):
    """A poker solver. Use as a context manager: it starts and stops whatever it needs."""

    name = "engine"

    def __enter__(self):
        self.start()
        return self

    def __exit__(self, *exc):
        self.stop()

    @abstractmethod
    def start(self):
        """Make the engine ready to solve."""

    @abstractmethod
    def stop(self):
        """Release whatever start() acquired."""

    @abstractmethod
    def version(self):
        """{"name", "version", "commit"} of the engine that will produce results."""

    @abstractmethod
    def tree_size(self, spot, board):
        """{"nodes", "arena_mb"} for this spot's tree, without solving it."""

    @abstractmethod
    def solve_postflop(self, spot, board, iterations, target_pct, runouts=(), random_runouts=0):
        """Solve from `board` and return a result dict (see module docstring).
        runouts: [[turn, river], ...] to extract on every line (river may be missing).
        random_runouts: how many extra runouts to sample, one line each, likelier lines more often;
        the sample must be the same every time for the same spot and board."""

    # Preflop: solve a game, then walk lines to the flop and export the two ranges.

    @abstractmethod
    def solve_preflop(self, config, iterations, target_gap):
        """Solve a preflop game. Returns {"iterations", "gap_bb", "stop_reason"}."""

    @abstractmethod
    def preflop_line(self, actions):
        """Follow action-label prefixes from the root of the solved game.
        Returns (path, last raiser's position, ["BTN Raise 2.5 38%", ...])."""

    @abstractmethod
    def export_flop(self, path):
        """Ranges and pot for the heads-up flop at `path`:
        {"oop_pos", "ip_pos", "range_oop", "range_ip", "pot_bb", "eff_stack_bb", optional "icm"}."""
