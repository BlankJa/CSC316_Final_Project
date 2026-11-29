# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Toronto residents who care about public services and how they are shared, including people who have just moved to the city, do not yet know neighbourhood names, or are reading a municipal budget for the first time. They meet the story on a laptop or phone, alone, in roughly five to seven minutes; course instructors and teaching fellows also review it, including through a two-minute narrated screen recording.

## Product Purpose

City X-ray is a scroll-driven data story for CSC316 (Data Visualization, University of Toronto). Starting from one library door at 190 Fort York Boulevard, it shows how three choices change what a city-service number says: gross versus net budget, totals versus per-resident rates, and which neighbourhood boundary a place is counted inside. Success: a reader can explain what the $2.75 on the receipt is a share of, why the group with 34 branches has more per resident than the group with 35, and what "0 branches inside" does and does not say about access; then asks those three questions of the next city-service headline.

## Positioning

One real address carries the whole argument: the same Fort York branch door opens the story, anchors the budget and per-resident comparisons, and returns at the end to show that its neighbourhood depends on the boundary used.

## Operating Context

Static site served over HTTP (GitHub repository, local `python3 -m http.server`). Readers scroll; some only use a keyboard, a phone, or reduced motion. The site is also captured on screen for the narrated course video.

## Capabilities and Constraints

- Plain static HTML, CSS and ES modules; no build step. D3 v7 loads from a CDN.
- Each chart module exports `renderX(selector, data, options)` and is loaded independently by `js/main.js`; a failing chart must not break the page.
- Course rubric weighs colour use, encodings, interaction, course design guidelines, linked views, at least one innovative visualization, and a robust, polished website; title, subtitles, captions, data sources and authors must be clearly identified.
- Data: 2025 approved operating budget for eight selected services (summary and 3,862 line items), TPL physical branch inventory (100 branches, October 2026 download), 2021 Census private-household population and 2020 median household income by neighbourhood (158 neighbourhoods).
- Interface copy is English (en-CA).

## Brand Commitments

- Name and line: "City X-ray: Look beneath the headline".
- Story proposal (`City_Xray_Story_Proposal.docx`, team document, not in the repo) fixes the eight-act storyline, the Fort York door, the paper bookmark and $100 receipt as connecting objects, the colour progression from cold lake blue to warm window light to ledger paper white, and the references Deferred Damage and Montfort.

## Evidence on Hand

- `data/` cleaned files and `scripts/` cleaning code; `data/README.md` documents every field and check.
- Photos (Wikimedia Commons): Toronto skyline at night by Andrew Rivett (CC BY 2.0); Fort York branch by Raysonho @ Open Grid Scheduler / Grid Engine (CC0). Close-ups of the address plate, hand-held bookmark and receipt have not been photographed; do not present substitutes as photographs of those objects.
- Team: Ken (Henry) Chen, Jacob Zhou, Connie (Mengxuan) Guo.

## Product Principles

- Every number names its denominator where the reader meets it.
- Let readers commit a guess before the reveal, and never block the story on answering.
- Photographs set the place; they step back whenever a chart is being read.
- Neutral encodings for income groups: no ordering of good and bad through colour.
- State limits plainly: counts inside a boundary are not travel access, usage or quality.

## Accessibility & Inclusion

WCAG AA contrast; every hover detail is also reachable by click, tap and keyboard; reduced-motion readers get the key frames, values and Reveal buttons without scroll animation; colour is never the only signal (pattern, fill/hollow, direct labels).
