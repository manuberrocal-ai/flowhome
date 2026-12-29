"""Read the two CJ endpoints. Persist no API token or raw XML."""
import datetime
import http.client
import json
import os
import re
import sys
import xml.etree.ElementTree as ET

FIELDS = {
    "advertiser": "advertiser-id", "relationship": "relationship-status",
    "deep": "allow-deep-linking", "linkType": "link-type", "adId": "link-id",
    "name": "link-name", "destination": "destination", "countries": "targeted-countries",
    "promotion": "promotion-type", "start": "promotion-start-date",
    "end": "promotion-end-date", "coupon": "coupon-code"
}


def read(host, path, token):
    conn = http.client.HTTPSConnection(host, timeout=20)
    try:
        conn.request("GET", path, headers={"Authorization": "Bearer " + token})
        reply = conn.getresponse()
        if reply.status != 200:
            raise ValueError()
        raw = reply.read(2000001)
        if len(raw) > 2000000 or token.encode() in raw:
            raise ValueError()
        return parse(raw)
    finally:
        conn.close()


def parse(raw):
    text = raw.decode("utf-8-sig")
    if "<!DOCTYPE" in text or "<!ENTITY" in text or "\x00" in text:
        raise ValueError()
    root = ET.fromstring(text)
    if root.tag != "cj-api":
        raise ValueError()
    return root


def joined(root):
    rows = root.findall("advertisers/advertiser")
    return (len(rows) == 1 and rows[0].findtext("advertiser-id") == "5661292" and
            rows[0].findtext("relationship-status", "").lower() == "joined" and
            rows[0].findtext("account-status", "").lower() == "active")


def links(root):
    group, = root.findall("links")
    rows = []
    for link in group.iter("link"):
        if link.find("advertiser-id") is None:
            continue
        anchor = link.find("link-code-html/a")
        match = re.search(r'<a\s+[^>]*?\bhref="([^"]+)"', link.findtext("link-code-html", ""), re.I)
        href = anchor.get("href") if anchor is not None else match[1] if match else ""
        rows.append({"click": href, **{k: link.findtext(v) for k, v in FIELDS.items()}})
    return {"status": "links", "rows": rows, "total": int(group.get("total-matched")),
            "returned": int(group.get("records-returned"))}


def main():
    pid, cid, token = (os.environ[k] for k in ("WEBSITE_ID", "CJ_COMPANY_ID", "CJ_TOKEN"))
    if (not all(re.fullmatch(r"[1-9][0-9]{0,17}", value) for value in (pid, cid))
            or pid == cid or not token or not token.isascii()):
        raise ValueError()
    at = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
    status = read("advertiser-lookup.api.cj.com",
                  "/v2/advertiser-lookup?requestor-cid="+cid+"&advertiser-ids=5661292", token)
    if not joined(status):
        raise ValueError()
    data = links(read("link-search.api.cj.com",
                      "/v2/link-search?website-id="+pid+"&advertiser-ids=5661292"
                      "&allow-deep-linking=true&link-type=text%20link&records-per-page=100", token))
    # Keep counts for completeness checks. Unrelated creative fields are not needed.
    data["rows"] = [r if r["adId"] == "15037301" else {} for r in data["rows"]]
    with open(sys.argv[1], "x", encoding="utf-8") as f:
        json.dump({"status": "joined", "pid": pid, "checkedAt": at, "links": data}, f)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        sys.exit("CJ relationship or creative lookup could not be verified.")
