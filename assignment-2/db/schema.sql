-- Internet Speed Test Journal: schema (SQLite). Safe to run repeatedly.
CREATE TABLE IF NOT EXISTS readings (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id   TEXT    NOT NULL,                       -- session owner (ownership checks)
  taken_at   TEXT    NOT NULL,                       -- 'YYYY-MM-DDTHH:MM'
  down_mbps  REAL    NOT NULL CHECK (down_mbps > 0 AND down_mbps <= 10000),
  up_mbps    REAL    NOT NULL CHECK (up_mbps   > 0 AND up_mbps   <= 10000),
  ping_ms    INTEGER NOT NULL CHECK (ping_ms BETWEEN 1 AND 2000),
  isp        TEXT    NOT NULL CHECK (length(isp) BETWEEN 1 AND 40),
  location   TEXT    NOT NULL CHECK (length(location) BETWEEN 1 AND 40),
  method     TEXT    NOT NULL CHECK (method IN ('Manual', 'Browser')),
  created_at TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (owner_id, taken_at, isp, location)
);
CREATE INDEX IF NOT EXISTS idx_readings_owner_time ON readings (owner_id, taken_at);
