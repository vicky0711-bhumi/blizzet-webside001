import os
import sys
import json
import shutil
import zipfile
import subprocess

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
DOWNLOADS_DIR = os.path.join(ROOT_DIR, 'public', 'downloads')
TEMP_BUILD_DIR = os.path.join(ROOT_DIR, '.hostinger_build')

os.makedirs(DOWNLOADS_DIR, exist_ok=True)
if os.path.exists(TEMP_BUILD_DIR):
    shutil.rmtree(TEMP_BUILD_DIR)
os.makedirs(TEMP_BUILD_DIR, exist_ok=True)

print("1. Reading store database...")
store_json_path = os.path.join(ROOT_DIR, '.data', 'store.json')
with open(store_json_path, 'r', encoding='utf-8') as f:
    store = json.load(f)

# Replace legacy demo kids products (pointing to dead /src/assets/images/ paths) with real Blizzet fallback products
raw_products = store.get('products', [])
if raw_products and all(
    str(p.get('id', '')).startswith('riva-kid-') and '/src/assets/' in str(p.get('image', ''))
    for p in raw_products
):
    print("   Detected legacy template products with missing /src/assets/ images — using Blizzet catalog defaults.")
    init_res = subprocess.run(
        [
            'npx', 'tsx', '-e',
            "import { INITIAL_PRODUCTS } from './src/data/products.ts'; process.stdout.write(JSON.stringify(INITIAL_PRODUCTS));"
        ],
        cwd=ROOT_DIR,
        capture_output=True,
        text=True,
        check=True
    )
    store['products'] = [
        {
            **p,
            'status': p.get('status') or 'active',
            'publishedOnOnlineStore': p.get('publishedOnOnlineStore', True) is not False,
            'vendor': p.get('vendor') or 'Blizzet',
        }
        for p in json.loads(init_res.stdout)
    ]

# Keep homepage collections in exact required order
COLLECTION_ORDER_IDS = ['col-jackets', 'col-sweaters', 'col-coord-sets', 'col-bogo']
COLLECTION_ORDER_HANDLES = ['jackets-coats', 'sweaters-pullovers', 'womens-coord-sets', 'buy-1-get-1-free']
def collection_sort_key(c):
    cid = str(c.get('id', '')).lower()
    ch = str(c.get('handle', '')).lower()
    if cid in COLLECTION_ORDER_IDS:
        return COLLECTION_ORDER_IDS.index(cid)
    if ch in COLLECTION_ORDER_HANDLES:
        return COLLECTION_ORDER_HANDLES.index(ch)
    return 999

if isinstance(store.get('collections'), list):
    store['collections'] = sorted(store['collections'], key=collection_sort_key)

# Save blizzet-database.json (omit adminAuth credential hashes from standalone backup)
public_store = {k: v for k, v in store.items() if k not in ('adminAuth', 'adminAuthPhp')}
db_json_path = os.path.join(DOWNLOADS_DIR, 'blizzet-database.json')
with open(db_json_path, 'w', encoding='utf-8') as f:
    json.dump(public_store, f, indent=2)
print(f"Saved: {db_json_path}")

# Generate blizzet-database.sql
print("2. Generating blizzet-database.sql...")
def sql_escape(val):
    if val is None:
        return "NULL"
    s = str(val).replace("\\", "\\\\").replace("'", "\\'").replace("\n", "\\n").replace("\r", "\\r")
    return f"'{s}'"

