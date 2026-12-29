"""MOLIT apartment trades: verified month snapshots, never mutate live data."""
import argparse
import collections
import datetime as dt
import json
import os
import pathlib
import hashlib
import http.client
import random
import re
import sys
import time
import urllib.request
import urllib.parse
import urllib.error
import xml.etree.ElementTree as ET
from zoneinfo import ZoneInfo

ENDPOINT = "https://apis.data.go.kr/1613000/RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade"
SEOUL = dict(zip(
    ["11110","11140","11170","11200","11215","11230","11260","11290","11305","11320","11350","11380","11410","11440","11470","11500","11530","11545","11560","11590","11620","11650","11680","11710","11740"],
    ["종로구","중구","용산구","성동구","광진구","동대문구","중랑구","성북구","강북구","도봉구","노원구","은평구","서대문구","마포구","양천구","강서구","구로구","금천구","영등포구","동작구","관악구","서초구","강남구","송파구","강동구"]))
# Current 5-digit codes. Keep the same display city/district keys as the existing loader.
GYEONGGI = {
 "41111":"수원시 장안구","41113":"수원시 권선구","41115":"수원시 팔달구","41117":"수원시 영통구",
 "41131":"성남시 수정구","41133":"성남시 중원구","41135":"성남시 분당구","41150":"의정부시",
 "41171":"안양시 만안구","41173":"안양시 동안구","41192":"부천시 원미구","41194":"부천시 소사구","41196":"부천시 오정구",
 "41210":"광명시","41220":"평택시","41250":"동두천시","41271":"안산시 상록구","41273":"안산시 단원구",
 "41281":"고양시 덕양구","41285":"고양시 일산동구","41287":"고양시 일산서구","41290":"과천시",
 "41310":"구리시","41360":"남양주시","41370":"오산시","41390":"시흥시","41410":"군포시",
 "41430":"의왕시","41450":"하남시","41461":"용인시 처인구","41463":"용인시 기흥구","41465":"용인시 수지구",
 "41480":"파주시","41500":"이천시","41550":"안성시","41570":"김포시",
 "41591":"화성시 만세구","41593":"화성시 효행구","41595":"화성시 병점구","41597":"화성시 동탄구",
 "41610":"광주시","41630":"양주시","41650":"포천시","41670":"여주시","41800":"연천군","41820":"가평군","41830":"양평군"}
INCHEON = {"28125":"제물포구","28155":"영종구","28177":"미추홀구","28185":"연수구","28200":"남동구","28237":"부평구","28245":"계양구","28275":"서해구","28290":"검단구","28710":"강화군","28720":"옹진군"}
REGIONS={"seoul":SEOUL,"gyeonggi":GYEONGGI,"incheon":INCHEON}
PAGE_SIZE = 1000
RETRY_DELAYS = (10, 30, 60, 120)
MAX_ATTEMPTS = len(RETRY_DELAYS) + 1
REQUEST_PAUSE = .75
KST = ZoneInfo("Asia/Seoul")
CHECKPOINT_MAX_AGE = dt.timedelta(hours=6)

class ApiError(ValueError):
    def __init__(self, code):
        self.code = code if code and code.isdigit() else "unknown"
        super().__init__("API response code " + self.code)

class CollectError(RuntimeError):
    def __init__(self, kind):
        self.kind = kind
        super().__init__(kind)

def utcnow():
    return dt.datetime.now(dt.timezone.utc)

def atomic_json(path, obj):
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    tmp.replace(path)

def error_kind(err):
    if isinstance(err, CollectError):
        return err.kind
    if isinstance(err, urllib.error.HTTPError):
        if err.code == 429:
            return "rate_limit"
        if err.code in (401, 403):
            return "auth"
        return "connection" if err.code >= 500 or err.code == 408 else "api_response"
    if isinstance(err, ApiError):
        if err.code == "22":
            return "rate_limit"
        if err.code in ("20", "30", "31", "32"):
            return "auth"
        return "api_response"
    if isinstance(err, (OSError, urllib.error.URLError, http.client.HTTPException, ET.ParseError)):
        return "connection"
    return "validation"

def error_detail(err):
    """Only log error types/codes, never request URLs or exception messages."""
    if isinstance(err, urllib.error.HTTPError):
        return f"HTTP_{err.code}"
    if isinstance(err, ApiError):
        return f"API_{err.code}"
    if isinstance(err, urllib.error.URLError):
        return f"URLError/{type(err.reason).__name__}"
    return type(err).__name__

def time_left(deadline):
    return float("inf") if deadline is None else deadline - time.monotonic()

