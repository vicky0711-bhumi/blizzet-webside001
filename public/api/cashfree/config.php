<?php
/**
 * Cashfree Payment Gateway Dynamic Configuration for Hostinger PHP Hosting
 * Reads credentials dynamically from store settings or .env / database
 */

// Resolve root directory (supports both public_html/api/cashfree and public_html/public/api/cashfree)
$candidate2 = realpath(__DIR__ . '/../..') ?: dirname(__DIR__, 2);
$candidate3 = realpath(__DIR__ . '/../../..') ?: dirname(__DIR__, 3);
if (is_file($candidate2 . '/.data/store.json') || is_file($candidate2 . '/.env')) {
    $cfRootDir = $candidate2;
} elseif (is_file($candidate3 . '/.data/store.json') || is_file($candidate3 . '/.env')) {
    $cfRootDir = $candidate3;
} elseif (basename($candidate2) === 'public') {
    $cfRootDir = $candidate3;
} else {
    $cfRootDir = $candidate2;
}

// 1. Load .env if present
$envFile = $cfRootDir . '/.env';
if (file_exists($envFile)) {
    $lines = file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    foreach ($lines as $line) {
        if (strpos(trim($line), '#') === 0) continue;
        if (strpos($line, '=') !== false) {
            list($key, $val) = explode('=', $line, 2);
            $key = trim($key);
            $val = trim($val);
            if (!isset($_ENV[$key])) {
                $_ENV[$key] = $val;
                putenv("$key=$val");
            }
        }
    }
}

// 2. Read from store.json settings if stored via Admin Panel
$storeDbFile = $cfRootDir . '/.data/store.json';
$dbCashfree = [];
if (file_exists($storeDbFile)) {
    $storeJson = json_decode(file_get_contents($storeDbFile), true);
    if (!empty($storeJson['settings']['cashfree'])) {
        $dbCashfree = $storeJson['settings']['cashfree'];
    }
}

$envMode = getenv('CASHFREE_MODE') ?: (getenv('CASHFREE_ENV') ?: '');
$CASHFREE_MODE = !empty($dbCashfree['mode']) ? trim((string)$dbCashfree['mode']) : ($envMode !== '' ? trim($envMode) : 'PROD');
$CASHFREE_APP_ID = !empty($dbCashfree['appId']) ? trim((string)$dbCashfree['appId']) : trim((string)(getenv('CASHFREE_APP_ID') ?: ''));
$CASHFREE_SECRET_KEY = !empty($dbCashfree['secretKey']) ? trim((string)$dbCashfree['secretKey']) : trim((string)(getenv('CASHFREE_SECRET_KEY') ?: ''));

$CASHFREE_API_ROOT = (strtolower($CASHFREE_MODE) === 'test' || strtolower($CASHFREE_MODE) === 'sandbox')
    ? 'https://sandbox.cashfree.com/pg'
    : 'https://api.cashfree.com/pg';

// Match server.ts: 2022-01-01 returns a direct hosted payment_link URL from POST /pg/orders
$CASHFREE_API_VERSION = '2022-01-01';
$CASHFREE_LINKS_API_VERSION = '2023-08-01';
