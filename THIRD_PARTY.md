# Third-party sources and notices

## Josekle / OGS-derived move archive

The bulk archive is derived from the SGF snapshot distributed by [Josekle](https://github.com/okonomichiyaki/josekle), pinned to commit `48ed049434b573e05dd0978286982b0c5301285f`.

Josekle is distributed under the MIT License, copyright (c) 2022 Michiaki Yamada and contributors. The full unchanged notice is retained in [`references/Josekle-LICENSE.txt`](references/Josekle-LICENSE.txt) and embedded in the generated archive and application. Data provenance, hashes and limitations are documented in [`references/archive-metadata.json`](references/archive-metadata.json).

The source snapshot stores move coordinates and numerical OGS node IDs, not the OGS database's professional commentary. Source-category filtering does not establish that every leaf is a completed or current joseki. The app preserves that distinction and generates only rules-based observations of captures, connections and liberties.

## Curated instructional references

Original Chinese explanations use the British Go Association's basic rules and the publicly available Sensei's Library diagrams listed in the app. The application does not claim authorship of those move patterns or approval by those sources. Diagram source URLs and SGF evidence are retained in [`references/joseki-evidence.json`](references/joseki-evidence.json).

References and attribution do not grant a blanket license to third-party editorial commentary. No wholesale textbook commentary is incorporated as teaching text.

## Development tooling

Playwright and Playwright Core are development-only dependencies distributed under Apache-2.0. They are not shipped as browser scripts in the production PWA.