def months(n, now=None):
    today = now or dt.datetime.now(ZoneInfo("Asia/Seoul")).date()
    idx = today.year * 12 + today.month - 1
    return [f"{(idx-i)//12:04d}{(idx-i)%12+1:02d}" for i in range(n)]

def parse_page(xml):
    root = ET.fromstring(xml)
    result = root.findtext("./header/resultCode")
    if result is None:
        result = root.findtext(".//returnReasonCode")
    if result not in ("00", "000", "0"):
        # Never print response bodies or URL (could contain credential).
        raise ApiError(result)
    body = root.find("body")
    if body is None:
        raise ValueError("API body missing")
    total = int(body.findtext("totalCount", "-1"))
    if total < 0:
        raise ValueError("invalid totalCount")
    items = [{c.tag: (c.text or "").strip() for c in item} for item in body.findall("./items/item")]
    return total, items

def normalize(item, code, ym, district):
    if item.get("sggCd") and item["sggCd"] != code:
        raise ValueError("district mismatch")
    date = dt.date(int(item["dealYear"]), int(item["dealMonth"]), int(item["dealDay"]))
    if date.strftime("%Y%m") != ym:
        raise ValueError("contract month mismatch")
    cancel_type = item.get("cdealType", "").strip()
    cancel_day = item.get("cdealDay", "").strip()
    if "cdealType" not in item and "cdealDay" not in item:
        raise ValueError("cancellation fields missing; verify API contract")
    if cancel_type not in ("", "-", "N", "0") or cancel_day not in ("", "-"):
        return None
    kind = item.get("dealingGbn", "")
    if kind not in ("중개거래", "직거래"):
        raise ValueError("unknown transaction type")
    name, dong, lot = (item[k].strip() for k in ("aptNm", "umdNm", "jibun"))
    if not name or not dong or not lot:
        raise ValueError("missing apartment identity")
    area = int(float(item["excluUseAr"]))
    amount = int(item["dealAmount"].replace(",", "").replace(" ", ""))
    floor = int(item["floor"])
    if area <= 0 or amount <= 0:
        raise ValueError("invalid price or area")
    return (district, dong, name, area, lot), [int(date.strftime("%Y%m%d")), amount, floor, int(kind == "중개거래")]

def fetch_page(key, code, ym, page, deadline=None):
    query = urllib.parse.urlencode({"serviceKey": key, "LAWD_CD":code,"DEAL_YMD":ym,"pageNo":page,"numOfRows":PAGE_SIZE})
    for attempt in range(MAX_ATTEMPTS):
        remaining = time_left(deadline)
        if remaining < 2:
            raise CollectError("deadline")
        try:
            with urllib.request.urlopen(ENDPOINT+"?"+query, timeout=min(30, remaining)) as response:
                result = parse_page(response.read())
            # Pace every successful page, including page 1 before page 2.
            time.sleep(REQUEST_PAUSE)
            return result
        except Exception as err:
            kind = error_kind(err)
            detail = error_detail(err)
            # Stop immediately on credential/quota errors. Never print request URLs.
            if kind != "connection" or attempt == MAX_ATTEMPTS - 1:
                print(f"Request stopped: {code}/{ym}, page {page}, {kind} ({detail})", flush=True)
                raise CollectError(kind) from None
            delay = RETRY_DELAYS[attempt] + random.uniform(0, 1)
            if time_left(deadline) <= delay + 2:
                print(f"Retry budget exhausted: {code}/{ym}, page {page}, {kind} ({detail})", flush=True)
                raise CollectError("deadline") from None
            print(f"Retry {attempt+1}/{MAX_ATTEMPTS-1}: {code}/{ym}, page {page}, {kind} ({detail}), wait {delay:.1f}s", flush=True)
            time.sleep(delay)

def collect(key, code, ym, district, province="seoul", deadline=None):
    total, first = fetch_page(key, code, ym, 1, deadline)
    items = list(first)
    page = 1
    while len(items) < total:
        page += 1
        reported, batch = fetch_page(key, code, ym, page, deadline)
        if reported != total or not batch:
            raise ValueError("pagination count changed or page empty")
        items.extend(batch)
        if len(items) > total:
            raise ValueError("pagination overflow")
    if len(items) != total:
        raise ValueError("incomplete API snapshot")
    groups = collections.defaultdict(list)
    cancelled = 0
    for item in items:
        record = normalize(item, code, ym, district)
        if record is None:
            cancelled += 1
            continue
        ident, tx = record
        groups[ident].append(tx)
    # Do not deduplicate identical projected rows: two real homes can sell at
    # the same price/date/floor. Snapshot replacement prevents re-import duplicates.
    rows = [[*ident, sorted(tx)] for ident,tx in sorted(groups.items())]
    kept = sum(len(r[5]) for r in rows)
    if kept + cancelled != total:
        raise ValueError("snapshot reconciliation failed")
    return {"schema":1,"province":province,"district_code":code,"district":district,"contract_month":ym,
            "source_count":total,"active_count":kept,"cancelled_count":cancelled,"rows":rows}

