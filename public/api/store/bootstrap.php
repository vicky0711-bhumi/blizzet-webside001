<?php
/**
 * Blizzet Public Store Bootstrap for Hostinger Shared Hosting (PHP)
 * Serves live catalog, collections, banners, menus, promos, shipping & settings
 * directly from .data/store.json (never exposes credentials or private tokens).
 */
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store, no-cache, must-revalidate');

$c2 = realpath(__DIR__ . '/../..') ?: dirname(__DIR__, 2);
$c3 = realpath(__DIR__ . '/../../..') ?: dirname(__DIR__, 3);
$rootDir = (is_file($c2 . '/.data/store.json') || is_file($c2 . '/.env'))
    ? $c2
    : ((is_file($c3 . '/.data/store.json') || is_file($c3 . '/.env') || basename($c2) === 'public') ? $c3 : $c2);

$storeFile = $rootDir . '/.data/store.json';
if (!is_file($storeFile)) {
    http_response_code(404);
    echo json_encode(['error' => 'Store data not found.']);
    exit;
}

$store = json_decode((string)@file_get_contents($storeFile), true);
if (!is_array($store)) {
    http_response_code(500);
    echo json_encode(['error' => 'Invalid store data.']);
    exit;
}

$orderIds = ['col-jackets', 'col-sweaters', 'col-coord-sets', 'col-bogo'];
$orderHandles = ['jackets-coats', 'sweaters-pullovers', 'womens-coord-sets', 'buy-1-get-1-free'];

$products = array_values(array_filter(is_array($store['products'] ?? null) ? $store['products'] : [], function ($p) {
    $status = strtolower((string)($p['status'] ?? 'active'));
    return $status === 'active' && ($p['publishedOnOnlineStore'] ?? true) !== false;
}));

$collections = array_values(array_filter(is_array($store['collections'] ?? null) ? $store['collections'] : [], function ($c) {
    return ($c['publishedOnOnlineStore'] ?? true) !== false;
}));
usort($collections, function ($a, $b) use ($orderIds, $orderHandles) {
    $ra = array_search(strtolower((string)($a['id'] ?? '')), $orderIds, true);
    if ($ra === false) $ra = array_search(strtolower((string)($a['handle'] ?? '')), $orderHandles, true);
    if ($ra === false) $ra = 999;
    $rb = array_search(strtolower((string)($b['id'] ?? '')), $orderIds, true);
    if ($rb === false) $rb = array_search(strtolower((string)($b['handle'] ?? '')), $orderHandles, true);
    if ($rb === false) $rb = 999;
    return $ra <=> $rb;
});

$banners = array_values(array_filter(is_array($store['banners'] ?? null) ? $store['banners'] : [], fn($b) => ($b['enabled'] ?? true) !== false));
$promoBar = array_values(array_filter(is_array($store['promoBarItems'] ?? null) ? $store['promoBarItems'] : [], fn($i) => ($i['active'] ?? true) !== false));
$promos = array_values(array_filter(is_array($store['promos'] ?? null) ? $store['promos'] : [], fn($p) => ($p['active'] ?? true) !== false));
$autoBundles = array_values(array_filter(is_array($store['autoBundles'] ?? null) ? $store['autoBundles'] : [], fn($b) => ($b['active'] ?? true) !== false));

$settings = is_array($store['settings'] ?? null) ? $store['settings'] : [];
unset($settings['cashfree']); // Never expose payment gateway secrets publicly
if (isset($settings['shippingMethods']) && is_array($settings['shippingMethods'])) {
    $settings['shippingMethods'] = array_values(array_filter($settings['shippingMethods'], fn($m) => ($m['enabled'] ?? true) !== false));
}

$prefs = is_array($store['preferences'] ?? null) ? $store['preferences'] : [];
$publicPrefs = [
    'privateMode' => !empty($prefs['privateMode']),
    'b2bOnly' => !empty($prefs['b2bOnly']),
    'socialImage' => (string)($prefs['socialImage'] ?? ''),
    'seoTitle' => (string)($prefs['seoTitle'] ?? ''),
    'seoDescription' => (string)($prefs['seoDescription'] ?? ''),
    'autoHreflang' => ($prefs['autoHreflang'] ?? true) !== false,
    'autoRedirectRegion' => ($prefs['autoRedirectRegion'] ?? true) !== false,
    'autoRedirectLanguage' => !empty($prefs['autoRedirectLanguage'])
];

$rawPixels = is_array($store['pixels'] ?? null) ? $store['pixels'] : [];
$fbPublic = [];
foreach (($rawPixels['facebook'] ?? []) as $px) {
    if (($px['enabled'] ?? true) === false) continue;
    $fbPublic[] = [
        'id' => (string)($px['id'] ?? ''),
        'name' => (string)($px['name'] ?? ''),
        'pixelId' => (string)($px['pixelId'] ?? ''),
        'enabled' => true,
        'pageMode' => (string)($px['pageMode'] ?? 'all'),
        'pages' => is_array($px['pages'] ?? null) ? $px['pages'] : []
    ];
}
$gPublic = [];
foreach (($rawPixels['google'] ?? []) as $gpx) {
    if (($gpx['enabled'] ?? true) === false) continue;
    $gPublic[] = [
        'id' => (string)($gpx['id'] ?? ''),
        'name' => (string)($gpx['name'] ?? ''),
        'measurementId' => (string)($gpx['measurementId'] ?? ''),
        'adsId' => (string)($gpx['adsId'] ?? ''),
        'conversionLabel' => (string)($gpx['conversionLabel'] ?? ''),
        'enabled' => true,
        'pageMode' => (string)($gpx['pageMode'] ?? 'all'),
        'pages' => is_array($gpx['pages'] ?? null) ? $gpx['pages'] : []
    ];
}

echo json_encode([
    'version' => filemtime($storeFile) ?: time(),
    'liveEvents' => false,
    'products' => $products,
    'collections' => $collections,
    'banners' => $banners,
    'menus' => array_values(is_array($store['menus'] ?? null) ? $store['menus'] : []),
    'promoBarItems' => $promoBar,
    'promos' => $promos,
    'autoBundles' => $autoBundles,
    'settings' => $settings,
    'preferences' => $publicPrefs,
    'pixels' => ['facebook' => $fbPublic, 'google' => $gPublic]
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
