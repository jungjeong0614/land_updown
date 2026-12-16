import unittest
from collect_molit import parse_page,normalize,months
import datetime as dt

class CollectorTest(unittest.TestCase):
    def test_pagination_header(self):
        n,items=parse_page(b"<response><header><resultCode>000</resultCode></header><body><totalCount>1</totalCount><items><item><aptNm>A</aptNm></item></items></body></response>")
        self.assertEqual((n,items),(1,[{"aptNm":"A"}]))
        with self.assertRaises(ValueError):
            parse_page(b"<response><header><resultCode>30</resultCode></header></response>")
    def test_normalize(self):
        row={"sggCd":"11110","dealYear":"2026","dealMonth":"11","dealDay":"5","aptNm":"A","umdNm":"B","jibun":"1","excluUseAr":"59.9","dealAmount":"90,000","floor":"12","dealingGbn":"중개거래","cdealType":"","cdealDay":""}
        self.assertEqual(normalize(row,"11110","202611","종로구"),(("종로구","B","A",59,"1"),[20261105,90000,12,1]))
        self.assertIsNone(normalize({**row,"cdealDay":"26.11.20"},"11110","202611","종로구"))
        self.assertEqual(normalize({**row,"dealingGbn":"직거래"},"11110","202611","종로구")[1][3],0)
        with self.assertRaises(ValueError):
            normalize(row,"11110","202610","종로구")
    def test_months(self):
        self.assertEqual(months(3,dt.date(2026,1,1)),["202601","202512","202511"])

class RecoveryTest(unittest.TestCase):
    def setUp(self):
        import collect_molit as c
        self.c=c
        self.now=dt.datetime(2026,12,16,0,30,tzinfo=dt.timezone.utc)
        self.targets=[("seoul","11110","종로구","202612"),("seoul","11140","중구","202612")]
    def snapshot(self,key,code,ym,district,province,deadline):
        return {"schema":1,"district_code":code,"district":district,"province":province,"contract_month":ym,"source_count":0,"active_count":0,"cancelled_count":0,"rows":[]}
    def test_network_retry_and_permanent_quota_abort(self):
        from unittest.mock import patch
        import http.client,urllib.error
        with patch.object(self.c.urllib.request,"urlopen",side_effect=http.client.RemoteDisconnected()) as call,patch.object(self.c.time,"sleep"),patch.object(self.c.random,"uniform",return_value=0):
            with self.assertRaisesRegex(self.c.CollectError,"connection"):
                self.c.fetch_page("secret","11110","202612",1)
            self.assertEqual(call.call_count,8)
        with patch.object(self.c.urllib.request,"urlopen",side_effect=urllib.error.HTTPError("secret",429,"quota",{},None)) as call:
            with self.assertRaisesRegex(self.c.CollectError,"rate_limit"):
                self.c.fetch_page("secret","11110","202612",1)
            self.assertEqual(call.call_count,1)
    def test_failed_partition_resumes_only_missing(self):
        from unittest.mock import patch
        import tempfile,pathlib,json
        with tempfile.TemporaryDirectory() as directory:
            out=pathlib.Path(directory)
            def failing(*args):
                if args[1]=="11140":raise self.c.CollectError("rate_limit")
                return self.snapshot(*args)
            with patch.object(self.c,"utcnow",return_value=self.now),patch.object(self.c,"collect",side_effect=failing),patch.object(self.c.time,"sleep"):
                with self.assertRaises(self.c.CollectError):self.c.collect_targets("secret",out,self.targets,"capital",True)
            self.assertFalse((out/"summary.json").exists())
            self.assertEqual(json.loads((out/"progress.json").read_text())["completed"],1)
            with patch.object(self.c,"utcnow",return_value=self.now),patch.object(self.c,"collect",side_effect=self.snapshot) as call,patch.object(self.c.time,"sleep"):
                self.c.collect_targets("secret",out,self.targets,"capital",True)
                self.assertEqual([x.args[1] for x in call.call_args_list],["11140"])
            self.assertEqual(len(json.loads((out/"summary.json").read_text())["partitions"]),2)
    def test_checkpoint_rejects_stale_corrupt_or_wrong_day(self):
        import tempfile,pathlib,json,hashlib
        outdir=tempfile.TemporaryDirectory()
        try:
            out=pathlib.Path(outdir.name);t=self.targets[0];s=self.snapshot("",t[1],t[3],t[2],t[0],None)
            path=out/"11110-202612.json";path.write_text(json.dumps(s))
            entry={"at":self.now.isoformat(),"sha256":hashlib.sha256(path.read_bytes()).hexdigest()}
            self.assertIsNotNone(self.c.checkpoint_snapshot(out,entry,t,self.now))
            self.assertIsNone(self.c.checkpoint_snapshot(out,entry,t,self.now+dt.timedelta(days=1)))
            self.assertIsNone(self.c.checkpoint_snapshot(out,entry,t,self.now+dt.timedelta(hours=7)))
            path.write_text("{}")
            self.assertIsNone(self.c.checkpoint_snapshot(out,entry,t,self.now))
        finally:outdir.cleanup()

if __name__=="__main__": unittest.main()
