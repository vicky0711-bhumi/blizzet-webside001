<?php
/**
 * Verify Cashfree Order or Payment Link status for Hostinger Shared Hosting (PHP)
 * Checks Cashfree PG API server-side and saves paid orders to .data/store.json.
 */
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store, no-cache, must-revalidate');

require_once __DIR__ . '/config.php';

$orderId = trim((string)($_GET['orderId'] ?? ''));
if ($orderId === '' || !preg_match('/^[A-Za-z0-9_-]{4,80}$/', $orderId)) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid or missing order ID.']);
    exit;
}

if (empty($CASHFREE_APP_ID) || empty($CASHFREE_SECRET_KEY)) {
    http_response_code(503);
    echo json_encode(['error' => 'Cashfree credentials are not configured yet.']);
    exit;
}

function cf_get_json(string $url, string $appId, string $secretKey, string $apiVersion): array {
    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_HTTPHEADER, [
        'Accept: application/json',
        'x-api-version: ' . $apiVersion,
        'x-client-id: ' . $appId,
        'x-client-secret: ' . $secretKey
    ]);
    curl_setopt($ch, CURLOPT_TIMEOUT, 15);
    $resp = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    return ['code' => $code, 'data' => json_decode((string)$resp, true)];
}

$verifyVersion = '2025-01-01';
$result = cf_get_json("$CASHFREE_API_ROOT/orders/$orderId", $CASHFREE_APP_ID, $CASHFREE_SECRET_KEY, $verifyVersion);
$orderStatus = '';
$paid = false;

if ($result['code'] < 400 && is_array($result['data'])) {
    $orderStatus = strtoupper((string)($result['data']['order_status'] ?? 'PENDING'));
    $paid = ($orderStatus === 'PAID');
} else {
    // Fallback: check Hosted Payment Link ID (LNK_{orderId})
    $linkRes = cf_get_json("$CASHFREE_API_ROOT/links/LNK_$orderId", $CASHFREE_APP_ID, $CASHFREE_SECRET_KEY, '2023-08-01');
    if ($linkRes['code'] < 400 && is_array($linkRes['data'])) {
        $linkStatus = strtoupper((string)($linkRes['data']['link_status'] ?? 'ACTIVE'));
        $orderStatus = $linkStatus;
        $paid = ($linkStatus === 'PAID');
    } else {
        http_response_code(404);
        echo json_encode(['error' => 'Could not verify order with Cashfree.']);
        exit;
    }
}

$dataDir = $cfRootDir . '/.data';
$pendingFile = $dataDir . '/pending_orders.json';
$storeFile = $dataDir . '/store.json';
$snapshot = null;

if (is_file($pendingFile)) {
    $pending = json_decode((string)@file_get_contents($pendingFile), true);
    if (is_array($pending) && isset($pending[$orderId])) {
        $snapshot = $pending[$orderId];
    }
}

if ($paid && $snapshot && is_file($storeFile)) {
    $fp = @fopen($storeFile, 'c+');
    if ($fp && @flock($fp, LOCK_EX)) {
        $store = json_decode((string)stream_get_contents($fp), true);
        if (is_array($store)) {
            $orders = is_array($store['orders'] ?? null) ? $store['orders'] : [];
            $exists = false;
            foreach ($orders as $o) {
                if (($o['id'] ?? '') === $orderId) {
                    $exists = true;
                    break;
                }
            }
            if (!$exists) {
                $newOrder = [
                    'id' => $orderId,
                    'createdAt' => $snapshot['createdAt'] ?? gmdate('c'),
                    'items' => $snapshot['items'] ?? [],
                    'subtotal' => floatval($snapshot['subtotal'] ?? 0),
                    'discount' => floatval($snapshot['discount'] ?? 0),
                    'shippingFee' => floatval($snapshot['shippingFee'] ?? 0),
                    'total' => floatval($snapshot['total'] ?? 0),
                    'shippingMethodName' => (string)($snapshot['shippingMethodName'] ?? 'Economy'),
                    'customer' => $snapshot['customer'] ?? [],
                    'status' => 'Confirmed',
                    'paymentStatus' => 'Paid',
                    'paymentProvider' => 'Cashfree',
                    'estimatedDelivery' => '3 to 5 business days'
                ];
                array_unshift($orders, $newOrder);
                $store['orders'] = $orders;
                $encoded = json_encode($store, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
                if ($encoded !== false) {
                    ftruncate($fp, 0);
                    rewind($fp);
                    fwrite($fp, $encoded);
                }
            }
        }
        flock($fp, LOCK_UN);
        fclose($fp);
    }
}

echo json_encode([
    'paid' => $paid,
    'orderStatus' => $orderStatus,
    'orderId' => $orderId,
    'orderSnapshot' => $snapshot
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
