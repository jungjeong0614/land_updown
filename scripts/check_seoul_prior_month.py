"""Read-only Seoul prior-month reconciliation; no user records and no publication."""
import collections, datetime as dt, json, os, pathlib, urllib.parse
from concurrent.futures import ThreadPoolExecutor
from collect_molit import SEOUL, collect, months
from publish_molit import fingerprint
def main():
    ym=months(4)[-1]
    key=urllib.parse.unquote(os.environ["MOLIT_API_KEY"].strip())
    month=int(ym)
    old=collections.Counter()
    for path in pathlib.Path("data").glob("part-*.js"):
        text=path.read_text(encoding="utf-8")
        for row in json.loads(text[text.index("["):text.rindex("]")+1]):
            for t in row[5]:
                if t[0]//100==month:
                    old[(fingerprint("seoul",row),tuple(t[:4]))]+=1
    def fetch(entry):
        code,district=entry
        return collect(key,code,ym,district,"seoul")
    with ThreadPoolExecutor(max_workers=4) as pool:
        snapshots=list(pool.map(fetch,SEOUL.items()))
    current=collections.Counter()
    for snap in snapshots:
        for row in snap["rows"]:
            for t in row[5]:
                current[(fingerprint("seoul",row),tuple(t[:4]))]+=1
    new=current-old
    missing=old-current
    print(json.dumps({"month":ym,"districts":len(snapshots),"legacy":sum(old.values()),"api":sum(current.values()),"matched":sum((old&current).values()),"added":sum(new.values()),"removed":sum(missing.values()),"cancelled":sum(s["cancelled_count"] for s in snapshots)},ensure_ascii=False),flush=True)
    # Only public transaction differences; no inputs identifying an individual user.
    for (identity,trade),count in sorted(new.items()):
        print(json.dumps({"added_public_trade":identity,"trade":trade,"count":count},ensure_ascii=False),flush=True)
    for (identity,trade),count in sorted(missing.items()):
        print(json.dumps({"removed_public_trade":identity,"trade":trade,"count":count},ensure_ascii=False),flush=True)
if __name__=="__main__":
    main()
