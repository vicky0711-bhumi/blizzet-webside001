<?php
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$c2 = realpath(__DIR__ . '/../..') ?: dirname(__DIR__, 2);
$c3 = realpath(__DIR__ . '/../../..') ?: dirname(__DIR__, 3);
$rootDir = (is_file($c2 . '/.data/store.json') || is_file($c2 . '/.env'))
    ? $c2
    : ((is_file($c3 . '/.data/store.json') || is_file($c3 . '/.env') || basename($c2) === 'public') ? $c3 : $c2);

$storeFile = $rootDir . '/.data/store.json';
if (is_file($storeFile)) {
    $fp = @fopen($storeFile, 'c+');
    if ($fp && @flock($fp, LOCK_EX)) {
        $raw = stream_get_contents($fp);
        $store = json_decode((string)$raw, true);
        if (is_array($store)) {
            $store['sessionsTodayCount'] = intval($store['sessionsTodayCount'] ?? 0) + 1;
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
