"""MOLIT apartment trades: verified month snapshots, never mutate live data."""
import argparse
import collections
import datetime as dt
import json
import os
import pathlib
import re
import sys
import time
import urllib.request
import urllib.parse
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
        raise ValueError("API response code " + (result if result and result.isdigit() else "unknown"))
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

def fetch_page(key, code, ym, page):
    query = urllib.parse.urlencode({"serviceKey": key, "LAWD_CD":code,"DEAL_YMD":ym,"pageNo":page,"numOfRows":PAGE_SIZE})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(ENDPOINT+"?"+query, timeout=45) as response:
                return parse_page(response.read())
        except Exception as err:
            if attempt == 2:
                raise RuntimeError(f"request failed ({type(err).__name__}) for {code}/{ym}, page {page}") from None
            time.sleep(2 ** attempt)

def collect(key, code, ym, district, province="seoul"):
    total, first = fetch_page(key, code, ym, 1)
    items = list(first)
    page = 1
    while len(items) < total:
        page += 1
        reported, batch = fetch_page(key, code, ym, page)
        if reported != total or not batch:
            raise ValueError("pagination count changed or page empty")
        items.extend(batch)
        if len(items) > total:
            raise ValueError("pagination overflow")
        time.sleep(.15)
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

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--smoke",action="store_true")
    ap.add_argument("--capital",action="store_true",help="Collect all three provinces into staging")
    ap.add_argument("--months",type=int,default=3,choices=range(1,13))
    ap.add_argument("--output",default="staging/molit")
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
    summary=[]
    for ym in periods:
        for pr,code,district in targets:
            snapshot=collect(key,code,ym,district,pr)
            if args.smoke and snapshot["source_count"]==0:
                raise ValueError("smoke test returned zero trades; fields could not be verified")
            p=output/f"{code}-{ym}.json"
            p.write_text(json.dumps(snapshot,ensure_ascii=False,separators=(",",":")),encoding="utf-8")
            meta={k:v for k,v in snapshot.items() if k!="rows"}
            summary.append(meta)
            print(json.dumps(meta,ensure_ascii=False),flush=True)
            time.sleep(.15)
    report={"status":"success","mode":"smoke" if args.smoke else ("capital" if args.capital else "seoul"),"collected_at":dt.datetime.now(dt.timezone.utc).isoformat(),"partitions":summary}
    (output/"summary.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
    print(f"Validated {len(summary)} partitions; live data unchanged.",flush=True)

if __name__=="__main__":
    try:
        main()
    except Exception as e:
        print("Collection failed: "+str(e),file=sys.stderr)
        sys.exit(1)
