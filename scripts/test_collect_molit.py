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
        with patch.object(self.c.urllib.request,"urlopen",side_effect=http.client.RemoteDisconnected()) as call,patch.object(self.c.time,"sleep") as sleep,patch.object(self.c.random,"uniform",return_value=0):
            with self.assertRaisesRegex(self.c.CollectError,"connection"):
                self.c.fetch_page("secret","11110","202612",1)
            self.assertEqual(call.call_count,5)
            self.assertEqual([x.args[0] for x in sleep.call_args_list],[10,30,60,120])
        with patch.object(self.c.urllib.request,"urlopen",side_effect=urllib.error.HTTPError("secret",429,"quota",{},None)) as call:
            with self.assertRaisesRegex(self.c.CollectError,"rate_limit"):
                self.c.fetch_page("secret","11110","202612",1)
            self.assertEqual(call.call_count,1)
        with patch.object(self.c.urllib.request,"urlopen",side_effect=urllib.error.HTTPError("secret",403,"auth",{},None)) as call:
            with self.assertRaisesRegex(self.c.CollectError,"auth"):
                self.c.fetch_page("secret","11110","202612",1)
            self.assertEqual(call.call_count,1)
    def test_temporary_disconnect_recovers_and_paces_every_success(self):
        from unittest.mock import patch, MagicMock
        import http.client, io, contextlib
        response=MagicMock()
        response.__enter__.return_value.read.return_value=b"<response><header><resultCode>00</resultCode></header><body><totalCount>0</totalCount></body></response>"
        with patch.object(self.c.urllib.request,"urlopen",side_effect=[http.client.RemoteDisconnected("secret"),response,response]) as call,patch.object(self.c.time,"sleep") as sleep,patch.object(self.c.random,"uniform",return_value=0),contextlib.redirect_stdout(io.StringIO()) as log:
            self.assertEqual(self.c.fetch_page("secret","11110","202612",1),(0,[]))
            self.assertEqual(self.c.fetch_page("secret","11110","202612",2),(0,[]))
            self.assertEqual(call.call_count,3)
            self.assertEqual([x.args[0] for x in sleep.call_args_list],[10,.75,.75])
            self.assertIn("RemoteDisconnected",log.getvalue())
            self.assertNotIn("secret",log.getvalue())
    def test_only_failed_partition_retried_in_second_pass(self):
        from unittest.mock import patch
        import tempfile,pathlib,json
        failures=0
        def flaky(*args):
            nonlocal failures
            if args[1]=="11110" and failures==0:
                failures+=1
                raise self.c.CollectError("connection")
            return self.snapshot(*args)
        with tempfile.TemporaryDirectory() as directory:
            out=pathlib.Path(directory)
            with patch.object(self.c,"utcnow",return_value=self.now),patch.object(self.c,"collect",side_effect=flaky) as call,patch.object(self.c.time,"sleep"):
                self.c.collect_targets("secret",out,self.targets,"capital",True)
            self.assertEqual([x.args[1] for x in call.call_args_list],["11110","11140","11110"])
            self.assertEqual(len(json.loads((out/"summary.json").read_text())["partitions"]),2)
    def test_retry_does_not_run_past_budget(self):
        from unittest.mock import patch
        import http.client
        with patch.object(self.c.urllib.request,"urlopen",side_effect=http.client.RemoteDisconnected()) as call,patch.object(self.c,"time_left",return_value=5),patch.object(self.c.time,"sleep") as sleep:
            with self.assertRaisesRegex(self.c.CollectError,"deadline"):
                self.c.fetch_page("secret","11110","202612",1,deadline=1)
            self.assertEqual(call.call_count,1)
            sleep.assert_not_called()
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



class HistoricalCacheTest(unittest.TestCase):
    def test_retry_only_unreconciled_checkpoint(self):
        from collections import Counter
        from collect_molit import reusable_snapshot
        from publish_molit import identity
        row = ["성동구", "테스트동", "테스트", 59, "1", []]
        trades = [[20261101, 60000+i, 4, 1] for i in range(113)]
        baseline = Counter((identity(row),tuple(tx)) for tx in trades)
        snapshot = {"province":"seoul", "rows":[row]}
        row[5] = trades[:49]+[trades[0]]*64
        self.assertFalse(reusable_snapshot(snapshot,baseline))
        row[5] = trades[:112]
        self.assertTrue(reusable_snapshot(snapshot,baseline))

    def test_name_change_requires_exact_multiset_and_unique_match(self):
        from collections import Counter
        from publish_molit import confirmed_name_changes, identity
        from collect_molit import reusable_snapshot
        trades = [[20261130, 30000+i, i+1, 0] for i in range(32)]
        old = ["성동구", "테스트동", "구명칭", 59, "1", trades]
        new = [*old[:2], "새명칭", *old[3:]]
        history = Counter((identity(old), tuple(t)) for t in trades)
        self.assertEqual(confirmed_name_changes(history,[new]),{identity(new):identity(old)})
        self.assertTrue(reusable_snapshot({"rows":[new]},history))
        for bad in [[*new[:4], "2", trades], [*new[:5], trades[:-1]], [*new[:5], trades+[trades[0]]]]:
            self.assertFalse(confirmed_name_changes(history,[bad]))
        for field in range(4):
            changed = [t[:] for t in trades]
            changed[0][field] += 1
            self.assertFalse(confirmed_name_changes(history,[[*new[:5],changed]]))
        self.assertFalse(confirmed_name_changes(history,[new, [*new[:2], "다른단지", *new[3:]]]))
