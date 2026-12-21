<?php
declare(strict_types=1);

/**
 * Shared setup: database, session, CSRF, validation and the request handler.
 * The handler is a plain function so tests/run_tests.php can call it without HTTP.
 */

const DB_PATH = __DIR__ . '/../data/journal.sqlite';
const METHODS = ['Manual', 'Browser'];

function db(?string $path = null): PDO
{
    $path ??= DB_PATH;
    if ($path !== ':memory:' && !is_dir(dirname($path))) {
        mkdir(dirname($path), 0775, true);
    }
    $pdo = new PDO('sqlite:' . $path, null, null, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);
    $pdo->exec(file_get_contents(__DIR__ . '/../db/schema.sql'));
    return $pdo;
}

/** The six Assignment 1 sample records. */
function sample_readings(): array
{
    return [
        ['2026-10-01T09:00', 42.5, 11.2, 28,  'PTCL',    'Hostel',  'Manual'],
        ['2026-10-01T21:30', 18.3, 6.1,  64,  'PTCL',    'Hostel',  'Manual'],
        ['2026-10-03T14:15', 55.0, 20.4, 22,  'Nayatel', 'Library', 'Browser'],
        ['2026-10-05T08:45', 12.7, 3.9,  110, 'Jazz 4G', 'Bus',     'Manual'],
        ['2026-10-07T20:00', 36.8, 9.7,  35,  'PTCL',    'Home',    'Browser'],
        ['2026-10-09T11:20', 61.2, 24.0, 19,  'Nayatel', 'Library', 'Manual'],
    ];
}

function seed_samples(PDO $pdo, string $owner): void
{
    $stmt = $pdo->prepare(
        'INSERT OR IGNORE INTO readings (owner_id, taken_at, down_mbps, up_mbps, ping_ms, isp, location, method)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    foreach (sample_readings() as $r) {
        $stmt->execute([$owner, ...$r]);
    }
}

/* ---------- session, ownership, CSRF ---------- */

function start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    session_set_cookie_params([
        'httponly' => true,
        'samesite' => 'Lax',
        'secure'   => !empty($_SERVER['HTTPS']),
    ]);
    session_start();
}

/** Each browser session owns its own journal. New owners get the sample records. */
function current_owner(PDO $pdo): string
{
    if (empty($_SESSION['owner_id'])) {
        $_SESSION['owner_id'] = bin2hex(random_bytes(16));
        seed_samples($pdo, $_SESSION['owner_id']);
    }
    return $_SESSION['owner_id'];
}

function csrf_token(): string
{
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf'];
}

function e(string $s): string
{
    return htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/* ---------- validation ---------- */

/** @return array{0: array<string,string>, 1: array<string,mixed>} [errors, clean values] */
function validate_reading(mixed $in, ?DateTimeImmutable $now = null): array
{
    $now ??= new DateTimeImmutable('now', new DateTimeZone('UTC'));
    $in = is_array($in) ? $in : [];
    $errors = [];
    $clean = [];

    $str = static fn(string $k): string => isset($in[$k]) && is_scalar($in[$k]) ? trim((string)$in[$k]) : '';

    // Date and time
    $taken = $str('taken_at');
    $dt = DateTimeImmutable::createFromFormat('!Y-m-d\TH:i', $taken, new DateTimeZone('UTC'));
    if ($taken === '' || $dt === false || $dt->format('Y-m-d\TH:i') !== $taken) {
        $errors['taken_at'] = 'Enter a valid date and time.';
    } elseif ($dt > $now->modify('+14 hours')) { // 14 h slack covers client time zones
        $errors['taken_at'] = 'The date cannot be in the future.';
    } else {
        $clean['taken_at'] = $taken;
    }

    // Speeds
    foreach (['down_mbps' => 'Download', 'up_mbps' => 'Upload'] as $k => $label) {
        $raw = $str($k);
        if ($raw === '' || !is_numeric($raw) || (float)$raw < 0.1 || (float)$raw > 10000) {
            $errors[$k] = "$label must be a number from 0.1 to 10000 Mbps.";
        } else {
            $clean[$k] = round((float)$raw, 1);
        }
    }

    // Ping
    $ping = filter_var($str('ping_ms'), FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 2000]]);
    if ($ping === false) {
        $errors['ping_ms'] = 'Ping must be a whole number from 1 to 2000 ms.';
    } else {
        $clean['ping_ms'] = $ping;
    }

    // Text labels
    foreach (['isp' => 'ISP', 'location' => 'Location'] as $k => $label) {
        $v = $str($k);
        $len = preg_match_all('/./us', $v); // character count; false if the text is not valid UTF-8
        if ($len === false || $len < 1 || $len > 40 || preg_match('/[\x00-\x1F\x7F]/', $v)) {
            $errors[$k] = "$label must be 1 to 40 characters with no control characters.";
        } else {
            $clean[$k] = $v;
        }
    }

    // Method
    $method = $str('method');
    if (!in_array($method, METHODS, true)) {
        $errors['method'] = 'Method must be Manual or Browser.';
    } else {
        $clean['method'] = $method;
    }

    return [$errors, $clean];
}