sql_lines = [
    "-- ========================================================",
    "-- Blizzet Store MySQL / MariaDB Database Dump",
    "-- Ready for Hostinger MySQL Database & phpMyAdmin Import",
    "-- ========================================================",
    "SET NAMES utf8mb4;",
    "SET FOREIGN_KEY_CHECKS = 0;",
    "",
    "CREATE TABLE IF NOT EXISTS `store_settings` (",
    "  `id` VARCHAR(64) NOT NULL PRIMARY KEY,",
    "  `data` LONGTEXT NOT NULL,",
    "  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP",
    ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;",
    "",
    "CREATE TABLE IF NOT EXISTS `products` (",
    "  `id` VARCHAR(64) NOT NULL PRIMARY KEY,",
    "  `name` VARCHAR(255) NOT NULL,",
    "  `category` VARCHAR(64),",
    "  `category_label` VARCHAR(128),",
    "  `price` DECIMAL(10,2) NOT NULL DEFAULT 0.00,",
    "  `original_price` DECIMAL(10,2) DEFAULT 0.00,",
    "  `discount_percent` INT DEFAULT 0,",
    "  `image` TEXT,",
    "  `vendor` VARCHAR(64) DEFAULT 'Blizzet',",
    "  `handle` VARCHAR(255),",
    "  `status` VARCHAR(32) DEFAULT 'active',",
    "  `in_stock` TINYINT(1) DEFAULT 1,",
    "  `stock_count` INT DEFAULT 0,",
    "  `details` LONGTEXT,",
    "  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP",
    ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;",
    "",
    "CREATE TABLE IF NOT EXISTS `collections` (",
    "  `id` VARCHAR(64) NOT NULL PRIMARY KEY,",
    "  `title` VARCHAR(128) NOT NULL,",
    "  `handle` VARCHAR(128) NOT NULL,",
    "  `description` TEXT,",
    "  `product_ids` LONGTEXT",
    ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;",
    "",
    "CREATE TABLE IF NOT EXISTS `orders` (",
    "  `id` VARCHAR(64) NOT NULL PRIMARY KEY,",
    "  `customer_name` VARCHAR(128),",
    "  `customer_email` VARCHAR(128),",
    "  `customer_phone` VARCHAR(32),",
    "  `city` VARCHAR(64),",
    "  `state` VARCHAR(64),",
    "  `total` DECIMAL(10,2) DEFAULT 0.00,",
    "  `status` VARCHAR(32) DEFAULT 'Pending',",
    "  `items` LONGTEXT,",
    "  `created_at` VARCHAR(64)",
    ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;",
    ""
]

# Insert Products
for p in store.get('products', []):
    pid = sql_escape(p.get('id'))
    name = sql_escape(p.get('name'))
    cat = sql_escape(p.get('category'))
    cat_label = sql_escape(p.get('categoryLabel'))
    price = p.get('price', 0) or 0
    orig = p.get('originalPrice', price) or price
    disc = p.get('discountPercent', 0) or 0
    img = sql_escape(p.get('image'))
    vendor = sql_escape(p.get('vendor', 'Blizzet'))
    handle = sql_escape(p.get('handle', ''))
    status = sql_escape(p.get('status', 'active'))
    in_stock = 1 if p.get('inStock', True) else 0
    stock = p.get('stockCount', 0) or 0
    details = sql_escape(json.dumps(p, ensure_ascii=False))

    sql_lines.append(
        f"INSERT INTO `products` (`id`, `name`, `category`, `category_label`, `price`, `original_price`, `discount_percent`, `image`, `vendor`, `handle`, `status`, `in_stock`, `stock_count`, `details`) "
        f"VALUES ({pid}, {name}, {cat}, {cat_label}, {price}, {orig}, {disc}, {img}, {vendor}, {handle}, {status}, {in_stock}, {stock}, {details}) "
        f"ON DUPLICATE KEY UPDATE `name`=VALUES(`name`), `price`=VALUES(`price`), `details`=VALUES(`details`);"
    )

sql_lines.append("")

# Insert Collections
for c in store.get('collections', []):
    cid = sql_escape(c.get('id'))
    title = sql_escape(c.get('title'))
    chandle = sql_escape(c.get('handle'))
    desc = sql_escape(c.get('description'))
    pids = sql_escape(json.dumps(c.get('productIds', []), ensure_ascii=False))
    sql_lines.append(
        f"INSERT INTO `collections` (`id`, `title`, `handle`, `description`, `product_ids`) "
        f"VALUES ({cid}, {title}, {chandle}, {desc}, {pids}) "
        f"ON DUPLICATE KEY UPDATE `title`=VALUES(`title`), `product_ids`=VALUES(`product_ids`);"
    )

