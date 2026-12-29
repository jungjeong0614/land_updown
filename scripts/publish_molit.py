"""Validate and publish immutable MOLIT partitions to a separate public-data checkout.

Never change the source or legacy dataset. Match unique existing apartment identities
to keep saved apartments and historical comparisons continuous. Reject suspicious
coverage or ambiguous matches rather than publish a partial snapshot.
"""
import argparse
import base64
import collections
import gzip
import hashlib
import json
import pathlib
import re
from build_molit_overlay import build, encode
from collect_molit import REGIONS
from daily_molit import publish_report

def norm(s):
    return re.sub(r"\s+", "", str(s)).casefold()

def lot(s):
    return re.sub(r"\d+",lambda m:str(int(m[0])),norm(s))

def identity(r):
    return (r[0].strip(),r[1].strip(),r[2].strip(),int(r[3]),r[4].strip())

def fingerprint(pr,r,short=False):
    g,d,n,a,j=identity(r)
    # City is stable across Hwaseong's subdistrict reform. Only try the
    # last legal-dong token when the exact unique identity cannot be matched.
    dong=d.split()[-1] if short else d
    return (pr,g.split()[0],norm(dong),norm(n),a,lot(j))

def legacy_rows(root):
    loader=(root/"data-loader.js").read_text(encoding="utf-8")
    manifest=json.loads(re.search(r"const manifest=(\{.*?\});",loader,re.S).group(1))
    for p in sorted((root/"data").glob("part-*.js"))+sorted((root/"data").glob("2024-*.js")):
        text=p.read_text(encoding="utf-8")
        for r in json.loads(text[text.index("["):text.rindex("]")+1]):yield "seoul",r
    for pr,years in manifest.items():
        for year,cities in years.items():
            for f in cities.values():
                data=gzip.decompress(base64.b64decode((root/f["path"]).read_bytes()))
                for r in json.loads(data):yield pr,r

def pkey(f):
    return (f["province"],f["city"],f["month"])

def confirmed_name_changes(previous, rows):
    """Resolve a unique label change only for an identical complete trade multiset."""
    prior = collections.defaultdict(collections.Counter)
    incoming = collections.defaultdict(collections.Counter)
    for (ident, trade), count in previous.items():
        prior[ident][trade] += count
    for row in rows:
        incoming[identity(row)].update(tuple(t[:4]) for t in row[5])
    def groups(items):
        result = collections.defaultdict(list)
        for ident, trades in items.items():
            district, dong, name, area, jibun = ident
            if not jibun or not name or len(trades) < 5:
                continue
            result[(district, dong, area, jibun, tuple(sorted(trades.items())))].append(ident)
        return result
    old, new = groups(prior), groups(incoming)
    changes = {}
    for key, ids in new.items():
        if len(ids) != 1 or len(old.get(key, ())) != 1:
            continue
        before, after = old[key][0], ids[0]
        if after not in prior and before not in incoming:
            changes[after] = before
    return changes

