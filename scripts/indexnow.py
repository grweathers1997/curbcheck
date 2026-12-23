"""Tell Bing/Yandex/Seznam (IndexNow) that the site's pages changed. Free, no account.
Run after deploy:  python scripts/indexnow.py _site/sitemap.xml
Never fails the deploy: errors are printed and the script exits 0."""
import glob, json, os, re, sys, urllib.request

HOST = "curbchecker.app"

def main(sitemap):
    keys = [os.path.basename(p)[:-4] for p in glob.glob("*.txt") if re.fullmatch(r"[0-9a-f]{32}\.txt", os.path.basename(p))]
    if not keys:
        print("indexnow: no key file"); return
    urls = re.findall(r"<loc>([^<]+)</loc>", open(sitemap, encoding="utf-8").read())[:10000]
    body = json.dumps({"host": HOST, "key": keys[0], "keyLocation": f"https://{HOST}/{keys[0]}.txt", "urlList": urls}).encode()
    req = urllib.request.Request("https://api.indexnow.org/indexnow", data=body, headers={"Content-Type": "application/json; charset=utf-8"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            print(f"indexnow: submitted {len(urls)} urls, HTTP {r.status}")
    except Exception as e:  # noqa: BLE001
        print(f"indexnow: not submitted ({e})")

if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "_site/sitemap.xml")