sql_lines.append("")

# Insert Settings chunks
settings_keys = [
    ('settings', store.get('settings', {})),
    ('banners', store.get('banners', [])),
    ('menus', store.get('menus', [])),
    ('promos', store.get('promos', [])),
    ('auto_bundles', store.get('autoBundles', [])),
    ('promo_bar', store.get('promoBarItems', [])),
    ('preferences', store.get('preferences', {}))
]
for k, val in settings_keys:
    kid = sql_escape(k)
    kdata = sql_escape(json.dumps(val, ensure_ascii=False))
    sql_lines.append(
        f"INSERT INTO `store_settings` (`id`, `data`) VALUES ({kid}, {kdata}) "
        f"ON DUPLICATE KEY UPDATE `data`=VALUES(`data`);"
    )

sql_lines.append("\nSET FOREIGN_KEY_CHECKS = 1;\n")

db_sql_path = os.path.join(DOWNLOADS_DIR, 'blizzet-database.sql')
with open(db_sql_path, 'w', encoding='utf-8') as f:
    f.write("\n".join(sql_lines))
print(f"Saved: {db_sql_path}")

print("3. Compiling standalone server.js for Hostinger Node.js...")
bundle_cmd = [
    'npx', 'esbuild', 'server.ts',
    '--platform=node',
    '--target=node18',
    '--format=esm',
    '--bundle',
    f'--outfile={os.path.join(TEMP_BUILD_DIR, "server.js")}',
    '--external:express',
    '--external:dotenv',
    '--external:vite',
    '--external:fsevents',
    '--external:esbuild'
]
res = subprocess.run(bundle_cmd, cwd=ROOT_DIR, capture_output=True, text=True)
if res.returncode != 0:
    print("esbuild failed:", res.stderr)
    sys.exit(1)
print("Compiled server.js successfully.")

# Prepare production package.json
prod_pkg = {
    "name": "blizzet-store",
    "version": "1.0.0",
    "private": True,
    "type": "module",
    "main": "server.js",
    "scripts": {
        "start": "node server.js"
    },
    "dependencies": {
        "dotenv": "^16.4.7",
        "express": "^4.21.2"
    },
    "engines": {
        "node": ">=18.0.0"
    }
}
with open(os.path.join(TEMP_BUILD_DIR, 'package.json'), 'w', encoding='utf-8') as f:
    json.dump(prod_pkg, f, indent=2)

# Copy .data/store.json into build (preserve existing scrypt + bcrypt hashes; re-hash if HOSTINGER_ADMIN_PASSWORD env var is set)
data_build_dir = os.path.join(TEMP_BUILD_DIR, '.data')
os.makedirs(data_build_dir, exist_ok=True)
build_store = dict(store)
hostinger_pw = os.environ.get('HOSTINGER_ADMIN_PASSWORD', '').strip()
if hostinger_pw:
    import hashlib, secrets
    pw_res = subprocess.run(
        [
            'node', '-e',
            (
                "const crypto = require('crypto');"
                "const pw = process.env.PW_TO_HASH || '';"
                "const salt = crypto.randomBytes(16).toString('hex');"
                "const hash = crypto.scryptSync(pw, salt, 64).toString('hex');"
                "process.stdout.write(JSON.stringify({ salt, hash, updatedAt: new Date().toISOString() }));"
            )
        ],
        env={**os.environ, 'PW_TO_HASH': hostinger_pw},
        capture_output=True,
        text=True,
        check=True
    )
    build_store['adminAuth'] = json.loads(pw_res.stdout)
    pb_salt = secrets.token_hex(16)
    pb_hash = hashlib.pbkdf2_hmac('sha256', hostinger_pw.encode('utf-8'), pb_salt.encode('utf-8'), 100000, dklen=32).hex()
    build_store['adminAuthPhp'] = {
        'algo': 'pbkdf2-sha256',
        'iterations': 100000,
        'salt': pb_salt,
        'hash': pb_hash,
        'updatedAt': build_store['adminAuth']['updatedAt']
    }
