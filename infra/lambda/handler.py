"""Read-only data API for the hosted app: the same /api/library, /api/record and /api/preflop the local
server offers, read from the bucket the solver machines write to. Sign-in is checked by
API Gateway before this runs."""
import base64
import json
import os
import re
import time

import boto3
from botocore.exceptions import ClientError

s3 = boto3.client("s3")
BUCKET = os.environ["BUCKET"]
SAFE = re.compile(r"^[A-Za-z0-9_]+$")
_library = {"at": 0.0, "body": "[]"}


def reply(status, body, **headers):
    return {"statusCode": status, "headers": {"content-type": "application/json", **headers}, "body": body}


def library():
    if time.time() - _library["at"] > 60:
        spots = json.loads(s3.get_object(Bucket=BUCKET, Key="library/spots.json")["Body"].read())["spots"]
        boards = {}
        for page in s3.get_paginator("list_objects_v2").paginate(Bucket=BUCKET, Prefix="solved/"):
            for obj in page.get("Contents", []):
                parts = obj["Key"].split("/")
                if len(parts) == 3 and parts[2].endswith(".json.gz"):
                    boards.setdefault(parts[1], []).append(parts[2][: -len(".json.gz")])
        out = [
            {"id": s["id"], "name": s["name"], "format": s["format"], "positions": s["positions"],
             "icm": bool(s.get("icm")), "boards": sorted(boards[s["id"]])}
            for s in spots
            if boards.get(s["id"])
        ]
        _library.update(at=time.time(), body=json.dumps(out))
    return reply(200, _library["body"], **{"cache-control": "private, max-age=60"})


def gzipped(key):
    try:
        data = s3.get_object(Bucket=BUCKET, Key=key)["Body"].read()
    except ClientError:
        return reply(404, '{"error":"not solved"}')
    # Stored gzipped; passed through as it is.
    out = reply(200, base64.b64encode(data).decode(), **{"content-encoding": "gzip", "cache-control": "private, max-age=300"})
    out["isBase64Encoded"] = True
    return out


def record(query):
    spot, board = query.get("spot", ""), query.get("board", "")
    if not (SAFE.match(spot) and SAFE.match(board)):
        return reply(404, '{"error":"not solved"}')
    return gzipped(f"solved/{spot}/{board}.json.gz")


def preflop(query):
    game = query.get("game", "")
    if not game:  # the list of games
        try:
            games = json.loads(s3.get_object(Bucket=BUCKET, Key="preflop/index.json")["Body"].read())["games"]
        except ClientError:
            games = []
        return reply(200, json.dumps(games), **{"cache-control": "private, max-age=60"})
    if not SAFE.match(game):
        return reply(404, '{"error":"not solved"}')
    return gzipped(f"preflop/{game}.json.gz")


def handler(event, context):
    path = event.get("rawPath", "")
    if path == "/api/library":
        return library()
    if path == "/api/record":
        return record(event.get("queryStringParameters") or {})
    if path == "/api/preflop":
        return preflop(event.get("queryStringParameters") or {})
    return reply(404, '{"error":"not found"}')
