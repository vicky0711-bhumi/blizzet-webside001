<?php
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

$query = trim((string)($_GET['orderId'] ?? ''));
if ($query === '') {
    http_response_code(400);
    echo json_encode(['error' => 'Please enter an Order ID or email address.']);
    exit;
}

$c2 = realpath(__DIR__ . '/../..') ?: dirname(__DIR__, 2);
$c3 = realpath(__DIR__ . '/../../..') ?: dirname(__DIR__, 3);
$rootDir = (is_file($c2 . '/.data/store.json') || is_file($c2 . '/.env'))
    ? $c2
    : ((is_file($c3 . '/.data/store.json') || is_file($c3 . '/.env') || basename($c2) === 'public') ? $c3 : $c2);

$storeFile = $rootDir . '/.data/store.json';
if (!is_file($storeFile)) {
    http_response_code(404);
    echo json_encode(['error' => 'Order not found.']);
    exit;
}

$store = json_decode((string)@file_get_contents($storeFile), true);
$orders = is_array($store['orders'] ?? null) ? $store['orders'] : [];
$qLower = strtolower($query);

$matched = null;
foreach ($orders as $o) {
    $oid = strtolower((string)($o['id'] ?? ''));
    $email = strtolower((string)($o['customer']['email'] ?? ''));
    if ($oid === $qLower || ($email !== '' && $email === $qLower)) {
        $matched = $o;
        break;
    }
}

if (!$matched) {
    http_response_code(404);
    echo json_encode(['error' => 'No order found matching "' . $query . '".']);
    exit;
}

// Return non-sensitive summary only
echo json_encode([
    'order' => [
        'id' => (string)($matched['id'] ?? ''),
        'createdAt' => (string)($matched['createdAt'] ?? gmdate('c')),
        'status' => (string)($matched['status'] ?? 'Confirmed'),
        'total' => floatval($matched['total'] ?? 0),
        'shippingMethodName' => (string)($matched['shippingMethodName'] ?? 'Economy'),
        'trackingNumber' => (string)($matched['trackingNumber'] ?? ''),
        'estimatedDelivery' => (string)($matched['estimatedDelivery'] ?? '3 to 5 business days'),
        'items' => is_array($matched['items'] ?? null) ? $matched['items'] : [],
        'customer' => [
            'fullName' => (string)($matched['customer']['fullName'] ?? 'Customer'),
            'city' => (string)($matched['customer']['city'] ?? ''),
            'state' => (string)($matched['customer']['state'] ?? '')
        ]
    ]
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