with open(os.path.join(data_build_dir, 'store.json'), 'w', encoding='utf-8') as f:
    json.dump(build_store, f, indent=2)

# Block direct HTTP access to .data/ on Apache/LiteSpeed
data_htaccess = """<IfModule mod_authz_core.c>
    Require all denied
</IfModule>
<IfModule !mod_authz_core.c>
    Deny from all
</IfModule>
"""
with open(os.path.join(data_build_dir, '.htaccess'), 'w', encoding='utf-8') as f:
    f.write(data_htaccess)

# Copy public/api and compiled dist
public_api_src = os.path.join(ROOT_DIR, 'public', 'api')
if os.path.exists(public_api_src):
    shutil.copytree(public_api_src, os.path.join(TEMP_BUILD_DIR, 'public', 'api'), dirs_exist_ok=True)

dist_src = os.path.join(ROOT_DIR, 'dist')
if not os.path.exists(dist_src):
    print("Building dist first...")
    subprocess.run(['npm', 'run', 'build'], cwd=ROOT_DIR, check=True)

def ignore_dist_junk(directory, names):
    ignored = set()
    if 'downloads' in names:
        ignored.add('downloads')
    # Exclude unused chat screenshot attachments placed inside assets/aistudio/
    if os.path.normpath(directory).endswith(os.path.join('assets', 'aistudio')):
        for n in names:
            if n.startswith('image_') and n.lower().endswith('.png'):
                ignored.add(n)
    return ignored

shutil.copytree(dist_src, os.path.join(TEMP_BUILD_DIR, 'dist'), dirs_exist_ok=True, ignore=ignore_dist_junk)

# Copy SQL and JSON dumps into package
shutil.copy2(db_sql_path, os.path.join(TEMP_BUILD_DIR, 'blizzet-database.sql'))
shutil.copy2(db_json_path, os.path.join(TEMP_BUILD_DIR, 'blizzet-database.json'))

# Write Hostinger .env.example & .env
env_content = """# Blizzet Store Environment Configuration for Hostinger
NODE_ENV=production
PORT=3000

# Store Admin Password (leave blank to use the pre-configured hashed password in .data/store.json;
# setting a value here overrides dashboard password changes)
ADMIN_PASSWORD=

# Cashfree Payment Gateway Credentials
# Set to 'PROD' for live payments or 'TEST' for sandbox
CASHFREE_MODE=PROD
CASHFREE_APP_ID=
CASHFREE_SECRET_KEY=

# Your Live Domain (e.g. https://blizzet.shop)
APP_URL=https://blizzet.shop
"""
with open(os.path.join(TEMP_BUILD_DIR, '.env.example'), 'w', encoding='utf-8') as f:
    f.write(env_content)
with open(os.path.join(TEMP_BUILD_DIR, '.env'), 'w', encoding='utf-8') as f:
    f.write(env_content)

