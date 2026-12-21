# Internet Speed Test Journal: Assignment 2 (PHP and Fetch)

**Assigned idea:** #36 Internet Speed Test Journal
**Instructor rule/variant:** none assigned beyond the idea #36 group extension (same as Assignment 1)

Assignment 1 was a client-side journal kept in localStorage. This version keeps the same user problem, records and visual identity, but moves the data to a PHP + SQLite server and talks to it with `fetch()` and `async/await`.

## What changed from Assignment 1
| Assignment 1 | Assignment 2 |
|---|---|
| Records in a JS array + localStorage | Records in SQLite (`readings` table), accessed with PDO prepared statements |
| Validation in the browser | Validation on the server (browser checks are only a convenience) |
| Add and delete | Full create, read, update and delete |
| Filters in JS | Filters and summary computed by the server (`GET api.php?isp=...&from=...`) |
| No states | Loading, success, empty and error states without page reloads |

## Features
- JSON endpoint `public/api.php`: `GET` list + summary (filters by ISP, location, date range), `POST` create, `PUT ?id=` update, `DELETE ?id=` delete.
- Fetch UI (`public/js/app.js`) with loading, success, empty, validation-error and network-error states (with Retry).
- Edit a reading in place; per-field server error messages.
- Server validation: required fields, numeric ranges, ping integer, 1-40 character text, method whitelist, real date, no future dates, duplicate check (time + ISP + location).
- **Output encoding:** the page encodes with `htmlspecialchars` (`e()`), and the JavaScript only writes user text with `textContent`, never `innerHTML`.
- **Session ownership:** every reading has an `owner_id` taken from the PHP session; users can only read, change or delete their own rows (other owners get 403).
- **CSRF:** a per-session token is placed in a `<meta>` tag and sent as the `X-CSRF-Token` header on every POST/PUT/DELETE; compared with `hash_equals`.
- Other protections: prepared statements for every query containing user input, `HttpOnly` + `SameSite=Lax` session cookie, Content-Security-Policy, `nosniff`.
- Browser storage is used only for the non-sensitive preferred measuring method.
- Kept from Assignment 1: SVG chart, summary stats, approximate browser speed test, responsive layout.

## Requirements
PHP 8.x with the `pdo_sqlite` extension (the brief asks for PHP 8.5; the code uses nothing newer than PHP 8.1). No Composer, no frameworks.

## Setup and run
```
php db/seed.php                      # optional: creates data/journal.sqlite with demo rows
php -S localhost:8000 -t public      # then open http://localhost:8000
```
The database and schema are also created automatically on first request (`db/schema.sql`). Each new browser session gets its own copy of the six sample readings.

## Tests
```
php tests/run_tests.php
```
22 checks against an in-memory database, covering: invalid/missing input (4 cases), successful create and update, an unauthorized update/delete by another session, wrong or missing CSRF token, unknown or invalid id, duplicate reading, filters, SQL-injection text, and output encoding.

## Structure
```
public/index.php      page (session, CSRF token, encoded output)
public/api.php        JSON endpoint
public/js/app.js      Fetch UI
public/css/style.css  Assignment 1 styles + small additions
src/bootstrap.php     PDO, session, CSRF, validation, request handler
db/schema.sql         table and index
db/seed.php           seed script
tests/run_tests.php   test cases
data/                 SQLite file (git-ignored)
screenshots/          add screenshots here
```

## Screenshots
Desktop list, summary and chart:
![Desktop](screenshots/01-desktop-list.png)

Server-side validation errors (shown without a page reload):
![Validation](screenshots/02-validation-errors.png)

Editing a reading:
![Edit](screenshots/03-edit-mode.png)

Empty state when filters match nothing:
![Empty](screenshots/04-empty-filter.png)

Mobile layout:
![Mobile](screenshots/05-mobile.png)

Error state with Retry when the server cannot be reached:
![Error](screenshots/06-error-state.png)

## AI assistance disclosure
This project (code, tests, README) was produced with Claude (Anthropic). I reviewed it and can explain and modify it. The Assignment 1 front end (HTML structure, CSS, chart code) is my own earlier work, also produced with Claude. No other code or assets were reused.
