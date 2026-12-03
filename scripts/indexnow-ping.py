#!/usr/bin/env python3
"""Ping IndexNow with changed URLs after a deploy.

Usage:
  python3 scripts/indexnow-ping.py /blog/new-post /verticals ...
  python3 scripts/indexnow-ping.py            # all sitemap URLs

Paths are expanded against https://affilayer.com; full URLs pass
through. The key is read from the key file in apps/web/public/
(<key>.txt containing the key) — the same file IndexNow fetches to
verify ownership. Exit code is non-zero if the ping is not accepted
(HTTP 200/202).
"""
import json
import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "apps" / "web" / "public"
SITE = "https://affilayer.com"
HOST = "affilayer.com"


def find_key() -> str:
    for f in sorted(PUBLIC.glob("*.txt")):
        name = f.stem
        if re.fullmatch(r"[0-9a-f]{32}", name) and f.read_text().strip() == name:
            return name
    raise SystemExit("indexnow-ping: no key file (<32-hex>.txt) in apps/web/public/")


def main() -> int:
    args = sys.argv[1:]
    if args:
        urls = [a if a.startswith("https://") else SITE + (a if a.startswith("/") else "/" + a)
                for a in args]
    else:
        sitemap = (PUBLIC / "sitemap.xml").read_text()
        urls = re.findall(r"<loc>([^<]+)</loc>", sitemap)
    if not urls:
        print("indexnow-ping: no URLs to ping", file=sys.stderr)
        return 1
    key = find_key()
    payload = json.dumps({
        "host": HOST,
        "key": key,
        "keyLocation": f"{SITE}/{key}.txt",
        "urlList": urls,
    }).encode()
    req = urllib.request.Request(
        "https://api.indexnow.org/indexnow",
        data=payload,
        headers={"Content-Type": "application/json; charset=utf-8"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            status = r.status
    except urllib.error.HTTPError as e:
        print(f"indexnow-ping: HTTP {e.code} for {len(urls)} URLs", file=sys.stderr)
        return 1
    print(f"indexnow-ping: HTTP {status}, {len(urls)} URLs submitted")
    return 0 if status in (200, 202) else 1


if __name__ == "__main__":
    raise SystemExit(main())
