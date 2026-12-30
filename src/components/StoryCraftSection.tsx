import React from 'react';
import { STORY_IMAGE } from '../data/products';
import { Wind, Sun, ShieldCheck } from 'lucide-react';

export const StoryCraftSection: React.FC = () => {
  return (
    <section id="craft" className="bg-stone-900 text-stone-100 py-16 sm:py-20 border-y border-stone-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Left Column: Macro Summer Jacket Fabric Photography */}
          <div className="lg:col-span-5">
            <div className="relative rounded-2xl overflow-hidden border border-stone-800 shadow-2xl aspect-4/3">
              <img
                src={STORY_IMAGE}
                alt="Blizzet lightweight breathable summer jacket fabric with mesh lining and waterproof zipper"
                className="w-full h-full object-cover object-center"
                referrerPolicy="no-referrer"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent pointer-events-none" />
              <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-stone-200 text-xs font-mono">
                <span>Ultra-Light Ripstop Shell</span>
                <span className="text-sky-400">UPF 50+ Sun Guard</span>
              </div>
            </div>
          </div>

          {/* Right Column: Narrative & 3 Core Principles */}
          <div className="lg:col-span-7 space-y-6 text-left">
            <div>
              <div className="text-xs font-semibold tracking-wider text-sky-400 uppercase mb-2">
                The Blizzet Promise
              </div>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white leading-tight">
                Built to block harsh sun and heat. Feels light as air.
              </h2>
              <p className="text-sm sm:text-base text-stone-400 leading-relaxed mt-4">
                We engineered Blizzet Summer Jackets because ordinary outerwear traps heat and sweat on warm days. Every layer uses breathable micro-mesh ventilation, quick-dry UV-shielding fabric, and smooth stretch construction made for daily Indian summers.
              </p>
            </div>

            {/* 3 Pillars */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-4 border-t border-stone-800">
              <div className="space-y-2">
                <div className="w-9 h-9 rounded-lg bg-stone-800 border border-stone-700 flex items-center justify-center text-sky-400">
                  <Wind className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-white">Breathable Airflow</h3>
                <p className="text-xs text-stone-400 leading-normal">
                  Moisture-wicking shell with vented mesh lining keeps air moving so you stay cool and sweat-free all day.
                </p>
              </div>

              <div className="space-y-2">
                <div className="w-9 h-9 rounded-lg bg-stone-800 border border-stone-700 flex items-center justify-center text-sky-400">
                  <Sun className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-white">UPF 50+ Protection</h3>
                <p className="text-xs text-stone-400 leading-normal">
                  Blocks harsh UV rays on bike rides, commutes, and outdoor trips without feeling heavy or sticky on skin.
                </p>
              </div>

              <div className="space-y-2">
                <div className="w-9 h-9 rounded-lg bg-stone-800 border border-stone-700 flex items-center justify-center text-sky-400">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-white">Packable Durability</h3>
                <p className="text-xs text-stone-400 leading-normal">
                  Water-repellent finish, smooth rust-free zippers, and reinforced seams built to fold into any backpack.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