def checkpoint_snapshot(output, entry, target, current):
    pr, code, district, ym = target
    try:
        stamp = dt.datetime.fromisoformat(entry["at"])
        # Never reuse data from a different Korean day or before today's cutoff.
        stamp_kst = stamp.astimezone(KST)
        current_kst = current.astimezone(KST)
        if stamp_kst.date() != current_kst.date() or stamp_kst.hour < 6 or not dt.timedelta(0) <= current-stamp <= CHECKPOINT_MAX_AGE:
            return None
        raw = (output/f"{code}-{ym}.json").read_bytes()
        if hashlib.sha256(raw).hexdigest() != entry["sha256"]:
            return None
        s = json.loads(raw)
        if (s["schema"],s["province"],s["district_code"],s["district"],s["contract_month"]) != (1,pr,code,district,ym):
            return None
        counts = [s[k] for k in ("source_count","active_count","cancelled_count")]
        if not all(type(n) is int and n >= 0 for n in counts) or counts[0] != counts[1]+counts[2]:
            return None
        if sum(len(r[5]) for r in s["rows"]) != counts[1] or any(r[0] != district or str(t[0])[:6] != ym for r in s["rows"] for t in r[5]):
            return None
        return s
    except (OSError, ValueError, KeyError, TypeError, IndexError):
        return None

