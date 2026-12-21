# Internet Speed Test Journal: Assignment 3 (MERN)
Shiv Kumar (520777), BESE15-B, CS344. Idea #36. No extra instructor rule.

## Run (Node 20+, MongoDB running locally or Atlas)
    cd server && npm install && cp .env.example .env   # edit secrets
    npm run seed && npm start
    cd ../client && npm install && npm run dev          # http://localhost:5173
Demo user: demo@example.com / demo12345. Admin: values in .env.
Tests: `cd server && npm test` (first run downloads a MongoDB binary).

## API (Bearer token except auth)
| Method | Path | Result |
|---|---|---|
| POST | /api/auth/register, /api/auth/login | 201 / 200, 400, 401, 409 |
| GET | /api/readings?isp&location&from&to | 200 readings and ISP summary |
| GET | /api/readings/export.csv | 200 CSV |
| POST | /api/readings | 201, 400, 409 |
| PUT, DELETE | /api/readings/:id | 200 / 204, 403, 404 |

## Roles
Users manage only their own readings. Admin can view and manage all.

## New since Assignment 2
Accounts with roles, per-ISP comparison, filtered CSV export.

## PHP (SQLite) to MongoDB
| Assignment 2 | Assignment 3 |
|---|---|
| readings table | readings collection |
| id | _id |
| owner_id (session) | owner (ref users) |
| taken_at, down_mbps, up_mbps, ping_ms | takenAt, down, up, ping |
| isp, location, method | same |
| CHECK constraints | Mongoose validators |
| unique constraint, index | compound unique index |
| (none) | users collection |
| session + CSRF token | JWT in Authorization header (no cookie, so no CSRF token) |

## Screenshots
See the screenshots folder.

## AI assistance
Built with help from Claude (Anthropic).
