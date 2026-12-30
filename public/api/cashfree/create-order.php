<?php
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method Not Allowed']);
    exit;
}

require_once __DIR__ . '/config.php';

if (empty($CASHFREE_APP_ID) || empty($CASHFREE_SECRET_KEY)) {
    http_response_code(503);
    echo json_encode([
        'code' => 'CASHFREE_NOT_CONFIGURED',
        'error' => 'Cashfree API keys are not configured yet. Please add your CASHFREE_APP_ID and CASHFREE_SECRET_KEY in .env or api/cashfree/config.php.'
    ]);
    exit;
}

$rawInput = file_get_contents('php://input');
$data = json_decode($rawInput, true);

if (!is_array($data) || empty($data['items'])) {
    http_response_code(400);
    echo json_encode(['error' => 'Cart is empty or invalid payload.']);
    exit;
}

// Read store database to verify product prices
if (empty($storeDbFile)) {
    $storeDbFile = __DIR__ . '/../../.data/store.json';
}
$catalog = [];
if (file_exists($storeDbFile)) {
    $storeJson = json_decode(file_get_contents($storeDbFile), true);
    if (!empty($storeJson['products'])) {
        foreach ($storeJson['products'] as $p) {
            if (!empty($p['id'])) {
                $catalog[$p['id']] = $p;
            }
        }
    }
}

$subtotal = 0;
$itemsCount = 0;
foreach ($data['items'] as $it) {
    $pid = $it['productId'] ?? '';
    $qty = max(1, intval($it['quantity'] ?? 1));
    $price = 399; // default fallback
    if (isset($catalog[$pid]['price'])) {
        $price = floatval($catalog[$pid]['price']);
    }
    $subtotal += ($price * $qty);
    $itemsCount += $qty;
}

// Shipping fee
$shippingFee = 0;
if (!empty($data['shippingMethod']['price'])) {
    $shippingFee = max(0, floatval($data['shippingMethod']['price']));
}

// Discounts
$discount = 0;
$orderAmount = max(1, round($subtotal + $shippingFee - $discount, 2));

$customer = $data['customer'] ?? [];
$phone = preg_replace('/[^0-9]/', '', $customer['phone'] ?? '9876543210');
if (strlen($phone) > 10) {
    $phone = substr($phone, -10);
}
if (strlen($phone) < 10) {
    $phone = '9876543210';
}

$email = filter_var($customer['email'] ?? '', FILTER_VALIDATE_EMAIL) ?: 'order@blizzet.shop';
$firstName = trim($customer['firstName'] ?? 'Customer');
$lastName = trim($customer['lastName'] ?? '');
$fullName = trim("$firstName $lastName") ?: 'Valued Customer';

$orderId = 'BLZ_' . date('YmdHis') . '_' . substr(bin2hex(random_bytes(3)), 0, 4);
$customerId = 'CUST_' . substr(md5($email . $phone), 0, 12);

$host = $_SERVER['HTTP_HOST'] ?? 'blizzet.shop';
$forwardedProto = strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? ''));
$isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
    || $forwardedProto === 'https'
    || (stripos($host, 'localhost') === false && stripos($host, '127.0.0.1') === false);
$protocol = $isHttps ? 'https' : 'http';
$returnUrl = "$protocol://$host/?cashfree_order_id={order_id}";

$payload = [
    'order_id' => $orderId,
    'order_amount' => $orderAmount,
    'order_currency' => 'INR',
    'customer_details' => [
        'customer_id' => $customerId,
        'customer_name' => $fullName,
        'customer_email' => $email,
        'customer_phone' => $phone
    ],
    'order_meta' => [
        'return_url' => $returnUrl
    ],
    'order_note' => "Blizzet order $orderId"
];

$ch = curl_init("$CASHFREE_API_ROOT/orders");
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
curl_setopt($ch, CURLOPT_HTTPHEADER, [
    'Content-Type: application/json',
    'Accept: application/json',
    'x-api-version: ' . $CASHFREE_API_VERSION,
    'x-client-id: ' . $CASHFREE_APP_ID,
    'x-client-secret: ' . $CASHFREE_SECRET_KEY,
    'x-request-id: ' . bin2hex(random_bytes(8))
]);
curl_setopt($ch, CURLOPT_TIMEOUT, 20);

$response = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
$curlError = curl_error($ch);
curl_close($ch);

if ($curlError) {
    http_response_code(502);
    echo json_encode([
        'code' => 'CASHFREE_CURL_ERROR',
        'error' => "Network error connecting to Cashfree: $curlError"
    ]);
    exit;
}

$cfData = json_decode($response, true);
if ($httpCode >= 400 || !is_array($cfData)) {
    http_response_code($httpCode >= 400 && $httpCode < 500 ? 400 : 502);
    $msg = $cfData['message'] ?? 'Unable to create Cashfree payment order. Please verify API credentials.';
    echo json_encode([
        'code' => 'CASHFREE_REJECTED',
        'error' => $msg,
        'details' => $cfData
    ]);
    exit;
}

function is_trusted_cashfree_url(string $url): bool {
    $parsed = parse_url($url);
    if (!is_array($parsed) || strtolower($parsed['scheme'] ?? '') !== 'https') {
        return false;
    }
    $host = strtolower($parsed['host'] ?? '');
    return $host === 'cashfree.com'
        || substr($host, -13) === '.cashfree.com'
        || $host === 'cashfree.in'
        || substr($host, -12) === '.cashfree.in';
}

