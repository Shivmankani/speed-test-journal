# Internet Speed Test Journal

**Assigned idea:** #36 Internet Speed Test Journal
**Instructor rule/variant:** none assigned beyond the idea #36 group extension

A client-side journal for logging internet speed readings (download, upload, ping, ISP, location, method), with summary stats, a history chart and filters. Target user: a student or home user with an inconsistent connection.

## Features
Add readings manually or with an approximate browser-measured download/ping test, with validation; summary statistics; SVG chart of speed over time; filters by ISP, location and date range; delete readings; empty, invalid, future-date and duplicate handling; six sample records; data kept in localStorage.

## Tech stack
Semantic HTML5, CSS3 (Grid, media queries), vanilla JavaScript. No frameworks, no backend.

## Structure
```
index.html
css/style.css
js/app.js
docs/design-note.md   (design note and wireframe)
screenshots/
```

## Run
Open `index.html` in a browser. No install or server needed.

## Publish
```
git init
git add .
git commit -m "Assignment 1: Internet Speed Test Journal"
git branch -M main
git remote add origin https://github.com/<username>/<repo>.git
git push -u origin main
```
Then enable GitHub Pages (Settings > Pages > branch `main`, root).

## Screenshots
![Mobile](screenshots/mobile.png)
![Tablet](screenshots/tablet.png)
![Desktop](screenshots/desktop.png)

## AI assistance disclosure
This project (code, design note, README, screenshots) was produced with Claude (Anthropic). I reviewed it and can explain and modify it. No other code or assets were reused.
