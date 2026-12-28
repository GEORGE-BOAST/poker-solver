"""Solver engines. Everything else in this repo gets its solver from make_engine()."""
from .base import Engine
from .gtopen import GTOpen

ENGINES = {"gtopen": GTOpen}


def make_engine(name, **options):
    """make_engine("gtopen", checkout="../GTOpen", port=3747)"""
    try:
        return ENGINES[name](**options)
    except KeyError:
        raise SystemExit(f"unknown engine '{name}'; have {', '.join(ENGINES)}")


def add_engine_args(parser, default_port):
    parser.add_argument("--engine", default="gtopen", choices=sorted(ENGINES))
    parser.add_argument("--gtopen", required=True, help="path to the built GTOpen checkout")
    parser.add_argument("--port", type=int, default=default_port)
    parser.add_argument("--threads", type=int, default=0, help="solver threads (0 = engine default)")


def engine_from_args(args, log_path=None):
    return make_engine(args.engine, checkout=args.gtopen, port=args.port, threads=args.threads, log_path=log_path)
