<?php
declare(strict_types=1);
// Usage: php tests/run_tests.php
// Exercises the same handler that public/api.php uses, against a throwaway in-memory SQLite database.
require __DIR__ . '/../src/bootstrap.php';

$pass = 0; $fail = 0;
function check(string $name, bool $ok, string $detail = ''): void {
    global $pass, $fail;
    $ok ? $pass++ : $fail++;
    echo ($ok ? "PASS  " : "FAIL  ") . $name . ($ok || $detail === '' ? '' : "  -> $detail") . "\n";
}

$pdo = db(':memory:');
$alice = 'owner-alice'; $bob = 'owner-bob';
$tok = 'test-csrf-token';
seed_samples($pdo, $alice);
seed_samples($pdo, $bob);
$now = new DateTimeImmutable('2026-11-20 12:00', new DateTimeZone('UTC'));

$good = ['taken_at' => '2026-11-19T10:00', 'down_mbps' => '40.5', 'up_mbps' => '10', 'ping_ms' => '30',
         'isp' => 'PTCL', 'location' => 'Library', 'method' => 'Manual'];

// 1. Invalid / missing input is rejected by the server (422) and nothing is stored.
[$s, $r] = handle_request($pdo, 'POST', [], ['isp' => ''], $alice, $tok, $tok, $now);
check('1a missing fields -> 422 with field errors', $s === 422 && isset($r['errors']['down_mbps'], $r['errors']['isp'], $r['errors']['taken_at']), "status $s");
[$s, $r] = handle_request($pdo, 'POST', [], array_merge($good, ['down_mbps' => '-5', 'ping_ms' => '99999', 'method' => 'Telepathy']), $alice, $tok, $tok, $now);
check('1b out-of-range values -> 422', $s === 422 && isset($r['errors']['down_mbps'], $r['errors']['ping_ms'], $r['errors']['method']), "status $s");
[$s, $r] = handle_request($pdo, 'POST', [], array_merge($good, ['taken_at' => '2026-12-31T10:00']), $alice, $tok, $tok, $now);
check('1c future date -> 422', $s === 422 && isset($r['errors']['taken_at']), "status $s");
[$s, $r] = handle_request($pdo, 'POST', [], array_merge($good, ['isp' => ['x']]), $alice, $tok, $tok, $now);
check('1d array instead of text -> 422', $s === 422 && isset($r['errors']['isp']), "status $s");

// 2. Successful create, then successful update.
[$s, $r] = handle_request($pdo, 'POST', [], $good, $alice, $tok, $tok, $now);
$id = $r['record']['id'] ?? 0;
check('2a valid create -> 201', $s === 201 && $id > 0, "status $s");
[$s, $r] = handle_request($pdo, 'PUT', ['id' => (string)$id], array_merge($good, ['down_mbps' => '55.2', 'location' => 'Hostel']), $alice, $tok, $tok, $now);
check('2b successful update -> 200 with new values', $s === 200 && $r['record']['down_mbps'] === 55.2 && $r['record']['location'] === 'Hostel', "status $s");

// 3. Unauthorized or invalid operations.
[$s] = handle_request($pdo, 'PUT', ['id' => (string)$id], $good, $bob, $tok, $tok, $now);
check('3a other session cannot update -> 403', $s === 403, "status $s");
[$s] = handle_request($pdo, 'DELETE', ['id' => (string)$id], [], $bob, $tok, $tok, $now);
check('3b other session cannot delete -> 403', $s === 403, "status $s");
check('3c record still exists after refused delete', find_reading($pdo, $id) !== null);
[$s] = handle_request($pdo, 'POST', [], $good, $alice, $tok, 'forged-token', $now);
check('3d wrong CSRF token -> 403', $s === 403, "status $s");
[$s] = handle_request($pdo, 'DELETE', ['id' => (string)$id], [], $alice, $tok, null, $now);
check('3e missing CSRF token -> 403', $s === 403, "status $s");
[$s] = handle_request($pdo, 'PUT', ['id' => '999999'], $good, $alice, $tok, $tok, $now);
check('3f unknown id -> 404', $s === 404, "status $s");
[$s] = handle_request($pdo, 'DELETE', ['id' => 'abc'], [], $alice, $tok, $tok, $now);
check('3g non-numeric id -> 400', $s === 400, "status $s");
[$s] = handle_request($pdo, 'PATCH', [], [], $alice, $tok, $tok, $now);
check('3h unsupported method -> 405', $s === 405, "status $s");

// 4. Duplicates, filtering, injection safety, owner isolation, delete.
[$s] = handle_request($pdo, 'POST', [], array_merge($good, ['taken_at' => '2026-10-01T09:00', 'isp' => 'PTCL', 'location' => 'Hostel']), $alice, $tok, $tok, $now);
check('4a duplicate time+ISP+location -> 409', $s === 409, "status $s");
[$s, $r] = handle_request($pdo, 'GET', ['isp' => 'Nayatel'], null, $alice, $tok, null, $now);
check('4b ISP filter returns only Nayatel rows', $s === 200 && count($r['records']) === 2 && $r['summary']['count'] === 2, "status $s");
[$s, $r] = handle_request($pdo, 'GET', ['isp' => "' OR 1=1 --"], null, $alice, $tok, null, $now);
check('4c SQL injection string is treated as plain text (0 rows)', $s === 200 && count($r['records']) === 0 && $r['summary'] === null);
[$s] = handle_request($pdo, 'GET', ['from' => 'not-a-date'], null, $alice, $tok, null, $now);
check('4d invalid date filter -> 400', $s === 400, "status $s");
[$s, $r] = handle_request($pdo, 'GET', [], null, $bob, $tok, null, $now);
check('4e each owner sees only their own rows', $s === 200 && $r['total'] === 6, 'total ' . ($r['total'] ?? '?'));
[$s, $r] = handle_request($pdo, 'POST', [], array_merge($good, ['isp' => '<script>alert(1)</script>', 'taken_at' => '2026-11-18T08:00']), $alice, $tok, $tok, $now);
check('4f markup is stored as plain text (encoded on output)', $s === 201 && $r['record']['isp'] === '<script>alert(1)</script>');
check('4g e() encodes markup for HTML output', e('<script>alert(1)</script>') === '&lt;script&gt;alert(1)&lt;/script&gt;');
[$s] = handle_request($pdo, 'DELETE', ['id' => (string)$id], [], $alice, $tok, $tok, $now);
check('4h owner can delete -> 200 and row is gone', $s === 200 && find_reading($pdo, $id) === null, "status $s");

echo "\n$pass passed, $fail failed\n";
exit($fail === 0 ? 0 : 1);
