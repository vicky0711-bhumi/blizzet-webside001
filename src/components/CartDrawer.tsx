import React from 'react';
import { X, Trash2, ShoppingBag, ArrowRight, Tag, CheckCircle2 } from 'lucide-react';
import type { AutoBundleOffer, CartItem, PromoCodeConfig, ShippingMethodConfig } from '../types';
import {
  calculatePromoDiscount,
  BRAND_LOGO,
  AUTO_BUNDLE_OFFERS,
  STORE_PROMOS,
  DEFAULT_SHIPPING_METHODS
} from '../data/products';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQuantity: (id: string, delta: number) => void;
  onRemoveItem: (id: string) => void;
  onProceedToCheckout: () => void;
  appliedPromo: string | null;
  onApplyPromo: (code: string) => boolean;
  onRemovePromo: () => void;
  saleSecondsLeft?: number;
  promos?: PromoCodeConfig[];
  autoBundles?: AutoBundleOffer[];
  shippingMethods?: ShippingMethodConfig[];
  logoUrl?: string;
  storeName?: string;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  items,
  onUpdateQuantity,
  onRemoveItem,
  onProceedToCheckout,
  appliedPromo,
  saleSecondsLeft = 0,
  promos = STORE_PROMOS,
  autoBundles = AUTO_BUNDLE_OFFERS,
  shippingMethods = DEFAULT_SHIPPING_METHODS,
  logoUrl = BRAND_LOGO,
  storeName = 'Blizzet'
}) => {
  if (!isOpen) return null;

  const mins = String(Math.floor(saleSecondsLeft / 60)).padStart(2, '0');
  const secs = String(saleSecondsLeft % 60).padStart(2, '0');

  const activeAutoBundles = autoBundles.filter((o) => o.active !== false);
  const subtotal = items.reduce((acc, item) => acc + item.product.price * item.quantity, 0);

  // Automatic bundle + optional extra promo discount calculation
  const { discountAmount, isFreeShippingCode, bundleHint, autoOfferLabel, freeItemsCount } =
    calculatePromoDiscount(items, subtotal, appliedPromo, promos, activeAutoBundles);

  const activeShippingOptions = shippingMethods.filter((m) => m.enabled !== false);
  const resolvedShippingOptions =
    activeShippingOptions.length > 0 ? activeShippingOptions : DEFAULT_SHIPPING_METHODS;
  const defaultShippingOption = resolvedShippingOptions[0];
  const baseShippingFee = Math.max(0, Number(defaultShippingOption?.price ?? 0));
  const shippingFee = isFreeShippingCode || subtotal === 0 ? 0 : baseShippingFee;
  const total = Math.max(0, subtotal - discountAmount + shippingFee);

  const offersBlock = (
    <div className="border-t border-orange-100 bg-gradient-to-b from-amber-50/60 to-white px-5 py-4 space-y-3">
      {/* Compact Synced Pastel Pink Countdown Header */}
      <div className="rounded-xl bg-[#ffedf7] border border-[#f9cbe3] px-4 py-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-extrabold text-[#ff66b2] leading-tight">
            Buy 3 Get 2 Free
          </div>
          <div className="text-[11px] font-medium text-[#d85a9b] mt-0.5 truncate">
            Buy 2 Get 1 Free &amp; Buy 5 Get 3 Free
          </div>
        </div>
        <div className="flex items-center gap-1 font-sans tabular-nums shrink-0 text-[#6c5ce7] font-bold text-base">
          <span>00</span>
          <span>:</span>
          <span>{mins}</span>
          <span>:</span>
          <span>{secs}</span>
        </div>
      </div>

      {/* Automatic Offers List */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-stone-700 uppercase tracking-wider">
            <Tag className="w-3.5 h-3.5 text-orange-600" />
            <span>Auto-Applied Offers</span>
          </div>
          <span className="text-[10px] font-semibold text-emerald-700">All products</span>
        </div>
        <div className="grid grid-cols-1 gap-1.5">
          {activeAutoBundles.map((offer) => (
            <div
              key={offer.id}
              className="w-full px-3 py-2 rounded-lg border border-orange-100 bg-white flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-orange-600">{offer.title}</div>
                <div className="text-[11px] text-stone-500 truncate">{offer.rule}</div>
              </div>
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity"
      />

      {/* Drawer Surface */}
      <div className="relative w-full max-w-md bg-white h-full shadow-2xl flex flex-col z-10 animate-in slide-in-from-right duration-300">
        {/* Header */}
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50">
          <div className="flex items-center gap-2.5 min-w-0">
            <img src={logoUrl} alt={storeName} className="h-7 w-auto object-contain shrink-0" />
            <span aria-hidden="true" className="text-stone-300">|</span>
            <div className="flex items-center gap-1.5 min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-stone-900 whitespace-nowrap">Your Bag</h2>
              <span className="text-xs text-stone-500 font-mono tabular-nums whitespace-nowrap">
                ({items.reduce((sum, item) => sum + item.quantity, 0)})
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close cart drawer"
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cart Item List */}
        <div className="flex-1 overflow-y-auto flex flex-col justify-between">
          <div className="px-6 py-4 divide-y divide-stone-100">
            {items.length > 0 ? (
              items.map((item) => (
                <div key={item.id} className="py-4 flex gap-4 first:pt-0 last:pb-0">
                  {/* Thumbnail */}
                  <div className="w-20 h-24 rounded-lg bg-stone-100 overflow-hidden shrink-0 border border-stone-200">
                    <img
                      src={item.product.image}
                      alt={item.product.name}
                      className="w-full h-full object-cover object-center"
                      referrerPolicy="no-referrer"
                    />
                  </div>

                  {/* Details */}
                  <div className="flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-semibold text-stone-900 leading-snug">
                          {item.product.name}
                        </h4>
                        <button
                          onClick={() => onRemoveItem(item.id)}
                          aria-label="Remove item"
                          className="text-stone-400 hover:text-rose-600 p-1 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2 text-xs text-stone-500 mt-1 font-medium">
                        <span>Size: <strong className="text-stone-800 font-mono">{item.selectedSize}</strong></span>
                        <span aria-hidden="true">·</span>
                        <span>Color: <strong className="text-stone-800">{item.selectedColor}</strong></span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between mt-3">
                      {/* Stepper */}
                      <div className="flex items-center border border-stone-200 rounded-md">
                        <button
                          onClick={() => onUpdateQuantity(item.id, -1)}
                          className="w-7 h-7 flex items-center justify-center text-stone-600 hover:bg-stone-100 transition-colors text-xs font-mono font-bold"
                        >
                          -
                        </button>
                        <span className="w-8 text-center text-xs font-mono font-semibold text-stone-900 tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() => onUpdateQuantity(item.id, 1)}
                          className="w-7 h-7 flex items-center justify-center text-stone-600 hover:bg-stone-100 transition-colors text-xs font-mono font-bold"
                        >
                          +
                        </button>
                      </div>

                      {/* Price */}
                      <div className="text-right">
                        <span className="text-sm font-bold font-mono text-stone-900 tabular-nums">
                          ₹{(item.product.price * item.quantity).toFixed(0)}
                        </span>
                        {item.product.originalPrice > item.product.price && (
                          <span className="block text-[11px] text-stone-400 line-through font-mono tabular-nums">
                            ₹{(item.product.originalPrice * item.quantity).toFixed(0)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="flex flex-col items-center justify-center text-center py-10">
                <div className="w-16 h-16 rounded-full bg-stone-100 flex items-center justify-center text-stone-400 mb-4">
                  <ShoppingBag className="w-8 h-8" />
                </div>
                <h3 className="text-base font-semibold text-stone-900">Your bag is empty</h3>
                <p className="text-xs text-stone-500 max-w-xs mt-1 mb-6">
                  Explore our gentle organic cotton baby rompers, summer co-ords, and dungarees.
                </p>
                <button
                  onClick={onClose}
                  className="px-5 py-2.5 rounded-lg bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 transition-colors cursor-pointer"
                >
                  Start Shopping
                </button>
              </div>
            )}
          </div>

          {offersBlock}
        </div>

        {/* Footer / Checkout Module */}
        {items.length > 0 && (
          <div className="p-6 bg-stone-50 border-t border-stone-200 flex flex-col gap-3">
            {/* Auto-Applied Bundle Offer Status */}
            <div className={`px-3 py-2.5 rounded-lg border text-xs space-y-1 ${
              freeItemsCount > 0
                ? 'bg-[#ffedf7] border-[#f9cbe3] text-[#b83f81]'
                : 'bg-amber-50/70 border-orange-200 text-stone-700'
            }`}>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-bold">
                  <Tag className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {autoOfferLabel
                      ? `${autoOfferLabel} Auto-Applied!`
                      : 'Buy 2 Get 1 · Buy 3 Get 2 · Buy 5 Get 3 Free'}
                  </span>
                </span>
                {freeItemsCount > 0 && (
                  <span className="font-mono text-[11px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 shrink-0">
                    -₹{discountAmount.toFixed(0)}
                  </span>
                )}
              </div>
              {bundleHint && (
                <p className="text-[11px] opacity-90">{bundleHint}</p>
              )}
            </div>

            {/* Calculations Breakdown */}
            <div className="space-y-1.5 text-xs pt-1 border-t border-stone-200/60">
              <div className="flex justify-between text-stone-600">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">₹{subtotal.toFixed(0)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-600 font-medium">
                  <span>
                    {autoOfferLabel
                      ? `Auto Offer (${autoOfferLabel})`
                      : `Discount (${appliedPromo})`}
                  </span>
                  <span className="font-mono tabular-nums">-₹{discountAmount.toFixed(0)}</span>
                </div>
              )}
              <div className="flex justify-between text-stone-600">
                <span>Shipping</span>
                <span className="font-mono tabular-nums">
                  {shippingFee === 0 ? <strong className="text-emerald-600 font-normal">Free</strong> : `₹${shippingFee.toFixed(0)}`}
                </span>
              </div>
              <div className="flex justify-between text-stone-900 text-sm font-bold pt-2 border-t border-stone-200">
                <span>Estimated Total</span>
                <span className="font-mono tabular-nums">₹{total.toFixed(0)}</span>
              </div>
            </div>

            {/* Checkout Action Button */}
            <button
              onClick={() => {
                onClose();
                onProceedToCheckout();
              }}
              className="w-full py-3.5 px-4 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-semibold text-sm transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer mt-1"
            >
              <span>Proceed to Checkout</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