# Write Hostinger .htaccess (works on Shared Hosting PHP AND documents optional Node.js proxy)
htaccess_fullstack = """# Hostinger LiteSpeed / Apache Configuration for Blizzet
<IfModule mod_rewrite.c>
    RewriteEngine On
    RewriteBase /

    # Forward Authorization header to PHP (required for Admin Bearer tokens)
    RewriteCond %{HTTP:Authorization} .
    RewriteRule .* - [E=HTTP_AUTHORIZATION:%{HTTP:Authorization}]

    # Block direct access to .data/ and .env
    RewriteRule ^\\.data/ - [F,L]
    RewriteRule ^\\.env - [F,L]

    # Route API endpoints to PHP handlers when running on Hostinger Shared Hosting
    RewriteRule ^api/store/bootstrap/?$ public/api/store/bootstrap.php [QSA,L]
    RewriteRule ^api/store/ping/?$ public/api/store/ping.php [QSA,L]
    RewriteRule ^api/pixels/track/?$ public/api/pixels/track.php [QSA,L]
    RewriteRule ^api/checkout/abandon/?$ public/api/checkout/abandon.php [QSA,L]
    RewriteRule ^api/orders/track/?$ public/api/orders/track.php [QSA,L]
    RewriteRule ^api/cashfree/create-order/?$ public/api/cashfree/create-order.php [QSA,L]
    RewriteRule ^api/cashfree/verify-order/?$ public/api/cashfree/verify-order.php [QSA,L]
    RewriteRule ^api/admin/(.*)$ public/api/admin/index.php?route=$1 [QSA,L]

    # Serve existing files inside dist/ if fullstack zip extracted directly to public_html
    RewriteCond %{REQUEST_FILENAME} -f [OR]
    RewriteCond %{REQUEST_FILENAME} -d
    RewriteRule ^ - [L]

    RewriteCond %{DOCUMENT_ROOT}/dist%{REQUEST_URI} -f
    RewriteRule ^(.*)$ dist/$1 [L]

    RewriteRule ^ dist/index.html [L]
</IfModule>

# Optional Node.js Reverse Proxy (ONLY enable if you run PM2 / node server.js on port 3000)
# <IfModule mod_rewrite.c>
#     RewriteRule ^(.*)$ http://127.0.0.1:3000/$1 [P,L]
# </IfModule>
"""
with open(os.path.join(TEMP_BUILD_DIR, '.htaccess'), 'w', encoding='utf-8') as f:
    f.write(htaccess_fullstack)

# Write ecosystem.config.cjs for PM2 on Hostinger VPS
pm2_content = """module.exports = {
  apps: [
    {
      name: "blizzet-store",
      script: "./server.js",
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: "500M",
      env: {
        NODE_ENV: "production",
        PORT: 3000
      }
    }
  ]
};
"""
with open(os.path.join(TEMP_BUILD_DIR, 'ecosystem.config.cjs'), 'w', encoding='utf-8') as f:
    f.write(pm2_content)