function extract_cashfree_hosted_url(array $cfData): string {
    $candidates = [
        $cfData['payment_link'] ?? '',
        $cfData['payment_url'] ?? '',
        $cfData['link_url'] ?? '',
        $cfData['payment_links']['web'] ?? '',
        $cfData['payments']['web'] ?? '',
        $cfData['payments']['redirect_url'] ?? '',
        $cfData['data']['url'] ?? '',
        $cfData['redirect_url'] ?? '',
        $cfData['url'] ?? ''
    ];
    foreach ($candidates as $cand) {
        if (is_string($cand) && $cand !== '' && is_trusted_cashfree_url($cand)) {
            return $cand;
        }
    }
    return '';
}

// Extract real hosted checkout link (never route payment_session_id to /forms/)
$redirectUrl = extract_cashfree_hosted_url($cfData);

// Fallback: if /pg/orders returned payment_session_id without a direct payment_link,
// create a proper Cashfree Hosted Payment Link via POST /pg/links (2023-08-01).
if ($redirectUrl === '') {
    $linkPayload = [
        'link_id' => 'LNK_' . $orderId,
        'link_amount' => $orderAmount,
        'link_currency' => 'INR',
        'link_purpose' => "Blizzet order $orderId",
        'customer_details' => [
            'customer_name' => $fullName,
            'customer_email' => $email,
            'customer_phone' => $phone
        ],
        'link_notify' => [
            'send_sms' => false,
            'send_email' => false
        ],
        'link_meta' => [
            'return_url' => "$protocol://$host/?cashfree_order_id=$orderId"
        ]
    ];

    $lch = curl_init("$CASHFREE_API_ROOT/links");
    curl_setopt($lch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($lch, CURLOPT_POST, true);
    curl_setopt($lch, CURLOPT_POSTFIELDS, json_encode($linkPayload));
    curl_setopt($lch, CURLOPT_HTTPHEADER, [
        'Content-Type: application/json',
        'Accept: application/json',
        'x-api-version: ' . ($CASHFREE_LINKS_API_VERSION ?? '2023-08-01'),
        'x-client-id: ' . $CASHFREE_APP_ID,
        'x-client-secret: ' . $CASHFREE_SECRET_KEY,
        'x-request-id: ' . bin2hex(random_bytes(8))
    ]);
    curl_setopt($lch, CURLOPT_TIMEOUT, 20);
    $linkResp = curl_exec($lch);
    $linkCode = curl_getinfo($lch, CURLINFO_HTTP_CODE);
    curl_close($lch);

    $linkData = json_decode((string)$linkResp, true);
    if ($linkCode < 400 && is_array($linkData)) {
        $redirectUrl = extract_cashfree_hosted_url($linkData);
    }
}

if (empty($redirectUrl)) {
    http_response_code(502);
    echo json_encode([
        'code' => 'NO_PAYMENT_URL',
        'error' => 'Cashfree did not return a hosted checkout URL. Please check your Cashfree credentials and mode in Admin Settings.'
    ]);
    exit;
}

// Save pending order snapshot inside protected .data/ directory so verify-order.php can persist confirmed orders
$dataDir = (isset($cfRootDir) ? $cfRootDir : dirname(__DIR__, 2)) . '/.data';
if (!is_dir($dataDir)) @mkdir($dataDir, 0750, true);
$pendingFile = $dataDir . '/pending_orders.json';
$pendingMap = [];
if (is_file($pendingFile)) {
    $decodedPending = json_decode((string)@file_get_contents($pendingFile), true);
    if (is_array($decodedPending)) $pendingMap = $decodedPending;
}
if (count($pendingMap) > 200) {
    $pendingMap = array_slice($pendingMap, -150, null, true);
}
$pendingMap[$orderId] = [
    'createdAt' => gmdate('c'),
    'subtotal' => $subtotal,
    'discount' => $discount,
    'shippingFee' => $shippingFee,
    'shippingMethodName' => (string)($data['shippingMethod']['name'] ?? 'Economy'),
    'total' => $orderAmount,
    'customer' => [
        'fullName' => $fullName,
        'email' => $email,
        'phone' => $phone,
        'address' => trim(($customer['address'] ?? '') . (!empty($customer['apartment']) ? ', ' . $customer['apartment'] : '')),
        'city' => (string)($customer['city'] ?? ''),
        'state' => (string)($customer['state'] ?? ''),
        'postalCode' => (string)($customer['pinCode'] ?? '')
    ],
    'items' => array_map(function ($it) {
        return [
            'productId' => (string)($it['productId'] ?? ''),
            'quantity' => max(1, intval($it['quantity'] ?? 1)),
            'selectedSize' => (string)($it['selectedSize'] ?? ''),
            'selectedColor' => (string)($it['selectedColor'] ?? '')
        ];
    }, $data['items'])
];
@file_put_contents($pendingFile, json_encode($pendingMap, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), LOCK_EX);

echo json_encode([
    'orderId' => $orderId,
    'linkUrl' => $redirectUrl,
    'flow' => 'hosted_order',
    'amount' => $orderAmount,
    'subtotal' => $subtotal,
    'shippingFee' => $shippingFee
]);
