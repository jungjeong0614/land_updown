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
if __name__=="__main__": unittest.main()
