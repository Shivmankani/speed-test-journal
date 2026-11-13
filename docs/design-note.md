# Design note: Internet Speed Test Journal (idea #36)

**User and problem:** A student or home user whose connection feels inconsistent. Speed test sites show one number and forget it. This app keeps a journal so they can see patterns by time, ISP and location.

**Core workflow:** add a reading, see the summary and chart update, then filter history by ISP, location or dates.

**WDLC stages:** Planning (user, scope) > Analysis (record fields, workflow) > Design (wireframe, layout) > Implementation (HTML, CSS, JS) > Testing (validation, empty states, breakpoints) > Deployment (GitHub Pages) > Maintenance (extended in Assignments 2 and 3).

**Design decisions:** Mobile-first single page. CSS Grid for the page, summary and filter layouts, breakpoints at 640px and 1024px. Native form validation plus JS checks. The table scrolls inside its own container on small screens. The journal is kept in localStorage, so nothing leaves the browser.

**Client vs server:** Client (this project): validation, storage in an array and localStorage, filtering, statistics, SVG chart. Server (a real product): accounts, a database, scheduled tests, a dedicated test endpoint for trustworthy upload/download measurement.

**Measurement limits:** Readings vary with time of day, Wi-Fi, other devices, test server and caching, so a single reading is weak evidence. Each record stores time, ISP, location and method so tests can be repeated and compared.

**Requirement coverage:** semantic HTML and labelled inputs; selectors, box model and Grid; two media queries; variables, functions, arrays, conditionals; filtering, statistics and chart as interactions; empty, invalid, future-date and duplicate handling; six sample records.

## Wireframe
```
+----------------------------------------------------+
| HEADER + NAV                                       |
+----------------------------------------------------+
| SUMMARY: readings | avg down | avg ping | best/worst |
+---------------------------+------------------------+
| ADD READING FORM          | SPEED CHART            |
+---------------------------+------------------------+
| FILTERS: ISP | location | from | to                |
| HISTORY TABLE                                      |
+----------------------------------------------------+
| LIMITS AND PRIVACY | FOOTER                        |
+----------------------------------------------------+
Mobile: one column. Tablet: form and chart side by side. Desktop: wider layout.
```