function valid_date_filter(string $s): bool
{
    $d = DateTimeImmutable::createFromFormat('!Y-m-d', $s);
    return $d !== false && $d->format('Y-m-d') === $s;
}

/* ---------- request handler ---------- */

function find_reading(PDO $pdo, int $id): ?array
{
    $stmt = $pdo->prepare('SELECT * FROM readings WHERE id = ?');
    $stmt->execute([$id]);
    return $stmt->fetch() ?: null;
}

function public_record(array $r): array
{
    return [
        'id'        => (int)$r['id'],
        'taken_at'  => $r['taken_at'],
        'down_mbps' => (float)$r['down_mbps'],
        'up_mbps'   => (float)$r['up_mbps'],
        'ping_ms'   => (int)$r['ping_ms'],
        'isp'       => $r['isp'],
        'location'  => $r['location'],
        'method'    => $r['method'],
    ];
}

function reading_exists(PDO $pdo, string $owner, array $c, ?int $exceptId = null): bool
{
    $stmt = $pdo->prepare(
        'SELECT 1 FROM readings WHERE owner_id = ? AND taken_at = ? AND isp = ? AND location = ? AND id <> ?'
    );
    $stmt->execute([$owner, $c['taken_at'], $c['isp'], $c['location'], $exceptId ?? 0]);
    return (bool)$stmt->fetchColumn();
}

