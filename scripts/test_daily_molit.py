import unittest, tempfile, hashlib, json
from pathlib import Path
from daily_molit import build_report, publish_report

class DailyReportTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root/'data/live').mkdir(parents=True)
    def tearDown(self): self.tmp.cleanup()
    def file(self, month, tx):
        payload=json.dumps([['마포구','염리동','단지',84,'1',tx]],ensure_ascii=False).encode()
        digest=hashlib.sha256(payload).hexdigest()
        path='data/live/'+digest+'.json'
        (self.root/path).write_bytes(payload)
        return dict(province='seoul',city='마포구',month=month,path=path,sha256=digest)
    def test_delta_multiset_and_contract_dates(self):
        a=[20261201,100000,3,1]; b=[20261202,110000,4,1]
        old=dict(collected_at='2026-12-16T22:00:00Z',partitions=[self.file(202612,[a])])
        new=dict(collected_at='2026-12-17T22:00:00Z',latest_contract=20261202,
                 partitions=[self.file(202612,[a,b,b]),self.file(202611,[[20261101,80000,4,1]])])
        report=build_report(self.root,old,new)
        self.assertEqual(report['date'],'2026-12-18')
        self.assertEqual(report['uncompared_partitions'],1)
        self.assertEqual(report['rows'],[['seoul','마포구','염리동','단지',84,'1',*b,2,'high']])
        self.assertEqual(len(publish_report(self.root,old,new)),1)
    def test_first_snapshot_not_counted(self):
        self.assertIsNone(build_report(self.root,None,{}))
    def test_removal_not_new(self):
        a=[20261201,100000,3,1]
        old=dict(collected_at='2026-12-16T22:00:00Z',partitions=[self.file(202612,[a])])
        new=dict(collected_at='2026-12-17T22:00:00Z',latest_contract=20261201,partitions=[self.file(202612,[])])
        report=build_report(self.root,old,new)
        self.assertEqual(report['removed_records'],1)
        self.assertEqual(report['rows'],[])
if __name__=='__main__': unittest.main()