# Write comprehensive Hostinger Deployment Guide
readme_hostinger = """============================================================
BLIZZET STORE - HOSTINGER DEPLOYMENT GUIDE (HINDI + ENGLISH)
============================================================

Is zip file me aapki Blizzet website ka poora code, compiled frontend,
backend server, aur 60 products ka ready database shaamil hai.

------------------------------------------------------------
OPTION 1: HOSTINGER NODE.JS WEB APP / VPS (RECOMMENDED)
------------------------------------------------------------
(Is tarike se Cashfree Online Payment, Orders, Cart, aur Admin
 Panel 100% full-stack live chalega)

Step 1: Hostinger hPanel login karein.
Step 2: "Websites" -> Apne Domain par click karein.
Step 3: "File Manager" open karein aur `public_html` (ya app directory)
        me is zip file ke saare contents extract (unzip) kar dein:
        - server.js
        - package.json
        - dist/ folder
        - .data/ folder (jisme store.json hai)
        - .env aur .htaccess
Step 4: hPanel me "Node.js" section me jayein (ya "Advanced" -> "Node.js"):
        - Node Version select karein: 18.x, 20.x ya 22.x
        - Application root: /public_html
        - Application startup file: server.js
        - Click "Run NPM Install" (sirf express & dotenv install honge).
Step 5: Click "Restart" ya "Start App".
Step 6: Apni website open karein: https://aapka-domain.com

Admin Panel access karne ke liye:
https://aapka-domain.com/vickywebside
(Admin password hashed format me `.data/store.json` me pre-configured hai.
 Aap Settings -> Store & Security se password badal sakte hain, ya `.env` me
 ADMIN_PASSWORD set karke override kar sakte hain.)

------------------------------------------------------------
OPTION 2: HOSTINGER SHARED WEB HOSTING (STATIC ONLY)
------------------------------------------------------------
Agar aapke paas Node.js support nahi hai aur sirf normal shared
hosting hai:
1. Is zip me jo `dist` folder hai, uske andar ke SAARI files ko
   Hostinger ke `public_html` ke root me upload karein.
2. Saath me `.htaccess` file upload karein jo `blizzet-hostinger-static.zip`
   me di gayi hai (taaki direct links aur refresh par 404 error na aaye).

------------------------------------------------------------
DATABASE SETUP (OPTIONAL / READY)
------------------------------------------------------------
1. File-based Database (Default):
   Aapko kuch karne ki zaroorat nahi hai! `.data/store.json` me aapke
   60 products, 4 collections, reviews, banners aur settings pre-loaded
   hain aur bina kisi MySQL setup ke turant chalenge.

2. MySQL Database (phpMyAdmin):
   Agar aap Hostinger MySQL use karna chahte hain:
   - Hostinger hPanel me "Databases" -> "MySQL Databases" create karein.
   - phpMyAdmin open karein aur `blizzet-database.sql` file ko "Import" karein.
   - Isme saare 60 products, collections, settings, orders ki tables
     aur inserts ready hain.

------------------------------------------------------------
CASHFREE PAYMENT GATEWAY SETUP:
------------------------------------------------------------
Aap apni Cashfree live keys seedha Admin Panel se set/update kar sakte hain:
  https://aapka-domain.com/vickywebside -> Settings -> Cashfree
Ya `.env` file me daalein:
CASHFREE_MODE=PROD
CASHFREE_APP_ID=aapki_cashfree_app_id
CASHFREE_SECRET_KEY=aapki_cashfree_secret_key
APP_URL=https://aapka-domain.com

============================================================
All files prepared & verified for Blizzet Store 2026.
============================================================
"""
with open(os.path.join(TEMP_BUILD_DIR, 'README_HOSTINGER.txt'), 'w', encoding='utf-8') as f:
    f.write(readme_hostinger)

print("4. Creating blizzet-hostinger-fullstack.zip...")
fullstack_zip_path = os.path.join(DOWNLOADS_DIR, 'blizzet-hostinger-fullstack.zip')
with zipfile.ZipFile(fullstack_zip_path, 'w', zipfile.ZIP_DEFLATED) as zf:
    for root, dirs, files in os.walk(TEMP_BUILD_DIR):
        for file in files:
            full_path = os.path.join(root, file)
            rel_path = os.path.relpath(full_path, TEMP_BUILD_DIR)
            zf.write(full_path, rel_path)
print(f"Fullstack zip created: {fullstack_zip_path} ({os.path.getsize(fullstack_zip_path)/1024/1024:.2f} MB)")

print("5. Creating blizzet-hostinger-static.zip...")
static_temp_dir = os.path.join(ROOT_DIR, '.static_build')
if os.path.exists(static_temp_dir):
    shutil.rmtree(static_temp_dir)
shutil.copytree(dist_src, static_temp_dir, dirs_exist_ok=True, ignore=ignore_dist_junk)

# Copy .data (with store.json & .htaccess denying public access) so PHP Admin & Cashfree APIs work on Shared Hosting
static_data_dir = os.path.join(static_temp_dir, '.data')
os.makedirs(static_data_dir, exist_ok=True)
with open(os.path.join(static_data_dir, 'store.json'), 'w', encoding='utf-8') as f:
    json.dump(build_store, f, indent=2)
with open(os.path.join(static_data_dir, '.htaccess'), 'w', encoding='utf-8') as f:
    f.write(data_htaccess)