/** @return array{0:int, 1:array} [HTTP status, JSON payload] */
function handle_request(
    PDO $pdo,
    string $method,
    array $query,
    mixed $body,
    string $owner,
    string $csrfExpected,
    ?string $csrfGiven,
    ?DateTimeImmutable $now = null
): array {
    $method = strtoupper($method);

    if ($method === 'GET') {
        return list_readings($pdo, $query, $owner);
    }
    if (!in_array($method, ['POST', 'PUT', 'DELETE'], true)) {
        return [405, ['error' => 'Method not allowed.']];
    }

    // CSRF: every state-changing request must carry the session token.
    if ($csrfGiven === null || $csrfExpected === '' || !hash_equals($csrfExpected, $csrfGiven)) {
        return [403, ['error' => 'Invalid or missing CSRF token. Reload the page and try again.']];
    }

    if ($method === 'POST') {
        [$errors, $c] = validate_reading($body, $now);
        if ($errors) {
            return [422, ['error' => 'Please fix the highlighted problems.', 'errors' => $errors]];
        }
        if (reading_exists($pdo, $owner, $c)) {
            return [409, ['error' => 'A reading for that time, ISP and location already exists.']];
        }
        $stmt = $pdo->prepare(
            'INSERT INTO readings (owner_id, taken_at, down_mbps, up_mbps, ping_ms, isp, location, method)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([$owner, $c['taken_at'], $c['down_mbps'], $c['up_mbps'], $c['ping_ms'], $c['isp'], $c['location'], $c['method']]);
        return [201, ['record' => public_record(find_reading($pdo, (int)$pdo->lastInsertId()))]];
    }

    // PUT and DELETE need a valid id belonging to this session.
    $id = filter_var($query['id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    if ($id === false) {
        return [400, ['error' => 'A valid reading id is required.']];
    }
    $row = find_reading($pdo, $id);
    if ($row === null) {
        return [404, ['error' => 'Reading not found.']];
    }
    if (!hash_equals($row['owner_id'], $owner)) {
        return [403, ['error' => 'You do not own that reading.']];
    }

    if ($method === 'DELETE') {
        $pdo->prepare('DELETE FROM readings WHERE id = ? AND owner_id = ?')->execute([$id, $owner]);
        return [200, ['deleted' => $id]];
    }

    [$errors, $c] = validate_reading($body, $now);
    if ($errors) {
        return [422, ['error' => 'Please fix the highlighted problems.', 'errors' => $errors]];
    }
    if (reading_exists($pdo, $owner, $c, $id)) {
        return [409, ['error' => 'A reading for that time, ISP and location already exists.']];
    }
    $pdo->prepare(
        'UPDATE readings SET taken_at = ?, down_mbps = ?, up_mbps = ?, ping_ms = ?, isp = ?, location = ?, method = ?
         WHERE id = ? AND owner_id = ?'
    )->execute([$c['taken_at'], $c['down_mbps'], $c['up_mbps'], $c['ping_ms'], $c['isp'], $c['location'], $c['method'], $id, $owner]);
    return [200, ['record' => public_record(find_reading($pdo, $id))]];
}

function list_readings(PDO $pdo, array $query, string $owner): array
{
    $where = ['owner_id = ?'];
    $args = [$owner];

    foreach (['isp', 'location'] as $k) {
        $v = isset($query[$k]) && is_string($query[$k]) ? trim($query[$k]) : '';
        if ($v !== '') {
            $where[] = "$k = ?";
            $args[] = $v;
        }
    }
    foreach (['from' => '>=', 'to' => '<='] as $k => $op) {
        $v = isset($query[$k]) && is_string($query[$k]) ? trim($query[$k]) : '';
        if ($v === '') {
            continue;
        }
        if (!valid_date_filter($v)) {
            return [400, ['error' => "Invalid '$k' date. Use YYYY-MM-DD."]];
        }
        $where[] = "substr(taken_at, 1, 10) $op ?";
        $args[] = $v;
    }
    $sql = implode(' AND ', $where);

    $stmt = $pdo->prepare("SELECT * FROM readings WHERE $sql ORDER BY taken_at ASC, id ASC");
    $stmt->execute($args);
    $records = array_map('public_record', $stmt->fetchAll());

    $stmt = $pdo->prepare(
        "SELECT COUNT(*) n, AVG(down_mbps) avg_down, AVG(ping_ms) avg_ping, MAX(down_mbps) best, MIN(down_mbps) worst
         FROM readings WHERE $sql"
    );
    $stmt->execute($args);
    $s = $stmt->fetch();

    $stmt = $pdo->prepare('SELECT COUNT(*) FROM readings WHERE owner_id = ?');
    $stmt->execute([$owner]);
    $total = (int)$stmt->fetchColumn();

    $distinct = static function (string $col) use ($pdo, $owner): array {
        $st = $pdo->prepare("SELECT DISTINCT $col FROM readings WHERE owner_id = ? ORDER BY $col");
        $st->execute([$owner]);
        return $st->fetchAll(PDO::FETCH_COLUMN);
    };

    return [200, [
        'records'   => $records,
        'total'     => $total,
        'isps'      => $distinct('isp'),
        'locations' => $distinct('location'),
        'summary'   => (int)$s['n'] === 0 ? null : [
            'count'    => (int)$s['n'],
            'avg_down' => round((float)$s['avg_down'], 1),
            'avg_ping' => (int)round((float)$s['avg_ping']),
            'best'     => (float)$s['best'],
            'worst'    => (float)$s['worst'],
        ],
    ]];
}
