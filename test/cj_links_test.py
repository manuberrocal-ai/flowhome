"""Offline fixtures for the isolated CJ reader. Run with python -I -B."""
from pathlib import Path
import runpy
import unittest

reader = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/cloud/cj_links.py"))
parse = reader["parse"]


class CJReader(unittest.TestCase):
    def test_relation(self):
        xml = (b"<cj-api><advertisers><advertiser><advertiser-id>5661292</advertiser-id>"
               b"<relationship-status>Joined</relationship-status><account-status>Active</account-status>"
               b"</advertiser></advertisers></cj-api>")
        self.assertTrue(reader["joined"](parse(xml)))
        for value in [b"Joined", b"Active", b"5661292"]:
            self.assertFalse(reader["joined"](parse(xml.replace(value, b"other"))))

    def test_links(self):
        for anchor in [b'<a href="sample">test</a>', b'<![CDATA[<a href="sample">test</a>]]>']:
            xml = (b'<cj-api><links total-matched="1" records-returned="1"><link>'
                   b'<advertiser-id>5661292</advertiser-id><coupon-code/><link-id>15037301</link-id>'
                   b'<link-code-html>'+anchor+b'</link-code-html></link></links></cj-api>')
            data = reader["links"](parse(xml))
            row, = data["rows"]
            self.assertEqual((data["total"], data["returned"]), (1, 1))
            self.assertEqual((row["click"], row["coupon"], row["adId"]), ("sample", "", "15037301"))
            self.assertIsNone(row["deep"])

    def test_refuse_other_documents(self):
        for body in [b"<!DOCTYPE cj-api><cj-api/>", b"<html/>", b"\x00<cj-api/>"]:
            with self.assertRaises(ValueError):
                parse(body)


if __name__ == "__main__":
    unittest.main()
