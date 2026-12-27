# Photo-feed sprint — 27 December 2026

Prototype only, no production deploy. Default 4:3 photo frame preserves the full image and puts the caption/score closer to view; `?feedRatio=tall` exercises 4:5. The shorter frame showed two scores in one mobile viewport whereas tall showed one in the visual comparison. Real photographs vary; fictional label illustrations were used.

- Stable reserved frame; contain portrait and landscape; no-photo legacy compact.
- Named single rated review, shared average only for multiple numeric scores; named scores visible below.
- Expandable tasting notes; existing review actions, data and save logic unchanged.
- Five-minute signed URLs cached only in memory, deduplicated, expiry-aware, cleared on account or journal change. Requests begin near viewport; stale responses cannot mutate obsolete cards. Journal result loads check context before publishing.
- 68 fixture checks passed in Chrome (17 checks each in 320/390 widths, 4:3/4:5). Tested delayed/failed image, rapid search, stale result, journal switch/sign-out, shared and notes-only scores, fit, expanded notes, expiry, and cache reuse.
- Earlier 12-check score/save smoke suite could not be rerun because local headless Chromium binary was missing; this sprint did not exercise real native phone capture, production private storage/RLS or live accounts. No production data accessed.

Reproduce locally:
```sh
mkdir -p /tmp/wine-feed-test
python tests/build-photo-feed-fixture.py public/wine-journal/index.html /tmp/wine-feed-test/index.html
cp tests/photo-feed-test.html /tmp/wine-feed-test/test.html
cp tests/photo-feed-compare.html /tmp/wine-feed-test/compare.html
python -m http.server 8000 --directory /tmp/wine-feed-test
```
Open /test.html to run all assertions, /compare.html to compare layouts. All backend interactions in this fixture are simulated.
