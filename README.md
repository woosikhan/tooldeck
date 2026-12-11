# ToolDeck — free web tools hub

A static site with four free tools, built for search traffic and AdSense revenue:
a YouTube RPM earnings calculator, a freelance hourly-rate calculator, a Korean
jeonse ↔ monthly-rent converter and a character/word counter.

Live site: **https://woosikhan.github.io/tooldeck/**

## Structure

```
index.html                      hub page (tool cards, intro, FAQ)
youtube-rpm-calculator/         tool 1 + article, table, FAQ (JSON-LD)
freelance-rate-calculator/      tool 2
korea-jeonse-calculator/        tool 3 (+ live rate comparison table)
character-counter/              tool 4
about/  privacy/  terms/        AdSense-required trust pages
404.html                        not-found page (GitHub Pages serves it automatically)
assets/css/style.css            one stylesheet, light + dark, responsive
assets/js/tools.js              all four calculators (vanilla JS)
assets/js/site.js               nav state, footer year, AdSense injection
assets/js/adsense-config.js     ← paste the AdSense publisher ID here
sitemap.xml / robots.txt        SEO plumbing
tests/validate.py               static checks: links, ids, metadata, sitemap
```

## Local preview

```bash
cd work/web-tools
python3 -m http.server 8000
# open http://localhost:8000/
```

## Deploy (live)

The site is published at **https://woosikhan.github.io/tooldeck/** (repository `woosikhan/tooldeck`, public).

```bash
cd work/web-tools
git add -A && git commit -m "site update"
bash deploy.sh          # pushes main, then mirrors it to gh-pages
```

GitHub Pages serves the **`gh-pages`** branch (root). It was switched on automatically the first
time that branch was pushed; this GitHub connection has no repository-administration or Pages
permission, so the Pages settings themselves cannot be changed from here. `main` is the working
branch — always push it to `gh-pages` too (`deploy.sh` does both). Builds take 30–90 seconds.

Asset URLs carry a `?v=` query (`style.css?v=20261211a`). Bump that string when CSS or JS
changes, otherwise GitHub Pages' cache can serve the old file for several minutes.

## Turning on AdSense

1. In AdSense, add the site `woosikhan.github.io` (or the custom domain, see below) and copy the
   publisher ID (`ca-pub-…`).
2. Paste it into `assets/js/adsense-config.js`:

   ```js
   window.ADSENSE = {
     client: "ca-pub-1234567890123456",
     slots: { top: "1111111111", inline: "2222222222", bottom: "3333333333" }
   };
   ```

   Leave a slot id empty to keep that position inactive. The ad units are responsive
   (`data-ad-format="auto"`), so one slot id works on every page breakpoint.
3. Add `ads.txt` at the repo root with `google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0`
   once AdSense gives you the publisher ID. GitHub Pages serves it at `/tooldeck/ads.txt`, which is
   the path AdSense checks for a project site.
4. Commit and push. To see where the units will appear before going live, open any page with
   `?ads=preview` — the reserved boxes are drawn with their placement name.

The pages already contain three ad positions each: `top` (after the hero), `inline` (after the
calculator) and `bottom` (end of article). AdSense policy wants content above the fold, which is why
the first unit sits below the tool, not above it.

## Adding a fifth tool

1. Copy an existing tool folder, change the `id` root (`yt-calc` → `xx-calc`), the `data-placement`
   boxes stay as they are.
2. Add a block to `assets/js/tools.js` guarded by `if ($("xx-calc"))`.
3. Add a card to `index.html` and a `<url>` to `sitemap.xml`.
4. Run `python3 tests/validate.py` and `python3 tests/dom_test.py` — the first fails on broken
   links, missing ids, missing metadata and sitemap drift; the second builds a DOM from the page
   and runs tools.js so the calculators' numbers are checked without a browser.

## Notes

- No build step, no dependencies, no analytics; system fonts only, so pages load in one request.
- Every page has a canonical URL pointing at `https://woosikhan.github.io/tooldeck/…`. If a custom
  domain is connected later, update the canonical tags, `og:url`, `sitemap.xml` and `robots.txt`.
- The Korean conversion-rate ceiling (5.25% since 26 Nov 2026) is stated with its source rule and
  date; re-check it when the Bank of Korea changes the base rate. The page carries a "last updated"
  date for this reason.
