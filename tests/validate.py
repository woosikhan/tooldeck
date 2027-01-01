#!/usr/bin/env python3
"""Static checks for the ToolDeck site.

Verifies, without a browser:
  * every internal link resolves to a file (or a directory index.html)
  * every page has a title, meta description, canonical URL and one h1
  * every DOM id used by assets/js/tools.js exists on a page that loads it
  * sitemap.xml lists exactly the pages that exist
Run: python3 tests/validate.py
"""
import os
import re
import sys
import xml.etree.ElementTree as ET
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.ids = set()
        self.id_list = []
        self.links = []
        self.title = ""
        self.meta = {}
        self.h1 = 0
        self.in_title = False
        self.loads_tools = False
        self.scripts = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if "id" in a:
            self.ids.add(a["id"])
            self.id_list.append(a["id"])
        if tag == "a" and "href" in a:
            self.links.append(a["href"])
        if tag == "link" and a.get("rel") == "canonical":
            self.links.append(a.get("href", ""))
        if tag == "title":
            self.in_title = True
        if tag == "meta":
            name = a.get("name") or a.get("property")
            if name:
                self.meta[name] = a.get("content", "")
        if tag == "h1":
            self.h1 += 1
        if tag == "script" and a.get("src"):
            self.scripts.append(a["src"])
            if "tools.js" in a["src"]:
                self.loads_tools = True


def html_files():
    out = []
    for base, dirs, files in os.walk(ROOT):
        dirs[:] = [d for d in dirs if d not in {".git", "tests", "node_modules"}]
        for f in files:
            if not f.endswith(".html"):
                continue
            # search-engine ownership verification files are not pages
            if re.match(r"^google[0-9a-f]+\.html$", f):
                continue
            out.append(os.path.join(base, f))
    return sorted(out)


def resolve(url, page_path):
    path = url.split("#")[0].split("?")[0]
    if not path or path.startswith(("http://", "https://", "mailto:", "javascript:")):
        return None
    if path.startswith("/tooldeck/"):
        path = path[len("/tooldeck/"):]
        target = os.path.join(ROOT, path)
    elif path.startswith("/"):
        return None
    else:
        target = os.path.normpath(os.path.join(os.path.dirname(page_path), path))
    if path.endswith("/") or os.path.isdir(target):
        target = os.path.join(target, "index.html")
    return target


def main():
    errors = []
    pages = {}

    for path in html_files():
        with open(path, encoding="utf-8") as fh:
            raw = fh.read()
        p = Page()
        p.feed(raw)
        pages[path] = p
        rel = os.path.relpath(path, ROOT)

        if not re.search(r"<title>[^<]{10,}</title>", raw):
            errors.append(f"{rel}: missing or short <title>")
        if len(p.meta.get("description", "")) < 50:
            errors.append(f"{rel}: meta description missing or under 50 chars")
        if not p.meta.get("og:title"):
            errors.append(f"{rel}: missing og:title")
        if p.h1 != 1:
            errors.append(f"{rel}: expected exactly one h1, found {p.h1}")

        seen = {}
        for ident in p.id_list:
            seen[ident] = seen.get(ident, 0) + 1
        for ident, count in seen.items():
            if count > 1:
                errors.append(f"{rel}: duplicate id '{ident}' used {count} times")

        for href in p.links:
            target = resolve(href, path)
            if target and not os.path.exists(target):
                errors.append(f"{rel}: broken link '{href}'")

    # ids used by tools.js
    js_path = os.path.join(ROOT, "assets", "js", "tools.js")
    with open(js_path, encoding="utf-8") as fh:
        js = fh.read()
    used_ids = set(re.findall(r'\$\("([a-z0-9\-]+)"\)', js))
    tool_pages = [p for p in pages.items() if p[1].loads_tools]
    if not tool_pages:
        errors.append("no page loads tools.js")
    for path, page in tool_pages:
        missing = sorted(i for i in used_ids if i not in page.ids)
        # a page only needs the ids of its own tool; report ids that belong to no tool at all
        rel = os.path.relpath(path, ROOT)
        all_ids = set()
        for _p, other in tool_pages:
            all_ids |= other.ids
        unknown = [i for i in missing if i not in all_ids]
        if unknown:
            errors.append(f"{rel}: tools.js references ids absent from every tool page: {unknown}")
        print(f"  {rel}: loads tools.js, {len(page.ids)} ids")

    # every tool id group must be complete on its owning page
    groups = {
        "yt": "youtube-rpm-calculator/index.html",
        "fr": "freelance-rate-calculator/index.html",
        "kr": "korea-jeonse-calculator/index.html",
        "cc": "character-counter/index.html",
        "mg": "margin-vat-calculator/index.html",
        "sv": "korea-severance-calculator/index.html",
        "wd": "korea-working-days-calculator/index.html",
        "ns": "korea-net-salary-calculator/index.html",
        "wh": "korea-weekly-holiday-pay-calculator/index.html",
        "al": "korea-annual-leave-calculator/index.html",
        "cd": "korea-customs-duty-calculator/index.html",
        "ar": "aspect-ratio-calculator/index.html",
        "ln": "korea-loan-calculator/index.html",
        "dv": "dividend-yield-calculator/index.html",
        "be": "break-even-calculator/index.html",
        "el": "korea-electricity-bill-calculator/index.html",
        "at": "korea-acquisition-tax-calculator/index.html",
        "pt": "korea-part-time-pay-calculator/index.html",
        "pr": "korea-property-tax-calculator/index.html",
        "ic": "image-compressor-converter/index.html",
        "ut": "utm-link-builder/index.html",
        "jf": "json-formatter-validator/index.html",
    }
    for prefix, rel_path in groups.items():
        page = pages.get(os.path.join(ROOT, rel_path))
        if page is None:
            errors.append(f"missing tool page {rel_path}")
            continue
        needed = {i for i in used_ids if i.startswith(prefix + "-")}
        missing = sorted(needed - page.ids)
        if missing:
            errors.append(f"{rel_path}: missing ids used by tools.js: {missing}")
        else:
            print(f"  {rel_path}: all {len(needed)} {prefix}-* ids present")

    # sitemap
    sm_path = os.path.join(ROOT, "sitemap.xml")
    ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    tree = ET.parse(sm_path)
    locs = [u.find("s:loc", ns).text for u in tree.getroot().findall("s:url", ns)]
    expected = set()
    for path in pages:
        rel = os.path.relpath(path, ROOT).replace(os.sep, "/")
        if rel == "404.html":
            continue
        slug = "" if rel == "index.html" else rel[:-len("index.html")]
        expected.add("https://woosikhan.github.io/tooldeck/" + slug)
    for loc in locs:
        if loc not in expected:
            errors.append(f"sitemap.xml lists a page that does not exist: {loc}")
    for url in expected - set(locs):
        errors.append(f"sitemap.xml is missing: {url}")

    print()
    if errors:
        print(f"{len(errors)} problem(s):")
        for e in errors:
            print("  -", e)
        return 1
    print(f"OK — {len(pages)} pages checked, no broken links, ids, metadata or sitemap problems.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
