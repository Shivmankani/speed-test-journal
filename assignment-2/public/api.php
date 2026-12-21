<?php
declare(strict_types=1);
require __DIR__ . '/../src/bootstrap.php';

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

try {
    start_session();
    $pdo = db();
    $owner = current_owner($pdo);

    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    $body = null;
    if (in_array($method, ['POST', 'PUT'], true)) {
        $decoded = json_decode(file_get_contents('php://input') ?: '', true);
        if (!is_array($decoded)) {
            http_response_code(400);
            echo json_encode(['error' => 'Request body must be valid JSON.']);
            exit;
        }
        $body = $decoded;
    }

    [$status, $payload] = handle_request(
        $pdo, $method, $_GET, $body, $owner,
        csrf_token(), $_SERVER['HTTP_X_CSRF_TOKEN'] ?? null
    );
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log($e->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'Server error. Please try again.']);
}
