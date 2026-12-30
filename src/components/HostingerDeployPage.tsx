import React, { useState } from 'react';
import {
  Download,
  Server,
  Database,
  FileCode,
  Check,
  Copy,
  ExternalLink,
  ArrowLeft,
  ShieldCheck,
  Terminal,
  FolderArchive,
  Layers,
  HelpCircle
} from 'lucide-react';
import { BRAND_LOGO, BRAND_LOGO_LIGHT } from '../data/products';

interface HostingerDeployPageProps {
  onBackToStore: () => void;
  onGoToAdmin: () => void;
  storeName?: string;
}

export const HostingerDeployPage: React.FC<HostingerDeployPageProps> = ({
  onBackToStore,
  onGoToAdmin,
  storeName = 'Blizzet'
}) => {
  const [copiedEnv, setCopiedEnv] = useState(false);
  const [activeTab, setActiveTab] = useState<'node' | 'static' | 'database'>('node');

  const envSample = `# Blizzet Store Environment for Hostinger
NODE_ENV=production
PORT=3000

# Store Admin Password (leave blank to use pre-configured hashed password in .data/store.json)
ADMIN_PASSWORD=

# Cashfree Payment Gateway (PROD for Live, TEST for Sandbox)
CASHFREE_MODE=PROD
CASHFREE_APP_ID=your_cashfree_app_id_here
CASHFREE_SECRET_KEY=your_cashfree_secret_key_here

# Your Live Domain Name
APP_URL=https://blizzet.in
`;

  const handleCopyEnv = () => {
    navigator.clipboard.writeText(envSample);
    setCopiedEnv(true);
    setTimeout(() => setCopiedEnv(false), 2000);
  };

  return (
    <div className="min-h-screen bg-[#fcfbf9] text-stone-900 flex flex-col font-sans">
      {/* Top Header */}
      <header className="border-b border-stone-200 bg-white sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={onBackToStore}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600 hover:text-stone-900 bg-stone-100 hover:bg-stone-200 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Store
            </button>
            <div className="h-4 w-[1px] bg-stone-300" />
            <span className="text-sm font-bold text-stone-900 tracking-tight">
              Hostinger Live Deployment Center
            </span>
          </div>

          <button
            onClick={onGoToAdmin}
            className="text-xs font-semibold text-stone-700 hover:text-black border border-stone-300 hover:border-black px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
          >
            Open Admin Panel
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
        {/* Hero Banner */}
        <div className="rounded-2xl bg-gradient-to-br from-stone-900 via-stone-850 to-stone-800 text-white p-6 sm:p-10 shadow-lg relative overflow-hidden">
          <div className="absolute right-0 top-0 bottom-0 w-1/3 opacity-10 pointer-events-none flex items-center justify-end pr-8">
            <Server className="w-72 h-72 text-white" />
          </div>

          <div className="relative z-10 max-w-2xl space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-white text-xs font-semibold backdrop-blur-xs">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              100% Ready for Hostinger Deployment
            </div>

            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
              Deploy {storeName} Live on Hostinger
            </h1>

            <p className="text-sm sm:text-base text-stone-300 leading-relaxed">
              Aapki website ka poora production code, compiled frontend, backend Node.js server,
              aur complete 60 products + collections ka database zip format me ready hai.
              Neeche diye gaye buttons se ek click me download karein.
            </p>
          </div>
        </div>

        {/* Primary Download Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Card 1: Full-Stack Zip (Recommended) */}
          <div className="rounded-2xl bg-white border-2 border-orange-500/80 p-6 sm:p-7 shadow-sm flex flex-col justify-between relative overflow-hidden">
            <div className="absolute top-4 right-4 bg-orange-500 text-white text-[10px] uppercase tracking-wider font-extrabold px-2.5 py-0.5 rounded-full">
              Recommended
            </div>

            <div className="space-y-4">
              <div className="w-12 h-12 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center">
                <FolderArchive className="w-6 h-6" />
              </div>

              <div>
                <h3 className="text-lg font-bold text-stone-900">
                  Full-Stack Hostinger Package (.zip)
                </h3>
                <p className="text-xs text-stone-500 mt-1">
                  Node.js Server + React Frontend + 60 Products Database + Cashfree Gateway
                </p>
              </div>

              <ul className="text-xs text-stone-600 space-y-2 pt-2 border-t border-stone-100">
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  Pre-compiled <code>server.js</code> (No TypeScript compile needed)
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  Pre-built <code>dist/</code> folder with all images & styles
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  Embedded <code>.data/store.json</code> with 60 products
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  Includes <code>.htaccess</code> and <code>.env.example</code>
                </li>
              </ul>
            </div>

            <div className="pt-6">
              <a
                href="/downloads/blizzet-hostinger-fullstack.zip"
                download="blizzet-hostinger-fullstack.zip"
                className="w-full inline-flex items-center justify-center gap-2 h-11 rounded-xl bg-stone-900 hover:bg-black text-white text-sm font-semibold transition-colors shadow-sm cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download Full-Stack Zip (1.5 MB)
              </a>
            </div>
          </div>

          {/* Card 2: Database Files */}
          <div className="rounded-2xl bg-white border border-stone-200 p-6 sm:p-7 shadow-sm flex flex-col justify-between">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Database className="w-6 h-6" />
              </div>

              <div>
                <h3 className="text-lg font-bold text-stone-900">
                  Database Backups (MySQL + JSON)
                </h3>
                <p className="text-xs text-stone-500 mt-1">
                  All 60 products, 4 collections, settings, banners & reviews
                </p>
              </div>

              <ul className="text-xs text-stone-600 space-y-2 pt-2 border-t border-stone-100">
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  <b>MySQL Dump (.sql)</b>: Ready for Hostinger phpMyAdmin
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  <b>JSON Backup (.json)</b>: Zero-SQL instant file database
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  All live product images hosted on Shopify CDN (zero 404s)
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  Pre-configured collections, coupons & delivery methods
                </li>
              </ul>
            </div>

            <div className="pt-6 grid grid-cols-2 gap-3">
              <a
                href="/downloads/blizzet-database.sql"
                download="blizzet-database.sql"
                className="inline-flex items-center justify-center gap-1.5 h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                MySQL Dump (.sql)
              </a>
              <a
                href="/downloads/blizzet-database.json"
                download="blizzet-database.json"
                className="inline-flex items-center justify-center gap-1.5 h-11 rounded-xl border border-stone-300 hover:border-stone-900 text-stone-800 text-xs font-semibold transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Store JSON (.json)
              </a>
            </div>
          </div>
        </div>

        {/* Secondary Downloads Card: Static Zip */}
        <div className="rounded-2xl bg-white border border-stone-200 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-stone-900">
                Hostinger Shared Hosting Static Package (.zip)
              </h4>
              <p className="text-xs text-stone-500">
                Direct drag-and-drop into Hostinger <code>public_html</code> with SPA <code>.htaccess</code>
              </p>
            </div>
          </div>

          <a
            href="/downloads/blizzet-hostinger-static.zip"
            download="blizzet-hostinger-static.zip"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-stone-300 hover:border-stone-900 text-stone-800 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Download Static Zip (1.4 MB)
          </a>
        </div>

        {/* Step-by-Step Hostinger Guide Tabs */}
        <div className="rounded-2xl bg-white border border-stone-200 p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between flex-wrap gap-4 border-b border-stone-200 pb-4">
            <div>
              <h3 className="text-lg font-bold text-stone-900">
                Hostinger Step-by-Step Setup Guide
              </h3>
              <p className="text-xs text-stone-500">
                Aapke Hostinger hosting type ke anusaar steps follow karein
              </p>
            </div>

            <div className="flex gap-1.5 p-1 bg-stone-100 rounded-xl">
              <button
                onClick={() => setActiveTab('node')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === 'node'
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Node.js Web App (Recommended)
              </button>
              <button
                onClick={() => setActiveTab('static')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === 'static'
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Shared Hosting (public_html)
              </button>
              <button
                onClick={() => setActiveTab('database')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === 'database'
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                MySQL / phpMyAdmin
              </button>
            </div>
          </div>

          {/* Tab 1: Node.js Web App */}
          {activeTab === 'node' && (
            <div className="space-y-4 text-xs sm:text-sm text-stone-700 leading-relaxed">
              <div className="p-4 rounded-xl bg-orange-50/70 border border-orange-200 text-stone-800 text-xs">
                <b>Kyu ye best hai?</b> Is option se Cashfree hosted checkout, admin analytics, pixel server-side events, aur real-time sync bina kisi third-party backend ke 100% seamlessly chalte hain.
              </div>

              <ol className="space-y-3.5 list-decimal list-inside pl-1">
                <li>
                  <b>Download Zip</b>: Upar se <code>blizzet-hostinger-fullstack.zip</code> download karein.
                </li>
                <li>
                  <b>Hostinger hPanel Login</b>: Hostinger dashboard me <b>Websites</b> par click karein aur apne domain par click karein.
                </li>
                <li>
                  <b>File Manager me Upload</b>: <b>File Manager</b> open karein, <code>public_html</code> folder me jayein aur zip file ko <b>Upload</b> karke <b>Extract</b> (Unzip) kar dein.
                </li>
                <li>
                  <b>Node.js Enable Karein</b>: hPanel search me <b>Node.js</b> type karein ya <b>Advanced &gt; Node.js</b> me jayein:
                  <ul className="list-disc list-inside pl-5 mt-1.5 space-y-1 text-xs text-stone-600">
                    <li>Node Version: <b>18.x</b>, <b>20.x</b> ya <b>22.x</b> select karein</li>
                    <li>Application Root: <code>public_html</code></li>
                    <li>Application Startup File: <code>server.js</code></li>
                    <li>Click <b>Run NPM Install</b> (sirf lightweight express &amp; dotenv install hoga)</li>
                  </ul>
                </li>
                <li>
                  <b>Start App</b>: Click <b>Start</b> ya <b>Restart</b> button. Aapki website <code>https://aapka-domain.com</code> par turant live ho jayegi!
                </li>
                <li>
                  <b>Admin Panel Access</b>: Apni website ke aage <code>/vickywebside</code> laga kar open karein:
                  <code className="block mt-1 p-2 rounded bg-stone-100 font-mono text-stone-800">https://aapka-domain.com/vickywebside</code>
                </li>
              </ol>
            </div>
          )}

          {/* Tab 2: Shared Hosting */}
          {activeTab === 'static' && (
            <div className="space-y-4 text-xs sm:text-sm text-stone-700 leading-relaxed">
              <ol className="space-y-3.5 list-decimal list-inside pl-1">
                <li>
                  <b>Download Static Zip</b>: Upar se <code>blizzet-hostinger-static.zip</code> download karein.
                </li>
                <li>
                  <b>Upload to public_html</b>: Hostinger <b>File Manager</b> me <code>public_html</code> ke andar is zip file ke saare contents extract kar dein (jisme <code>index.html</code>, <code>assets/</code>, aur <code>.htaccess</code> hoga).
                </li>
                <li>
                  <b>Done!</b>: Aapki website load ho jayegi. Included <code>.htaccess</code> kisi bhi subpage ya refresh par 404 error aane se rokta hai.
                </li>
              </ol>
            </div>
          )}

          {/* Tab 3: MySQL */}
          {activeTab === 'database' && (
            <div className="space-y-4 text-xs sm:text-sm text-stone-700 leading-relaxed">
              <p>
                <b>Note:</b> Default roop se website me file-based database <code>.data/store.json</code> pre-configured hai, isliye koi MySQL setup compulsory nahi hai. Par agar aap Hostinger MySQL use karna chahte hain:
              </p>

              <ol className="space-y-3 list-decimal list-inside pl-1">
                <li>Hostinger hPanel me <b>Databases &gt; MySQL Databases</b> me jayein aur naya database banayein.</li>
                <li><b>phpMyAdmin</b> me enter karein.</li>
                <li>Upar se <code>blizzet-database.sql</code> file ko <b>Import</b> tab se upload karke <b>Go</b> click karein.</li>
                <li>Saari 60 products, collections, settings, aur orders tables automatically create aur populate ho jayengi.</li>
              </ol>
            </div>
          )}
        </div>

        {/* Environment Variables Reference */}
        <div className="rounded-2xl bg-white border border-stone-200 p-6 sm:p-7 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h3 className="text-sm font-bold text-stone-900">
                .env Configuration Reference
              </h3>
              <p className="text-xs text-stone-500">
                Zip file ke andar <code>.env</code> file pre-created hai. Aap chahein to is copy karein:
              </p>
            </div>

            <button
              onClick={handleCopyEnv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 hover:border-stone-900 text-xs font-semibold text-stone-700 transition-colors cursor-pointer"
            >
              {copiedEnv ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy .env
                </>
              )}
            </button>
          </div>

          <pre className="p-4 rounded-xl bg-stone-900 text-stone-200 font-mono text-xs overflow-x-auto leading-relaxed">
            {envSample}
          </pre>
        </div>
      </main>
    </div>
  );
};
