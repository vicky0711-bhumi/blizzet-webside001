<?php
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    echo json_encode(['ok' => false]);
    exit;
}

$raw = file_get_contents('php://input');
$body = json_decode((string)$raw, true);
if (!is_array($body)) {
    echo json_encode(['ok' => false]);
    exit;
}

$c2 = realpath(__DIR__ . '/../..') ?: dirname(__DIR__, 2);
$c3 = realpath(__DIR__ . '/../../..') ?: dirname(__DIR__, 3);
$rootDir = (is_file($c2 . '/.data/store.json') || is_file($c2 . '/.env'))
    ? $c2
    : ((is_file($c3 . '/.data/store.json') || is_file($c3 . '/.env') || basename($c2) === 'public') ? $c3 : $c2);

$storeFile = $rootDir . '/.data/store.json';
if (is_file($storeFile)) {
    $sessionId = trim(substr((string)($body['sessionId'] ?? ('chk_' . time())), 0, 80));
    $entry = [
        'id' => $sessionId,
        'email' => substr(trim((string)($body['email'] ?? '')), 0, 120),
        'customerName' => substr(trim((string)($body['customerName'] ?? '')), 0, 120),
        'phone' => substr(preg_replace('/\D/', '', (string)($body['phone'] ?? '')), 0, 15),
        'city' => substr(trim((string)($body['city'] ?? '')), 0, 80),
        'state' => substr(trim((string)($body['state'] ?? '')), 0, 80),
        'country' => substr(trim((string)($body['country'] ?? 'India')), 0, 60),
        'total' => max(0, round(floatval($body['total'] ?? 0), 2)),
        'items' => is_array($body['items'] ?? null) ? array_slice($body['items'], 0, 20) : [],
        'updatedAt' => gmdate('c'),
        'createdAt' => gmdate('c')
    ];

    $fp = @fopen($storeFile, 'c+');
    if ($fp && @flock($fp, LOCK_EX)) {
        $store = json_decode((string)stream_get_contents($fp), true);
        if (is_array($store)) {
            $list = is_array($store['abandonedCheckouts'] ?? null) ? $store['abandonedCheckouts'] : [];
            $updated = false;
            foreach ($list as &$existing) {
                if (($existing['id'] ?? '') === $sessionId) {
                    $entry['createdAt'] = $existing['createdAt'] ?? $entry['createdAt'];
                    $existing = $entry;
                    $updated = true;
                    break;
                }
            }
            unset($existing);
            if (!$updated) {
                array_unshift($list, $entry);
            }
            $store['abandonedCheckouts'] = array_slice($list, 0, 200);
            $encoded = json_encode($store, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            if ($encoded !== false) {
                ftruncate($fp, 0);
                rewind($fp);
                fwrite($fp, $encoded);
            }
        }
        flock($fp, LOCK_UN);
        fclose($fp);
    }
}

echo json_encode(['ok' => true]);
