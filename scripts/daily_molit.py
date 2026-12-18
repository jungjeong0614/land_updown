"""Create an immutable public change report from two verified snapshots, no API calls."""
from collections import Counter, defaultdict
from datetime import datetime, timezone, timedelta
import hashlib
import json

KST = timezone(timedelta(hours=9))
def day(value):
    return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(KST).date().isoformat()

def key(f):
    return f["province"], f["city"], f["month"]

def read_rows(dest, f):
    payload = (dest / f["path"]).read_bytes()
    if hashlib.sha256(payload).hexdigest() != f["sha256"]:
        raise ValueError("Unverified daily report input")
    return json.loads(payload)

def trades(pr, rows):
    return Counter((pr, r[0], r[1], r[2], int(r[3]), r[4], *t[:4])
                   for r in rows for t in r[5])

def build_report(dest, previous, current):
    """Only compare overlapping partitions; no baseline means unavailable, not zero."""
    if not previous:
        return None
    old = {key(f): f for f in previous["partitions"]}
    new = {key(f): f for f in current["partitions"]}
    added, removed = Counter(), Counter()
    history = defaultdict(list)
    for k, f in old.items():
        rows = read_rows(dest, f)
        for r in rows:
            history[(k[0], r[0], r[1], r[2], int(r[3]), r[4])].extend(
                (t[0], t[1]) for t in r[5] if t[3])
        if k not in new or new[k]["sha256"] == f["sha256"]:
            continue
        before, after = trades(k[0], rows), trades(k[0], read_rows(dest, new[k]))
        added.update(after - before)
        removed.update(before - after)
    # A changed record can be a correction, not a new contract. Expose raw changes,
    # and classify price extremes only against strictly earlier brokerage contracts.
    result = []
    for t, count in sorted(added.items(), key=lambda x: (-x[0][6], -x[0][7], str(x[0]))):
        prices = [price for date, price in history[t[:6]] if date < t[6]]
        kind = ("high" if t[7] > max(prices) else "low" if t[7] < min(prices) else "") if t[9] and prices else ""
        result.append([*t, count, kind])
    return {"schema": 1, "source": "MOLIT", "date":day(current["collected_at"]),
            "collected_at":current["collected_at"], "previous_collected_at":previous["collected_at"],
            "latest_contract":current["latest_contract"], "compared_partitions":len(old.keys() & new.keys()),
            "uncompared_partitions":len(new.keys()-old.keys()), "removed_records":sum(removed.values()),
            "rows":result}

def publish_report(dest, previous, current):
    refs = list((previous or {}).get("daily_reports", []))
    report = build_report(dest, previous, current)
    if report is None:
        return refs
    payload = json.dumps(report, ensure_ascii=False, separators=(",", ":")).encode()
    if len(payload) > 3_500_000:
        raise ValueError("Daily report exceeds public API size limit")
    digest = hashlib.sha256(payload).hexdigest()
    name = "daily-" + digest[:24] + ".json"
    path = dest / "data/live" / name
    if path.exists() and path.read_bytes() != payload:
        raise ValueError("Daily report immutable collision")
    path.write_bytes(payload)
    ref = {"date":report["date"], "collected_at":report["collected_at"], "path":"data/live/"+name,"sha256":digest}
    return ([ref] + [r for r in refs if r.get("date") != ref["date"]])[:14]
