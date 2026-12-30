import React, { useState, useEffect, useRef } from 'react';
import { ArrowRight, Shirt, Thermometer, Snowflake, Tag } from 'lucide-react';
import { HERO_BANNERS, DEFAULT_COUNTDOWN_CONFIG, BannerSlide } from '../data/products';
import type { CountdownConfig } from '../types';

interface HeroProps {
  saleSecondsLeft: number;
  onSelectBanner: (banner: BannerSlide) => void;
  banners?: BannerSlide[];
  countdownConfig?: CountdownConfig;
}

export const Hero: React.FC<HeroProps> = ({
  saleSecondsLeft,
  onSelectBanner,
  banners,
  countdownConfig = DEFAULT_COUNTDOWN_CONFIG
}) => {
  const activeBanners =
    banners && banners.length > 0
      ? banners.filter((b) => b.enabled !== false)
      : HERO_BANNERS;
  const displayBanners = activeBanners.length > 0 ? activeBanners : HERO_BANNERS;

  const [currentSlide, setCurrentSlide] = useState(0);
  const slideCount = displayBanners.length;
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (currentSlide >= slideCount) {
      setCurrentSlide(0);
    }
  }, [currentSlide, slideCount]);

  // Continuous auto-slide every 3 seconds only when multiple banners exist
  useEffect(() => {
    if (slideCount <= 1) return;
    timerRef.current = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % slideCount);
    }, 3000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [slideCount]);

  const minutes = String(Math.floor(saleSecondsLeft / 60)).padStart(2, '0');
  const seconds = String(saleSecondsLeft % 60).padStart(2, '0');

  const handleShopSale = () => {
    document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <section className="relative bg-white border-b border-stone-200">
      {/* Full-Size Banner Container */}
      <div className="relative w-full overflow-hidden">
        <div
          className={slideCount > 1 ? 'flex transition-transform duration-700 ease-out' : 'flex'}
          style={slideCount > 1 ? { transform: `translateX(-${currentSlide * 100}%)` } : undefined}
        >
          {displayBanners.map((banner, index) => {
            const hasDedicatedMobile = Boolean(
              banner.mobileImage && banner.mobileImage.trim() && banner.mobileImage !== banner.image
            );
            return (
              <div
                key={banner.id}
                onClick={() => onSelectBanner(banner)}
                className="w-full shrink-0 relative cursor-pointer block select-none bg-[#0a1a30]"
              >
                {hasDedicatedMobile ? (
                  <div className="w-full aspect-[5/6] md:aspect-[1433/672] relative">
                    <picture className="w-full h-full block">
                      <source media="(max-width: 767px)" srcSet={banner.mobileImage} />
                      <img
                        src={banner.image}
                        alt={banner.title}
                        className="w-full h-full object-cover object-center block"
                        loading={index === 0 ? 'eager' : 'lazy'}
                        referrerPolicy="no-referrer"
                      />
                    </picture>
                  </div>
                ) : banner.id === 'banner-blizzet-winter-wear' ||
                  banner.image.includes('ChatGPT_Image_Sep_11_2026') ? (
                  <>
                    {/* Mobile-Perfect Split Portrait Hero + Readable Navy Panel */}
                    <div className="md:hidden bg-[#08162F]">
                      <div className="relative grid grid-cols-2 gap-[2px] bg-[#08162F]">
                        <div className="aspect-[490/585] w-full overflow-hidden bg-stone-200">
                          <img
                            src="/assets/aistudio/blizzet-banner-left.webp"
                            alt="Blizzet colorblock knit sweater"
                            className="w-full h-full object-cover object-top block"
                            loading="eager"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                        <div className="aspect-[502/585] w-full overflow-hidden bg-stone-200">
                          <img
                            src="/assets/aistudio/blizzet-banner-right.webp"
                            alt="Blizzet brown shearling winter jacket"
                            className="w-full h-full object-cover object-top block"
                            loading="eager"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                        {/* Subtle feather blend into the navy panel below */}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#08162F] via-[#08162F]/45 to-transparent"
                        />
                      </div>

                      <div className="px-5 pt-3 pb-6 text-center text-white">
                        <p className="text-[10.5px] font-semibold tracking-[0.28em] text-[#8db2bf] uppercase">
                          Blizzet
                        </p>
                        <h1 className="text-[27px] font-bold tracking-[0.06em] leading-tight text-white mt-0.5">
                          WINTER WEAR
                        </h1>

                        <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-white/10">
                          <div className="flex flex-col items-center gap-1">
                            <span className="w-8 h-8 rounded-full border border-white/25 flex items-center justify-center text-white/90">
                              <Shirt className="w-4 h-4" />
                            </span>
                            <span className="text-[10.5px] font-semibold tracking-wide text-white leading-none mt-0.5">
                              Jackets
                            </span>
                            <span className="text-[9.5px] text-white/60 leading-tight">
                              Stay Warm
                            </span>
                          </div>
                          <div className="flex flex-col items-center gap-1">
                            <span className="w-8 h-8 rounded-full border border-white/25 flex items-center justify-center text-white/90">
                              <Thermometer className="w-4 h-4" />
                            </span>
                            <span className="text-[10.5px] font-semibold tracking-wide text-white leading-none mt-0.5">
                              Thermals
                            </span>
                            <span className="text-[9.5px] text-white/60 leading-tight">
                              Comfortable
                            </span>
                          </div>
                          <div className="flex flex-col items-center gap-1">
                            <span className="w-8 h-8 rounded-full border border-white/25 flex items-center justify-center text-white/90">
                              <Snowflake className="w-4 h-4" />
                            </span>
                            <span className="text-[10.5px] font-semibold tracking-wide text-white leading-none mt-0.5">
                              Zero Degree
                            </span>
                            <span className="text-[9.5px] text-white/60 leading-tight">
                              Face the Cold
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleShopSale();
                          }}
                          className="mt-5 w-full max-w-[230px] h-10 rounded-md bg-[#4D707B] hover:bg-[#3f5e68] active:scale-[0.99] text-white text-[13px] font-semibold tracking-wide inline-flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
                        >
                          <span>Shop Collection</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Desktop: Exact Original Full-Width 1500x585 Banner */}
                    <img
                      src={banner.image}
                      alt={banner.title}
                      className="hidden md:block w-full h-auto"
                      loading={index === 0 ? 'eager' : 'lazy'}
                      referrerPolicy="no-referrer"
                    />
                  </>
                ) : (
                  <img
                    src={banner.image}
                    alt={banner.title}
                    className="w-full h-auto block"
                    loading={index === 0 ? 'eager' : 'lazy'}
                    referrerPolicy="no-referrer"
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Blizzet Theme Sale Countdown Bar */}
      {countdownConfig.enabled && (
        <div className="relative bg-gradient-to-r from-[#f3f7fa] via-white to-[#f0f5f8] border-t border-slate-200/80 overflow-hidden">
          <div
            aria-hidden="true"
            className="h-[2px] w-full bg-gradient-to-r from-[#08162F] via-[#38bdf8] to-[#4D707B]"
          />

          <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-2.5 md:py-3">
            <div className="flex items-center justify-between gap-2.5 md:gap-6">
              {/* Left: Crisp Navy Tag Mark + Offer Heading */}
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 md:w-9 md:h-9 rounded-lg bg-[#08162F] text-[#7dd3fc] flex items-center justify-center shrink-0">
                  <Tag className="w-4 h-4" strokeWidth={2} />
                </div>

                <div className="min-w-0">
                  <h2 className="text-[13.5px] md:text-[15px] font-bold tracking-tight text-[#08162F] leading-tight whitespace-nowrap truncate">
                    {countdownConfig.title || 'Summer Sale'}
                  </h2>
                  {countdownConfig.badgeText && (
                    <p className="hidden md:block text-[11.5px] font-medium text-slate-500 mt-0.5 leading-tight whitespace-nowrap">
                      {countdownConfig.badgeText}
                    </p>
                  )}
                </div>
              </div>

              {/* Right: Architectural Dark-Navy Tabular Timer + Desktop Shop Now CTA */}
              <div className="flex items-center gap-4 shrink-0">
                <div className="flex items-center gap-1.5 md:gap-2" aria-live="off">
                  <span className="text-[11px] md:text-xs font-medium text-slate-500 whitespace-nowrap">
                    Ends in
                  </span>
                  <div className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <span className="inline-flex items-baseline gap-0.5 px-2 py-1 rounded-md bg-[#08162F] text-white text-xs md:text-[13px] font-bold leading-none min-w-[40px] justify-center">
                      <span>{minutes}</span>
                      <span className="text-[9px] font-sans font-semibold text-[#7dd3fc]">m</span>
                    </span>
                    <span className="text-slate-400 font-bold text-xs leading-none">:</span>
                    <span className="inline-flex items-baseline gap-0.5 px-2 py-1 rounded-md bg-[#08162F] text-white text-xs md:text-[13px] font-bold leading-none min-w-[40px] justify-center">
                      <span>{seconds}</span>
                      <span className="text-[9px] font-sans font-semibold text-[#7dd3fc]">s</span>
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleShopSale}
                  className="hidden md:inline-flex px-4 py-2 rounded-md bg-[#4D707B] hover:bg-[#3f5e68] text-white text-xs font-semibold tracking-wide transition-colors items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Shop Deals</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
