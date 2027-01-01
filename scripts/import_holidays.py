"""Rebuild the pinned Cabinet Office snapshot. Run from any working directory."""
import argparse
import csv
import hashlib
import json
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "data/syukujitsu.csv"
OUTPUT = ROOT / "src/holidays/official.json"
DIGEST = "cec37a743c96995cdb9cb52b685c9003634682a9b0e1a640a6b9b96881fe964a"
DAY = timedelta(days=1)


def read_source():
    if hashlib.sha256(SOURCE.read_bytes()).hexdigest() != DIGEST:
        raise ValueError("Source differs from the reviewed snapshot")
    holidays = {}
    with SOURCE.open(encoding="cp932", newline="") as file:
        rows = csv.reader(file, strict=True)
        if next(rows) != ["国民の祝日・休日月日", "国民の祝日・休日名称"]:
            raise ValueError("Unexpected CSV header")
        for raw_date, name in rows:
            day = date(*map(int, raw_date.split("/")))
            if day in holidays or not name:
                raise ValueError(f"Duplicate date or empty name: {day}")
            holidays[day] = name
    return holidays


def classify_days(rows):
    # The four imperial ceremonies before 2019 also have their own laws.
    specials = {"結婚の儀", "大喪の礼", "即位礼正殿の儀", "休日（祝日扱い）"}
    named = {day for day, name in rows.items() if name != "休日"}
    substitutes = set()
    for day in named:
        if day >= date(1973, 4, 12) and day.isoweekday() == 7:
            target = day + DAY
            while day.year >= 2007 and target in named:
                target += DAY
            if target not in named:
                substitutes.add(target)
    citizens = {
        day + DAY for day in named
        if day >= date(1985, 12, 27) and day + 2 * DAY in named
        and day + DAY not in named
        and (day.year >= 2007 or (day + DAY).isoweekday() != 7)
    }
    if substitutes | citizens != rows.keys() - named:
        raise ValueError("Derived legal holidays disagree with the Cabinet Office CSV")
    for day, name in sorted(rows.items()):
        if day in substitutes:
            kind = "substitute"
        elif day in citizens:
            kind = "citizens"
        elif name in specials:
            kind = "special"
        else:
            kind = "national"
        yield day.isoformat(), [name, kind]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="verify without writing")
    args = parser.parse_args()
    records = dict(classify_days(read_source()))
    # Keep each date on one line for reviewing future revisions.
    lines = [f'  "{day}": {json.dumps(row, ensure_ascii=False)}' for day, row in records.items()]
    content = ("{\n" + ",\n".join(lines) + "\n}\n").encode("utf-8")
    if args.check:
        if content != OUTPUT.read_bytes():
            raise SystemExit("official.json differs from the reviewed source conversion")
    else:
        OUTPUT.write_bytes(content)
    print(f"{len(records)} published rows -> {OUTPUT.name}")
