"""Convert fully collected code/month snapshots into immutable city/month files.
This is staging only: output must NOT be the production data folder."""
import argparse, collections, hashlib, json, pathlib
from collect_molit import REGIONS

def encode(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",",":")).encode("utf-8")

def build(source, output):
    source,output=pathlib.Path(source),pathlib.Path(output)
    if output.resolve().is_relative_to((pathlib.Path(__file__).resolve().parents[1]/"data").resolve()):
        raise ValueError("Cannot overwrite live repository data")
    report=json.loads((source/"summary.json").read_text())
    if report.get("status")!="success" or report.get("mode")!="capital":
        raise ValueError("Full capital snapshot required")
    periods=sorted({m["contract_month"] for m in report["partitions"]})
    expected={(pr,code,ym) for pr,codes in REGIONS.items() for code in codes for ym in periods}
    actual={(m["province"],m["district_code"],m["contract_month"]) for m in report["partitions"]}
    if actual!=expected or len(actual)!=len(report["partitions"]) or len(periods)!=3:
        raise ValueError("Incomplete or duplicate coverage")
    grouped=collections.defaultdict(list)
    counts=collections.defaultdict(lambda:[0,0,0])
    latest=0
    for meta in report["partitions"]:
        pr,code,ym=meta["province"],meta["district_code"],meta["contract_month"]
        snap=json.loads((source/f"{code}-{ym}.json").read_text())
        if {k:v for k,v in snap.items() if k!="rows"}!=meta: raise ValueError("Snapshot metadata mismatch")
        city=REGIONS[pr][code].split(" ")[0]
        key=(pr,city,ym)
        if sum(len(r[5]) for r in snap["rows"])!=snap["active_count"]:raise ValueError("Active count mismatch")
        for row in snap["rows"]:
            if row[0].split(" ")[0]!=city or any(str(t[0])[:6]!=ym for t in row[5]):raise ValueError("Invalid row partition")
            for t in row[5]:latest=max(latest,t[0])
            grouped[key].append(row)
        counts[key][0]+=snap["source_count"];counts[key][1]+=snap["active_count"];counts[key][2]+=snap["cancelled_count"]
    output.mkdir(parents=True,exist_ok=True)
    entries=[]
    for (pr,city,ym),(total,active,cancelled) in sorted(counts.items()):
        rows=grouped[(pr,city,ym)]
        payload=encode(rows)
        digest=hashlib.sha256(payload).hexdigest()
        name=f"{pr}-{ym}-{digest[:24]}.json"
        (output/name).write_bytes(payload)
        entries.append({"province":pr,"city":city,"month":int(ym),"path":"data/live/"+name,"sha256":digest,"trades":active,"source_count":total,"cancelled":cancelled})
    manifest={"schema":1,"source":"MOLIT","status":"staged","collected_at":report["collected_at"],"latest_contract":latest,"partitions":entries}
    (output/"manifest.json").write_bytes(encode(manifest))
    print(f"Validated {len(entries)} city/month partitions, {sum(x['trades'] for x in entries)} active trades. Staging only.")
if __name__=="__main__":
    ap=argparse.ArgumentParser();ap.add_argument("--input",required=True);ap.add_argument("--output",required=True)
    args=ap.parse_args();build(args.input,args.output)