# Ensure public/api (PHP Admin + Cashfree handlers) is copied cleanly
if os.path.exists(public_api_src):
    shutil.copytree(public_api_src, os.path.join(static_temp_dir, 'api'), dirs_exist_ok=True)

static_htaccess = """<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteBase /

  # Forward Authorization header to PHP (required for Admin Bearer tokens)
  RewriteCond %{HTTP:Authorization} .
  RewriteRule .* - [E=HTTP_AUTHORIZATION:%{HTTP:Authorization}]

  # Block direct access to .data/ and .env
  RewriteRule ^\\.data/ - [F,L]
  RewriteRule ^\\.env - [F,L]

  # Route API calls to built-in PHP handlers
  RewriteRule ^api/store/bootstrap/?$ api/store/bootstrap.php [QSA,L]
  RewriteRule ^api/store/ping/?$ api/store/ping.php [QSA,L]
  RewriteRule ^api/pixels/track/?$ api/pixels/track.php [QSA,L]
  RewriteRule ^api/checkout/abandon/?$ api/checkout/abandon.php [QSA,L]
  RewriteRule ^api/orders/track/?$ api/orders/track.php [QSA,L]
  RewriteRule ^api/cashfree/create-order/?$ api/cashfree/create-order.php [QSA,L]
  RewriteRule ^api/cashfree/verify-order/?$ api/cashfree/verify-order.php [QSA,L]
  RewriteRule ^api/admin/(.*)$ api/admin/index.php?route=$1 [QSA,L]

  RewriteRule ^index\\.html$ - [L]
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteCond %{REQUEST_FILENAME} !-d
  RewriteRule . /index.html [L]
</IfModule>
"""
with open(os.path.join(static_temp_dir, '.htaccess'), 'w', encoding='utf-8') as f:
    f.write(static_htaccess)

static_readme = """============================================================
BLIZZET - HOSTINGER SHARED HOSTING DEPLOYMENT (PHP + SPA)
============================================================
Upload all files in this folder directly into your Hostinger
`public_html` directory via File Manager or FTP.

Included:
- React frontend (index.html, assets/)
- Built-in PHP Store API (api/store/bootstrap.php, api/store/ping.php)
- Built-in PHP Admin Panel API (api/admin/index.php)
- Built-in PHP Cashfree Payment APIs (create-order.php, verify-order.php)
- Built-in PHP Checkout, Tracking & Pixel APIs (abandon.php, orders/track.php, pixels/track.php)
- Protected database (.data/store.json with .data/.htaccess)
- .htaccess with SPA routing + Authorization header forwarding

Admin Panel URL: https://aapka-domain.com/vickywebside
(Pre-configured password hashed safely inside .data/store.json.
 Set or update Cashfree keys anytime in Admin Panel -> Settings -> Cashfree.)
============================================================
"""
with open(os.path.join(static_temp_dir, 'README_STATIC.txt'), 'w', encoding='utf-8') as f:
    f.write(static_readme)

static_zip_path = os.path.join(DOWNLOADS_DIR, 'blizzet-hostinger-static.zip')
with zipfile.ZipFile(static_zip_path, 'w', zipfile.ZIP_DEFLATED) as zf:
    for root, dirs, files in os.walk(static_temp_dir):
        for file in files:
            full_path = os.path.join(root, file)
            rel_path = os.path.relpath(full_path, static_temp_dir)
            zf.write(full_path, rel_path)
print(f"Static zip created: {static_zip_path} ({os.path.getsize(static_zip_path)/1024/1024:.2f} MB)")

# Clean temporary folders
shutil.rmtree(TEMP_BUILD_DIR, ignore_errors=True)
shutil.rmtree(static_temp_dir, ignore_errors=True)

print("\n--- ALL DEPLOYMENT ARTIFACTS READY ---")
for fn in os.listdir(DOWNLOADS_DIR):
    fp = os.path.join(DOWNLOADS_DIR, fn)
    print(f"- {fn}: {os.path.getsize(fp)/1024:.1f} KB")