def publish(root,source,dest,work):
    root,source,dest,work=map(pathlib.Path,(root,source,dest,work))
    if dest.resolve().is_relative_to(root.resolve()):
        raise ValueError("Data publishing checkout must be separate from source repository")
    build(source,work)
    stage=json.loads((work/"manifest.json").read_bytes())
    periods={f["month"] for f in stage["partitions"]}
    coverage={(f["province"],f["city"],f["month"]) for f in stage["partitions"]}
    exact=collections.defaultdict(set)
    shortened=collections.defaultdict(set)
    previous=collections.defaultdict(collections.Counter)
    legacy_count=collections.Counter()
    legacy_keyset=collections.defaultdict(set)
    for pr,r in legacy_rows(root):
        ident=identity(r)
        exact[fingerprint(pr,r)].add(ident)
        shortened[fingerprint(pr,r,True)].add(ident)
        city=ident[0].split()[0]
        for t in r[5]:
            month=int(t[0])//100
            if month not in periods:continue
            pk=(pr,city,month)
            legacy_count[pk]+=1
            legacy_keyset[pk].add(ident)
            previous[pk][(ident,tuple(t[:4]))]+=1
    missing=set(legacy_count)-coverage
    if missing:
        raise ValueError("Staged dataset omits a legacy city/month: "+str(sorted(missing)))
    output=dest/"data/live"
    output.mkdir(parents=True,exist_ok=True)
    old={}
    old_manifest=None
    manifest_path=output/"manifest.json"
    if manifest_path.exists():
        old_manifest=json.loads(manifest_path.read_bytes())
        if old_manifest.get("status")!="published":raise ValueError("Existing manifest invalid")
        old={pkey(f):f for f in old_manifest["partitions"]}
        if stage["collected_at"]<=old_manifest["collected_at"]:raise ValueError("Refusing older snapshot")
    # Include prior live identities to keep new builds consistent across days.
    for f in old.values():
        payload=(dest/f["path"]).read_bytes()
        if hashlib.sha256(payload).hexdigest()!=f["sha256"]:raise ValueError("Prior live hash mismatch")
        for r in json.loads(payload):
            exact[fingerprint(f["province"],r)].add(identity(r))
            shortened[fingerprint(f["province"],r,True)].add(identity(r))
    next_entries=dict(old)
    metrics=collections.Counter()
    for f in stage["partitions"]:
        pr,city,month=pkey(f)
        pk=(pr,city,month)
        rows=json.loads((work/pathlib.Path(f["path"]).name).read_bytes())
        grouped=collections.defaultdict(list)
        renames=confirmed_name_changes(previous[pk],rows)
        if renames:
            print("Confirmed label-only changes",pk,len(renames),flush=True)
        for r in rows:
            ident=identity(r)
            candidates=exact.get(fingerprint(pr,r),set())
            if len(candidates)!=1 and ident not in candidates:
                short=shortened.get(fingerprint(pr,r,True),set())
                if len(short)==1:candidates=short
            if ident in renames and not candidates:
                canonical=renames[ident]
                metrics["label_only_trades"]+=len(r[5])
            elif ident in candidates:canonical=ident
            elif len(candidates)==1:canonical=next(iter(candidates))
            elif len(candidates)>1:
                raise ValueError("Ambiguous existing apartment identity in "+str(pk))
            else:canonical=ident
            if canonical[0].split()[0]!=city:raise ValueError("City identity mismatch")
            grouped[canonical].extend(r[5])
            metrics["matched_trades" if candidates else "new_identity_trades"]+=len(r[5])
        merged=[[*ident,sorted(tx)] for ident,tx in sorted(grouped.items())]
        count=sum(len(r[5]) for r in merged)
        if count!=f["trades"]:raise ValueError("Normalization lost trades")
        old_count=legacy_count[pk]
        # Mature periods should not lose a large share of previously seen
        # contracts. Current partial month is checked too, if enough old data.
        old_live_count=old.get(pk,{}).get("trades",0)
        reference=max(old_count,old_live_count)
        if reference>=20 and count<reference*.75:
            raise ValueError(f"Unexpected trade count decline {pk}: {reference} -> {count}")
        # Reconcile actual contract day, price, floor and brokerage flag against
        # baseline multiset. Do not collapse legitimate equal-looking contracts.
        current=collections.Counter((identity(r),tuple(t[:4])) for r in merged for t in r[5])
        overlap=sum((previous[pk]&current).values())
        metrics["legacy_trades"]+=old_count
        metrics["legacy_overlap"]+=overlap
        if old_count>=20 and overlap<old_count*.65:
            raise ValueError(f"Insufficient historical transaction match {pk}: {overlap}/{old_count}")
        payload=encode(merged)
        digest=hashlib.sha256(payload).hexdigest()
        name=f"{pr}-{month}-{digest[:24]}.json"
        path=output/name
        if path.exists() and path.read_bytes()!=payload:raise ValueError("Immutable file collision")
        path.write_bytes(payload)
        next_entries[pk]={**f,"path":"data/live/"+name,"sha256":digest}
    if metrics["legacy_trades"] and metrics["legacy_overlap"]<metrics["legacy_trades"]*.85:
        raise ValueError("Global historical transaction reconciliation below 85%")
    latest=max((max((t[0] for r in json.loads((dest/f["path"]).read_bytes()) for t in r[5]),default=0) for f in next_entries.values()),default=0)
    if not latest:raise ValueError("No validated transactions")
    published={**stage,"status":"published","latest_contract":latest,"partitions":[next_entries[k] for k in sorted(next_entries)],"validation":dict(metrics)}
    # Derived report failure must not block the verified core data publication.
    try:
        published["daily_reports"]=publish_report(dest,old_manifest,published)
    except Exception as exc:
        print("::warning::Daily report unavailable: "+str(exc),flush=True)
        published["daily_reports"]=(old_manifest or {}).get("daily_reports",[])
    manifest_path.write_bytes(encode(published))
    print(json.dumps({"status":"validated","latest_contract":latest,"partitions":len(next_entries),"trades":sum(f["trades"] for f in next_entries.values()),**metrics},ensure_ascii=False),flush=True)
    # Keep old immutable files in Git history; retain those referenced by this
    # manifest. Old manifest clients may still need old files, so do not delete.
    return published

if __name__=="__main__":
    ap=argparse.ArgumentParser()
    for p in ("root","input","destination","work"):ap.add_argument("--"+p,required=True)
    a=ap.parse_args()
    publish(a.root,a.input,a.destination,a.work)

