import React, { useState } from 'react';
import { ChevronUp, X } from 'lucide-react';
import { BRAND_LOGO, BRAND_LOGO_LIGHT, DEFAULT_STORE_SETTINGS } from '../data/products';
import type { StorePolicies } from '../types';
import { AnimatedBlizzetLogo } from './AnimatedBlizzetLogo';

interface FooterProps {
  onOpenTrackOrder: () => void;
  onSelectCategory: (cat: string) => void;
  onOpenWishlist: () => void;
  logoUrl?: string;
  storeName?: string;
  policies?: StorePolicies;
  supportEmail?: string;
}

type InfoModalKey = 'shipping' | 'refund' | 'terms' | 'privacy' | 'about' | 'contact' | null;

export const Footer: React.FC<FooterProps> = ({
  onOpenTrackOrder,
  onSelectCategory,
  onOpenWishlist,
  logoUrl = BRAND_LOGO,
  storeName = 'Blizzet',
  policies = DEFAULT_STORE_SETTINGS.policies,
  supportEmail = DEFAULT_STORE_SETTINGS.supportEmail
}) => {
  const [activeInfoModal, setActiveInfoModal] = useState<InfoModalKey>(null);

  const scrollToTop = () => {
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      window.scrollTo(0, 0);
    }
  };

  const resolvedPolicies: StorePolicies = {
    returnPolicy:
      policies?.returnPolicy ||
      'We offer a 7-day hassle-free return and exchange policy for unused items in original packaging with tags intact.',
    privacyPolicy:
      policies?.privacyPolicy ||
      'Your personal data and payment information are encrypted and securely stored. We never sell your data.',
    termsOfService:
      policies?.termsOfService ||
      `By placing an order on ${storeName}, you agree to our shipping, payment, and return terms.`,
    shippingPolicy:
      policies?.shippingPolicy ||
      'We dispatch orders within 24–48 hours across India via reliable courier partners with live tracking.',
    contactInfo:
      policies?.contactInfo ||
      `For order or sizing help, write to us at ${supportEmail} and our support team will assist you promptly.`,
    legalNotice:
      policies?.legalNotice || `${storeName} Apparel India.`,
    returnRules:
      policies?.returnRules ||
      'Items must be unworn, unwashed, and returned with original tags within 7 days of delivery.'
  };

  const modalContentMap: Record<Exclude<InfoModalKey, null>, { title: string; body: string[] }> = {
    shipping: {
      title: 'Shipping Policy',
      body: [
        resolvedPolicies.shippingPolicy,
        'Orders are packed and handed over to our courier partners within 24–48 business hours. Standard delivery across metro and tier-2/3 cities typically takes 3 to 5 business days.'
      ]
    },
    refund: {
      title: 'Refund & Return Policy',
      body: [resolvedPolicies.returnPolicy, resolvedPolicies.returnRules]
    },
    terms: {
      title: 'Terms of Service',
      body: [resolvedPolicies.termsOfService, resolvedPolicies.legalNotice]
    },
    privacy: {
      title: 'Privacy Policy',
      body: [resolvedPolicies.privacyPolicy]
    },
    about: {
      title: `About ${storeName}`,
      body: [
        `${storeName} crafts breathable summer jackets, cozy knitwear, and effortless women's co-ord sets engineered for everyday Indian weather.`,
        'Every garment is quality-checked for soft hand-feel, reliable stitching, and true-to-size comfort before shipping.'
      ]
    },
    contact: {
      title: `Contact ${storeName}`,
      body: [
        resolvedPolicies.contactInfo,
        `Support Email: ${supportEmail}`,
        'Support Hours: Monday to Saturday, 10:00 AM – 7:00 PM IST'
      ]
    }
  };

  const activeModalData = activeInfoModal ? modalContentMap[activeInfoModal] : null;

  return (
    <footer className="bg-[#000000] text-stone-300 border-t border-white/10 relative">
      <div className="max-w-5xl mx-auto px-5 sm:px-8 pt-14 sm:pt-16 pb-10 relative">
        {/* Top 3-Column Editorial Layout */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 md:gap-12 pb-14">
          {/* Column 1: ABOUT US */}
          <div className="md:col-span-5">
            <h3 className="text-[12px] font-bold tracking-[0.08em] uppercase text-white">
              About Us
            </h3>
            <div className="w-7 h-[1px] bg-stone-600 mt-2.5 mb-5" />

            <div className="mb-3.5">
              <AnimatedBlizzetLogo
                src={!logoUrl || logoUrl === BRAND_LOGO ? BRAND_LOGO_LIGHT : logoUrl}
                alt={`${storeName} Logo`}
                className="h-11 sm:h-12"
                tone="dark"
              />
            </div>

            <p className="text-[13px] text-stone-300 leading-[1.75] max-w-sm">
              With the idea to build a trusted everyday wardrobe, {storeName} focuses on combining breathable comfort with modern tailored silhouettes. Our vision is to deliver lightweight jackets, cozy knitwear, and co-ord sets crafted for effortless daily wear across India.
            </p>
          </div>

          {/* Column 2: USEFUL LINK */}
          <div className="md:col-span-4">
            <h3 className="text-[12px] font-bold tracking-[0.08em] uppercase text-white">
              Useful Link
            </h3>
            <div className="w-7 h-[1px] bg-stone-600 mt-2.5 mb-3" />

            <ul className="divide-y divide-white/10">
              <li>
                <button
                  type="button"
                  onClick={() => setActiveInfoModal('shipping')}
                  className="w-full text-left py-2.5 text-[13px] text-stone-300 hover:text-white transition-colors cursor-pointer"
                >
                  Shipping Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setActiveInfoModal('refund')}
                  className="w-full text-left py-2.5 text-[13px] text-stone-300 hover:text-white transition-colors cursor-pointer"
                >
                  Refund and Return Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setActiveInfoModal('terms')}
                  className="w-full text-left py-2.5 text-[13px] text-stone-300 hover:text-white transition-colors cursor-pointer"
                >
                  Terms of Service
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setActiveInfoModal('privacy')}
                  className="w-full text-left py-2.5 text-[13px] text-stone-300 hover:text-white transition-colors cursor-pointer"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenTrackOrder}
                  className="w-full text-left py-2.5 text-[13px] text-stone-300 hover:text-white transition-colors cursor-pointer"
                >
                  Track Order
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setActiveInfoModal('contact')}
                  className="w-full text-left py-2.5 text-[13px] text-stone-300 hover:text-white transition-colors cursor-pointer"
                >
                  Contact
                </button>
              </li>
            </ul>
          </div>

          {/* Column 3: MAIN MENU */}
          <div className="md:col-span-3">
            <h3 className="text-[12px] font-bold tracking-[0.08em] uppercase text-white">
              Main Menu
            </h3>
            <div className="w-7 h-[1px] bg-stone-600 mt-2.5 mb-3" />

            <ul className="divide-y divide-white/10">
              <li>
                <button
                  type="button"
                  onClick={() => onSelectCategory('jackets-coats')}
                  className="w-full text-left py-2.5 text-[13px] text-stone-300 hover:text-white transition-colors cursor-pointer"
                >
                  Jackets &amp; Coats
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onSelectCategory('sweaters-pullovers')}
                  className="w-full text-left py-2.5 text-[13px] text-stone-300 hover:text-white transition-colors cursor-pointer"
                >
                  Sweaters &amp; Pullovers
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onSelectCategory('womens-coord-sets')}
                  className="w-full text-left py-2.5 text-[13px] text-stone-300 hover:text-white transition-colors cursor-pointer"
                >
                  Women&apos;s Co-ord Sets
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onSelectCategory('buy-1-get-1-free')}
                  className="w-full text-left py-2.5 text-[13px] text-stone-300 hover:text-white transition-colors cursor-pointer"
                >
                  Buy 1 Get 1 Free
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenWishlist}
                  className="w-full text-left py-2.5 text-[13px] text-stone-300 hover:text-white transition-colors cursor-pointer"
                >
                  Saved Wishlist
                </button>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Centered Payment Badges + Quick Links + Copyright */}
        <div className="pt-2 flex flex-col items-center text-center">
          {/* Monochrome Payment Method Chips */}
          <div
            className="flex flex-wrap items-center justify-center gap-2 mb-5"
            aria-label="Accepted payment methods"
          >
            <span className="h-7 px-3 rounded-[4px] bg-[#161616] border border-white/15 inline-flex items-center justify-center text-[11px] font-extrabold italic tracking-tight text-stone-400">
              VISA
            </span>
            <span className="h-7 px-3 rounded-[4px] bg-[#161616] border border-white/15 inline-flex items-center justify-center text-[11px] font-bold tracking-wide text-stone-400">
              UPI
            </span>
            <span className="h-7 px-2.5 rounded-[4px] bg-[#161616] border border-white/15 inline-flex items-center justify-center gap-1">
              <span className="inline-flex items-center">
                <span className="w-3.5 h-3.5 rounded-full bg-stone-500/80" />
                <span className="w-3.5 h-3.5 rounded-full bg-stone-400/70 -ml-1.5" />
              </span>
            </span>
            <span className="h-7 px-3 rounded-[4px] bg-[#161616] border border-white/15 inline-flex items-center justify-center text-[10px] font-bold tracking-wider text-stone-400">
              RuPay
            </span>
            <span className="h-7 px-2.5 rounded-[4px] bg-[#161616] border border-white/15 inline-flex items-center justify-center text-[9px] font-semibold leading-tight uppercase text-stone-400">
              Cashfree Pay
            </span>
          </div>

          {/* Centered Uppercase Quick Links Row */}
          <div className="flex flex-wrap items-center justify-center gap-x-4 sm:gap-x-5 gap-y-2 text-[10.5px] tracking-[0.06em] uppercase text-stone-500 mb-3">
            <button
              type="button"
              onClick={() => setActiveInfoModal('shipping')}
              className="hover:text-stone-200 transition-colors cursor-pointer"
            >
              Shipping Policy
            </button>
            <button
              type="button"
              onClick={() => setActiveInfoModal('refund')}
              className="hover:text-stone-200 transition-colors cursor-pointer"
            >
              Refund and Return Policy
            </button>
            <button
              type="button"
              onClick={() => setActiveInfoModal('terms')}
              className="hover:text-stone-200 transition-colors cursor-pointer"
            >
              Terms of Service
            </button>
            <button
              type="button"
              onClick={() => setActiveInfoModal('privacy')}
              className="hover:text-stone-200 transition-colors cursor-pointer"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setActiveInfoModal('about')}
              className="hover:text-stone-200 transition-colors cursor-pointer"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => setActiveInfoModal('contact')}
              className="hover:text-stone-200 transition-colors cursor-pointer"
            >
              Contact
            </button>
          </div>

          {/* Copyright Line */}
          <p className="text-[12px] text-stone-400">
            All Rights Reserved. {storeName} © 2026
          </p>
        </div>

        {/* Bottom-Right Back-to-Top Circular Button */}
        <button
          type="button"
          onClick={scrollToTop}
          aria-label="Back to top"
          className="hidden sm:flex items-center justify-center w-9 h-9 rounded-full border border-white/25 hover:border-white text-stone-300 hover:text-white transition-colors absolute right-6 bottom-8 cursor-pointer"
        >
          <ChevronUp className="w-4 h-4" />
        </button>
      </div>

      {/* Policy / Contact / About Info Modal */}
      {activeModalData && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
          onClick={() => setActiveInfoModal(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white text-stone-900 shadow-2xl border border-stone-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50">
              <h4 className="text-base font-bold text-stone-900">{activeModalData.title}</h4>
              <button
                type="button"
                onClick={() => setActiveInfoModal(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-200/60 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-6 py-5 space-y-3 text-sm text-stone-600 leading-relaxed">
              {activeModalData.body.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>
            <div className="px-6 py-3.5 bg-stone-50 border-t border-stone-200 flex justify-end">
              <button
                type="button"
                onClick={() => setActiveInfoModal(null)}
                className="px-4 py-2 rounded-lg bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </footer>
  );
};