def historical_samples(targets):
    # Compare individual cached districts, never weaken the publisher's independent checks.
    from publish_molit import legacy_rows, fingerprint
    wanted = {(pr, district, int(ym)) for pr, _, district, ym in targets}
    samples = collections.defaultdict(collections.Counter)
    for pr, row in legacy_rows(pathlib.Path(__file__).resolve().parents[1]):
        district = row[0].strip()
        for tx in row[5]:
            key = (pr, district, int(tx[0]) // 100)
            if key in wanted:
                samples[key][(fingerprint(pr, row), tuple(tx[:4]))] += 1
    return samples

def reusable_snapshot(snapshot, baseline):
    from publish_molit import fingerprint
    total = sum(baseline.values())
    if total < 20:
        return True
    actual = collections.Counter(
        (fingerprint(snapshot["province"], row), tuple(tx[:4]))
        for row in snapshot["rows"] for tx in row[5]
    )
    overlap = sum((baseline & actual).values())
    if overlap >= total * .65:
        return True
    # Counts only. Never log raw rows or personal information.
    def project(data, omit):
        result = collections.Counter()
        for (ident, tx), n in data.items():
            result[tuple(v for i, v in enumerate(ident + tx) if i != omit)] += n
        return result
    fields = ["province", "city", "dong", "name", "area", "lot", "date", "price", "floor", "broker"]
    stats = {k:sum((project(baseline, i) & project(actual, i)).values()) for i,k in enumerate(fields)}
    print("Historical match diagnostic", overlap, total, stats, flush=True)
    return False

def collect_targets(key, output, targets, mode, resume=False, budget=32*60):
    output.mkdir(parents=True, exist_ok=True)
    (output/"summary.json").unlink(missing_ok=True)
    checkpoint_path = output/"checkpoint.json"
    day = utcnow().astimezone(KST).date().isoformat()
    entries = {}
    if resume:
        try:
            old = json.loads(checkpoint_path.read_text())
            if old.get("schema")==1 and old.get("day")==day and old.get("mode")==mode and isinstance(old.get("entries"),dict):
                entries = old["entries"]
        except (OSError, ValueError, AttributeError):
            pass
    deadline = time.monotonic()+budget
    complete = {}
    resumed = set()
    failures = {}
    def progress(state, kind=None):
        atomic_json(output/"progress.json", {"schema":1,"state":state,"total":len(targets),"completed":len(complete),"failed":len(failures),"reason":kind, "at":utcnow().isoformat()})
    pending = []
    samples = historical_samples(targets) if entries else {}
    for target in targets:
        pr, code, district, ym = target
        name = f"{code}-{ym}"
        s = checkpoint_snapshot(output,entries.get(name,{}),target,utcnow()) if resume else None
        if s is not None and not reusable_snapshot(s, samples.get((pr, district, int(ym)), collections.Counter())):
            print(f"Recollecting {code}/{ym}: checkpoint does not match historical contracts", flush=True)
            s = None
        if s is not None:
            complete[target] = s
            resumed.add(target)
        else:
            entries.pop(name,None)
            pending.append(target)
    atomic_json(checkpoint_path,{"schema":1,"day":day,"mode":mode,"entries":entries})
    progress("running")
    print(f"Resume: {len(complete)}/{len(targets)} verified same-day partitions",flush=True)
    for pass_no in range(2):
        consecutive = 0
        for target in pending:
            pr, code, district, ym = target
            try:
                if time_left(deadline) < 2: raise CollectError("deadline")
                if utcnow().astimezone(KST).date().isoformat() != day: raise CollectError("day_changed")
                s = collect(key,code,ym,district,pr,deadline)
                if mode=="smoke" and s["source_count"]==0: raise CollectError("validation")
                name = f"{code}-{ym}"
                path = output/(name+".json")
                atomic_json(path,s)
                entries[name] = {"at":utcnow().isoformat(),"sha256":hashlib.sha256(path.read_bytes()).hexdigest()}
                atomic_json(checkpoint_path,{"schema":1,"day":day,"mode":mode,"entries":entries})
                complete[target] = s
                failures.pop(target,None)
                consecutive=0
                progress("running")
                print(json.dumps({k:v for k,v in s.items() if k!="rows"},ensure_ascii=False),flush=True)
            except Exception as err:
                kind=error_kind(err)
                failures[target]=kind
                consecutive+=1
                progress("running",kind)
                print(f"Partition incomplete: {code}/{ym}: {kind}",flush=True)
                # A widespread outage or exhausted quota must not flood the source.
                if kind in ("auth","rate_limit","deadline","day_changed") or consecutive>=3:
                    progress("failed",kind)
                    raise CollectError(kind) from None
        pending = [t for t in targets if t not in complete]
        if not pending:
            break
    if len(complete)!=len(targets):
        kind=next(iter(failures.values()),"validation")
        progress("failed",kind)
        raise CollectError(kind)
    if utcnow().astimezone(KST).date().isoformat()!=day:
        progress("failed","day_changed")
        raise CollectError("day_changed")
    # Recheck age at publication: a long-running recovery may have crossed TTL.
    if resume and any(checkpoint_snapshot(output,entries[f"{t[1]}-{t[3]}"],t,utcnow()) is None for t in resumed):
        progress("failed","expired_checkpoint")
        raise CollectError("expired_checkpoint")
    summary=[{k:v for k,v in complete[t].items() if k!="rows"} for t in targets]
    atomic_json(output/"summary.json",{"status":"success","mode":mode,"collected_at":utcnow().isoformat(),"partitions":summary})
    progress("collected")
    print(f"Validated {len(summary)} partitions; live data unchanged.",flush=True)

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--smoke",action="store_true")
    ap.add_argument("--capital",action="store_true",help="Collect all three provinces into staging")
    ap.add_argument("--months",type=int,default=3,choices=range(1,13))
    ap.add_argument("--output",default="staging/molit")
    ap.add_argument("--resume",action="store_true",help="Reuse verified same-day partitions only")
    ap.add_argument("--budget-seconds",type=int,default=32*60)
    args=ap.parse_args()
    key=os.environ.get("MOLIT_API_KEY","").strip()
    if not key:
        raise SystemExit("MOLIT_API_KEY missing")
    # Supports either decoding or percent-encoded key without double encoding.
    key=urllib.parse.unquote(key)
    output=pathlib.Path(args.output)
    output.mkdir(parents=True,exist_ok=True)
    targets=[("seoul","11110","종로구")] if args.smoke else [(pr,code,city) for pr,codes in (REGIONS if args.capital else {"seoul":SEOUL}).items() for code,city in codes.items()]
    periods=months(2)[1:] if args.smoke else months(args.months)
    if args.capital and min(periods)<"202607":
        raise ValueError("Historical administrative code coverage before July 2026 needs separate validation")
    mode="smoke" if args.smoke else ("capital" if args.capital else "seoul")
    if args.resume and (not args.capital or args.smoke):
        raise ValueError("Checkpoint reuse is only supported for capital collection")
    if args.budget_seconds<1 or args.budget_seconds>35*60:
        raise ValueError("Invalid collection budget")
    collect_targets(key,output,[(pr,code,district,ym) for ym in periods for pr,code,district in targets],mode,args.resume,args.budget_seconds)

if __name__=="__main__":
    try:
        main()
    except Exception as e:
        print("Collection failed: "+str(e),file=sys.stderr)
        sys.exit(1)

