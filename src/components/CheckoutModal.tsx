import React, { useState, useRef, useEffect } from 'react';
import {
  CheckCircle,
  ChevronDown,
  HelpCircle,
  Search,
  Printer,
  ArrowLeft,
  Lock,
  AlertCircle
} from 'lucide-react';
import { CartItem, Order, OrderCustomer, Product, ShippingMethodConfig } from '../types';
import { BRAND_LOGO, DEFAULT_SHIPPING_METHODS, INITIAL_PRODUCTS } from '../data/products';
import {
  getOrCreateFbp,
  getOrCaptureFbc,
  getOrCreateGaClientId,
  trackPixelEvent
} from '../utils/pixelTracker';

const isTrustedCashfreeLink = (urlString: string): boolean => {
  try {
    const parsed = new URL(urlString);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'cashfree.com' || parsed.hostname.endsWith('.cashfree.com'))
    );
  } catch {
    return false;
  }
};

const normalizeIndianPhone = (input: string): string => {
  const digits = input.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
};

const INDIAN_STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal'
];

interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  appliedPromo: string | null;
  onOrderSuccess: (order: Order) => void;
  initialCashfreeOrderId?: string | null;
  onClearCashfreeOrderId?: () => void;
  shippingMethods?: ShippingMethodConfig[];
  logoUrl?: string;
  storeName?: string;
  allProducts?: Product[];
  sessionId?: string;
}

const formatINR = (amount: number) =>
  `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const formatSizeLabel = (size: string) => {
  if (/^\d+-\d+M$/i.test(size)) {
    return size.replace('-', '–').replace(/M$/i, ' Months');
  }
  return size;
};

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  isOpen,
  onClose,
  items,
  subtotal,
  discount,
  shippingFee: _shippingFee,
  total: _total,
  appliedPromo,
  onOrderSuccess,
  initialCashfreeOrderId = null,
  onClearCashfreeOrderId,
  shippingMethods = DEFAULT_SHIPPING_METHODS,
  logoUrl = BRAND_LOGO,
  storeName = 'Blizzet',
  allProducts = INITIAL_PRODUCTS,
  sessionId
}) => {
  const activeShippingOptions = shippingMethods.filter((m) => m.enabled !== false);
  const resolvedShippingOptions =
    activeShippingOptions.length > 0 ? activeShippingOptions : DEFAULT_SHIPPING_METHODS;

  const [step, setStep] = useState<'form' | 'success'>('form');
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [emailOffers, setEmailOffers] = useState(false);
  const [saveInfo, setSaveInfo] = useState(false);
  const [shippingMethod, setShippingMethod] = useState<string>(
    resolvedShippingOptions[0]?.id || 'economy'
  );
  const [billingMode, setBillingMode] = useState<'same' | 'different'>('same');
  const [showSignInHint, setShowSignInHint] = useState(false);
  const [activeTooltip, setActiveTooltip] = useState<'email' | 'phone' | 'shipping' | null>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!resolvedShippingOptions.some((m) => m.id === shippingMethod)) {
      setShippingMethod(resolvedShippingOptions[0]?.id || 'economy');
    }
  }, [resolvedShippingOptions, shippingMethod]);

  const [country, setCountry] = useState('India');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [apartment, setApartment] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Gujarat');
  const [pinCode, setPinCode] = useState('');
  const [phone, setPhone] = useState('');

  const [billingCountry, setBillingCountry] = useState('India');
  const [billingFirstName, setBillingFirstName] = useState('');
  const [billingLastName, setBillingLastName] = useState('');
  const [billingAddress, setBillingAddress] = useState('');
  const [billingApartment, setBillingApartment] = useState('');
  const [billingCity, setBillingCity] = useState('');
  const [billingState, setBillingState] = useState('Gujarat');
  const [billingPinCode, setBillingPinCode] = useState('');
  const [billingPhone, setBillingPhone] = useState('');

  const [errors, setErrors] = useState<{ [key: string]: string }>({});
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentStatusText, setPaymentStatusText] = useState<string>('Redirecting to Cashfree...');

  // Live Abandoned Checkout capture (debounced while customer fills contact/address)
  useEffect(() => {
    if (!isOpen || step !== 'form' || items.length === 0) return;
    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
    const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
    const hasContact = validEmail || (fullName.length >= 2 && phone.replace(/\D/g, '').length >= 8);
    if (!hasContact) return;

    const timer = window.setTimeout(() => {
      void fetch('/api/checkout/abandon', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: sessionId || `chk_${Date.now()}`,
          email: email.trim(),
          customerName: fullName || email.trim(),
          phone: phone.replace(/\D/g, ''),
          city: city.trim(),
          state: stateName,
          country,
          total: Math.max(0, subtotal - discount),
          items: items.map((it) => ({
            name: it.product.name,
            quantity: it.quantity,
            price: it.product.price,
            image: it.product.image
          }))
        })
      }).catch(() => undefined);
    }, 900);

    return () => window.clearTimeout(timer);
  }, [isOpen, step, email, firstName, lastName, phone, city, stateName, country, subtotal, discount, items, sessionId]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const paymentInFlightRef = useRef<boolean>(false);
  const verifiedReturnIdRef = useRef<string | null>(null);

  // Scroll to top when checkout page opens
  useEffect(() => {
    if (isOpen && !initialCashfreeOrderId) {
      window.scrollTo(0, 0);
      setStep('form');
      setErrors({});
      setPaymentError(null);
      setShowSignInHint(false);
      paymentInFlightRef.current = false;
    }
  }, [isOpen, initialCashfreeOrderId]);

  const verifyCashfreePayment = async (
    orderId: string,
    fallbackCustomer?: OrderCustomer,
    fallbackItems?: CartItem[],
    fallbackTotals?: { subtotal: number; discount: number; shippingFee: number; total: number }
  ) => {
    setIsSubmitting(true);
    setPaymentStatusText('Verifying payment with Cashfree...');
    setPaymentError(null);

    try {
      const response = await fetch(
        `/api/cashfree/verify-order?orderId=${encodeURIComponent(orderId)}`
      );
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setPaymentError(data.error || 'Could not verify payment status with Cashfree.');
        return;
      }

      if (!data.paid) {
        const statusLabel =
          data.orderStatus === 'EXPIRED'
            ? 'expired'
            : data.orderStatus === 'CANCELLED'
              ? 'was cancelled'
              : 'is still pending';
        setPaymentError(
          `Your Cashfree payment ${statusLabel} (Order ${orderId}). Please click Pay now to try again.`
        );
        return;
      }

      const snapshot = data.orderSnapshot as
        | {
            createdAt: string;
            subtotal: number;
            discount: number;
            shippingFee: number;
            total: number;
            customer: {
              fullName: string;
              email: string;
              phone: string;
              address: string;
              city: string;
              state: string;
              postalCode: string;
            };
            items: Array<{
              productId: string;
              quantity: number;
              selectedSize: string;
              selectedColor: string;
            }>;
          }
        | null
        | undefined;

      const resolvedItems: CartItem[] =
        fallbackItems && fallbackItems.length > 0
          ? fallbackItems
          : (snapshot?.items || [])
              .map((entry) => {
                const product =
                  allProducts.find((p) => p.id === entry.productId) ||
                  INITIAL_PRODUCTS.find((p) => p.id === entry.productId);
                if (!product) return null;
                return {
                  id: `${entry.productId}-${entry.selectedSize}-${entry.selectedColor}`,
                  product,
                  selectedSize: entry.selectedSize,
                  selectedColor: entry.selectedColor,
                  quantity: entry.quantity
                };
              })
              .filter(Boolean) as CartItem[];

      const resolvedCustomer: OrderCustomer = fallbackCustomer || {
        fullName: snapshot?.customer.fullName || `${storeName} Customer`,
        email: snapshot?.customer.email || '',
        phone: snapshot?.customer.phone || '',
        address: snapshot?.customer.address || '',
        city: snapshot?.customer.city || '',
        state: snapshot?.customer.state || 'Gujarat',
        postalCode: snapshot?.customer.postalCode || '',
        paymentMethod: 'upi',
        orderNotes: 'Paid via Cashfree Payment Gateway'
      };

      const estDate = new Date();
      estDate.setDate(estDate.getDate() + 4);
      const deliveryString = estDate.toLocaleDateString('en-IN', {
        weekday: 'short',
        month: 'short',
        day: 'numeric'
      });

      const confirmedOrder: Order = {
        id: orderId,
        createdAt: snapshot?.createdAt || new Date().toISOString(),
        items: resolvedItems,
        subtotal: fallbackTotals?.subtotal ?? snapshot?.subtotal ?? data.amount ?? 0,
        discount: fallbackTotals?.discount ?? snapshot?.discount ?? 0,
        shippingFee: fallbackTotals?.shippingFee ?? snapshot?.shippingFee ?? 0,
        total: data.amount || fallbackTotals?.total || snapshot?.total || 0,
        customer: resolvedCustomer,
        status: 'Confirmed',
        estimatedDelivery: deliveryString
      };

      setCreatedOrder(confirmedOrder);
      setStep('success');
      onOrderSuccess(confirmedOrder);
      onClearCashfreeOrderId?.();
      window.scrollTo(0, 0);

      const nameParts = (confirmedOrder.customer.fullName || '').trim().split(/\s+/);
      trackPixelEvent('Purchase', {
        pageType: 'thank_you',
        orderId,
        value: confirmedOrder.total,
        currency: 'INR',
        items: confirmedOrder.items.map((it) => ({
          id: it.product.id,
          name: it.product.name,
          category: it.product.categoryLabel,
          variant: `${it.selectedSize}/${it.selectedColor}`,
          price: it.product.price,
          quantity: it.quantity
        })),
        user: {
          email: confirmedOrder.customer.email,
          phone: confirmedOrder.customer.phone,
          firstName: nameParts[0] || '',
          lastName: nameParts.slice(1).join(' '),
          address: confirmedOrder.customer.address,
          city: confirmedOrder.customer.city,
          state: confirmedOrder.customer.state,
          postalCode: confirmedOrder.customer.postalCode
        },
        eventIdOverride: `purchase_${orderId}`,
        skipServerMirror: true
      });
    } catch {
      setPaymentError('Network error while verifying your Cashfree payment.');
    } finally {
      paymentInFlightRef.current = false;
      setIsSubmitting(false);
    }
  };

  // Automatically verify if Cashfree redirected the customer back with ?cashfree_order_id=...
  useEffect(() => {
    if (!isOpen || !initialCashfreeOrderId) return;
    if (verifiedReturnIdRef.current === initialCashfreeOrderId) return;
    verifiedReturnIdRef.current = initialCashfreeOrderId;
    void verifyCashfreePayment(initialCashfreeOrderId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialCashfreeOrderId]);

  // Pre-fill saved checkout details if user opted in earlier
  useEffect(() => {
    if (!isOpen) return;
    try {
      const saved = localStorage.getItem('kidzzone_checkout_info');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.email) setEmail(parsed.email);
        if (parsed.firstName) setFirstName(parsed.firstName);
        if (parsed.lastName) setLastName(parsed.lastName);
        if (parsed.address) setAddress(parsed.address);
        if (parsed.apartment) setApartment(parsed.apartment);
        if (parsed.city) setCity(parsed.city);
        if (parsed.stateName) setStateName(parsed.stateName);
        if (parsed.pinCode) setPinCode(parsed.pinCode);
        if (parsed.phone) setPhone(parsed.phone);
        if (parsed.country) setCountry(parsed.country);
        setSaveInfo(true);
      }
    } catch {
      // ignore storage errors
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const selectedShippingOption =
    resolvedShippingOptions.find((m) => m.id === shippingMethod) || resolvedShippingOptions[0];
  const activeShippingFee = Math.max(0, Number(selectedShippingOption?.price ?? 0));
  const activeTotal = Math.max(0, subtotal - discount) + activeShippingFee;
  const displayItems = step === 'success' && createdOrder ? createdOrder.items : items;
  const displaySubtotal = step === 'success' && createdOrder ? createdOrder.subtotal : subtotal;
  const displayDiscount = step === 'success' && createdOrder ? createdOrder.discount : discount;
  const displayShipping = step === 'success' && createdOrder ? createdOrder.shippingFee : activeShippingFee;
  const displayTotal = step === 'success' && createdOrder ? createdOrder.total : activeTotal;

  const validate = () => {
    const errs: { [key: string]: string } = {};
    const cleanPhone = normalizeIndianPhone(phone);

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = 'Enter a valid email';
    }
    if (!firstName.trim()) errs.firstName = 'Enter a first name';
    if (!lastName.trim()) errs.lastName = 'Enter a last name';
    if (!address.trim()) errs.address = 'Enter an address';
    if (!city.trim()) errs.city = 'Enter a city';
    if (!pinCode.trim() || !/^\d{6}$/.test(pinCode.trim())) {
      errs.pinCode = 'Enter a valid 6-digit PIN code';
    }
    if (phone.trim().length > 0 && !/^\d{10}$/.test(cleanPhone)) {
      errs.phone = 'Enter a valid 10-digit mobile number or leave it blank';
    }
    if (billingMode === 'different') {
      if (!billingFirstName.trim()) errs.billingFirstName = 'Enter a first name';
      if (!billingLastName.trim()) errs.billingLastName = 'Enter a last name';
      if (!billingAddress.trim()) errs.billingAddress = 'Enter a billing address';
      if (!billingCity.trim()) errs.billingCity = 'Enter a city';
      if (!billingPinCode.trim() || !/^\d{6}$/.test(billingPinCode.trim())) {
        errs.billingPinCode = 'Enter a valid 6-digit PIN code';
      }
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;
    if (paymentInFlightRef.current) return;
    setPaymentError(null);
    if (!validate()) return;

    const cleanPhone = normalizeIndianPhone(phone);
    paymentInFlightRef.current = true;
    setIsSubmitting(true);
    setPaymentStatusText('Redirecting to Cashfree...');

    if (saveInfo) {
      try {
        localStorage.setItem(
          'kidzzone_checkout_info',
          JSON.stringify({
            email: email.trim(),
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            address: address.trim(),
            apartment: apartment.trim(),
            city: city.trim(),
            stateName,
            pinCode: pinCode.trim(),
            phone: cleanPhone,
            country
          })
        );
      } catch {
        // ignore storage errors
      }
    } else {
      try {
        localStorage.removeItem('kidzzone_checkout_info');
      } catch {
        // ignore
      }
    }

    const customer: OrderCustomer = {
      fullName: `${firstName.trim()} ${lastName.trim()}`.trim(),
      email: email.trim(),
      phone: cleanPhone,
      address: apartment.trim() ? `${address.trim()}, ${apartment.trim()}` : address.trim(),
      city: city.trim(),
      state: stateName,
      postalCode: pinCode.trim(),
      paymentMethod: 'upi',
      orderNotes: `Cashfree (UPI, Card, Intl Card, Apple Pay, Wallet)${emailOffers ? ' · Subscribed to offers' : ''}`
    };

    trackPixelEvent('AddPaymentInfo', {
      pageType: 'checkout',
      value: activeTotal,
      currency: 'INR',
      items: items.map((item) => ({
        id: item.product.id,
        name: item.product.name,
        category: item.product.categoryLabel,
        variant: `${item.selectedSize}/${item.selectedColor}`,
        price: item.product.price,
        quantity: item.quantity
      })),
      user: {
        email: email.trim(),
        phone: cleanPhone,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        address: address.trim(),
        city: city.trim(),
        state: stateName,
        postalCode: pinCode.trim()
      }
    });

    try {
      let createRes = await fetch('/api/cashfree/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: items.map((item) => ({
            productId: item.product.id,
            quantity: item.quantity,
            selectedSize: item.selectedSize,
            selectedColor: item.selectedColor
          })),
          customer: {
            email: email.trim(),
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            address: address.trim(),
            apartment: apartment.trim(),
            city: city.trim(),
            state: stateName,
            pinCode: pinCode.trim(),
            phone: cleanPhone
          },
          shippingMethod,
          appliedPromo,
          sessionId,
          tracking: {
            fbp: getOrCreateFbp(),
            fbc: getOrCaptureFbc(),
            gaClientId: getOrCreateGaClientId(),
            sourceUrl: window.location.href
          }
        })
      });

      let orderData: Record<string, unknown> = {};
      const ct = createRes.headers.get('content-type') || '';
      if (!createRes.ok || !ct.includes('application/json')) {
        // Fallback to PHP endpoint for Hostinger shared hosting
        createRes = await fetch('/api/cashfree/create-order.php', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items: items.map((item) => ({
              productId: item.product.id,
              quantity: item.quantity,
              selectedSize: item.selectedSize,
              selectedColor: item.selectedColor
            })),
            customer: {
              email: email.trim(),
              firstName: firstName.trim(),
              lastName: lastName.trim(),
              address: address.trim(),
              apartment: apartment.trim(),
              city: city.trim(),
              state: stateName,
              pinCode: pinCode.trim(),
              phone: cleanPhone
            },
            shippingMethod,
            appliedPromo,
            sessionId
          })
        });
      }

      orderData = await createRes.json().catch(() => ({}));
      if (!createRes.ok || !orderData.linkUrl || !orderData.orderId) {
        setPaymentError(
          typeof orderData.error === 'string' && orderData.error.trim()
            ? orderData.error.trim()
            : 'Could not start Cashfree payment. Please check your details and try again.'
        );
        paymentInFlightRef.current = false;
        setIsSubmitting(false);
        return;
      }

      const redirectUrl = String(orderData.linkUrl);
      if (!isTrustedCashfreeLink(redirectUrl)) {
        setPaymentError('Received an unexpected payment URL from server. Please try again.');
        paymentInFlightRef.current = false;
        setIsSubmitting(false);
        return;
      }

      // Direct redirect straight to Cashfree hosted checkout URL (no intermediate card).
      // Keep paymentInFlightRef / isSubmitting locked true so duplicate orders cannot fire.
      setPaymentStatusText('Redirecting to Cashfree...');
      try {
        if (window.top && window.top !== window.self) {
          window.top.location.assign(redirectUrl);
          return;
        }
      } catch {
        // Fallback to same-frame navigation if top navigation is restricted by iframe sandbox.
      }
      window.location.assign(redirectUrl);
    } catch (err) {
      setPaymentError(
        err instanceof Error
          ? err.message
          : 'Unable to connect to Cashfree Payment Gateway. Please try again.'
      );
      paymentInFlightRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handlePrintReceipt = () => {
    window.print();
  };

  const inputBase =
    'w-full h-[46px] px-3.5 text-[13.5px] text-[#111111] placeholder:text-[#707070] bg-white border rounded-[5px] outline-none transition-colors focus:border-[#1773b0] focus:ring-1 focus:ring-[#1773b0]';

  return (
    <div className="min-h-screen w-full bg-white text-[#111111] font-sans flex flex-col">
      {/* Top Minimal White Header with Kidzzone Logo */}
      <header className="w-full bg-white border-b border-[#e5e5e5] shrink-0">
        <div className="max-w-[1140px] mx-auto px-5 sm:px-8 py-4 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            aria-label={`Return to ${storeName} store`}
            className="flex items-center cursor-pointer bg-transparent"
          >
            <img
              src={logoUrl}
              alt={storeName}
              className="h-9 sm:h-10 w-auto object-contain bg-transparent"
            />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#1773b0] hover:underline cursor-pointer print:hidden"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to store</span>
          </button>
        </div>
      </header>

      {/* Main Split Two-Column Checkout Surface */}
      <div className="flex-1 w-full lg:bg-[linear-gradient(to_right,#ffffff_55%,#fafafa_55%)]">
        <div className="max-w-[1140px] mx-auto min-h-[calc(100vh-73px)] grid grid-cols-1 lg:grid-cols-[minmax(0,55%)_minmax(0,45%)]">
          {/* LEFT COLUMN: Checkout Form or Success Confirmation */}
          <div className="bg-white px-5 sm:px-8 lg:pl-8 lg:pr-11 py-8 lg:py-9">
            {step === 'form' ? (
              <form onSubmit={handleSubmit} noValidate className="max-w-[540px] lg:ml-auto space-y-6">
                {/* 1. Contact */}
                <section>
                  <div className="flex items-baseline justify-between mb-3">
                    <h1 className="text-[20px] font-semibold text-[#111111] tracking-[-0.01em]">
                      Contact
                    </h1>
                    <button
                      type="button"
                      onClick={() => {
                        setShowSignInHint(true);
                        emailInputRef.current?.focus();
                      }}
                      className="text-[13px] text-[#1773b0] underline underline-offset-2 hover:text-[#115a8b] cursor-pointer"
                    >
                      Sign in
                    </button>
                  </div>

                  {showSignInHint && (
                    <div className="mb-3 px-3.5 py-2.5 rounded-[5px] bg-[#f0f5ff] border border-[#c7dcff] text-[12px] text-[#1e40af]">
                      Enter your email below to check out as a guest and receive order tracking updates.
                    </div>
                  )}

                  <div className="relative">
                    <input
                      ref={emailInputRef}
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
                      }}
                      placeholder="Email"
                      className={`${inputBase} pr-10 ${errors.email ? 'border-[#e02424]' : 'border-[#dedede]'}`}
                    />
                    <button
                      type="button"
                      aria-label="Email help"
                      onMouseEnter={() => setActiveTooltip('email')}
                      onMouseLeave={() => setActiveTooltip(null)}
                      onClick={() => setActiveTooltip(activeTooltip === 'email' ? null : 'email')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#707070] hover:text-[#111111] cursor-pointer"
                    >
                      <HelpCircle className="w-[18px] h-[18px]" strokeWidth={1.6} />
                    </button>
                    {activeTooltip === 'email' && (
                      <div className="absolute right-0 bottom-full mb-2 w-56 bg-[#111111] text-white text-[11px] rounded-[5px] px-3 py-2 shadow-lg z-20">
                        We use this email to send your order receipt and delivery tracking link.
                      </div>
                    )}
                  </div>
                  {errors.email && (
                    <p className="text-[12px] text-[#e02424] mt-1">{errors.email}</p>
                  )}

                  <label className="mt-3 flex items-center gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={emailOffers}
                      onChange={(e) => setEmailOffers(e.target.checked)}
                      className="w-[16px] h-[16px] rounded-[3px] border border-[#dedede] accent-[#005bd3] cursor-pointer"
                    />
                    <span className="text-[13px] text-[#111111]">Email me with news and offers</span>
                  </label>
                </section>

                {/* 2. Delivery */}
                <section>
                  <h2 className="text-[20px] font-semibold text-[#111111] tracking-[-0.01em] mb-3">
                    Delivery
                  </h2>

                  <div className="space-y-3">
                    {/* Country/Region Floating Label Select */}
                    <div className="relative">
                      <label className="absolute left-3.5 top-1.5 text-[11px] text-[#707070] pointer-events-none">
                        Country/Region
                      </label>
                      <select
                        value={country}
                        onChange={(e) => setCountry(e.target.value)}
                        className="w-full h-[48px] pt-4 pb-1 px-3.5 pr-9 text-[13.5px] text-[#111111] bg-white border border-[#dedede] rounded-[5px] appearance-none outline-none focus:border-[#1773b0] focus:ring-1 focus:ring-[#1773b0] cursor-pointer"
                      >
                        <option value="India">India</option>
                      </select>
                      <ChevronDown className="w-4 h-4 text-[#707070] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>

                    {/* First Name & Last Name */}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <input
                          type="text"
                          value={firstName}
                          onChange={(e) => {
                            setFirstName(e.target.value);
                            if (errors.firstName) setErrors((prev) => ({ ...prev, firstName: '' }));
                          }}
                          placeholder="First name"
                          className={`${inputBase} ${errors.firstName ? 'border-[#e02424]' : 'border-[#dedede]'}`}
                        />
                        {errors.firstName && (
                          <p className="text-[12px] text-[#e02424] mt-1">{errors.firstName}</p>
                        )}
                      </div>
                      <div>
                        <input
                          type="text"
                          value={lastName}
                          onChange={(e) => {
                            setLastName(e.target.value);
                            if (errors.lastName) setErrors((prev) => ({ ...prev, lastName: '' }));
                          }}
                          placeholder="Last name"
                          className={`${inputBase} ${errors.lastName ? 'border-[#e02424]' : 'border-[#dedede]'}`}
                        />
                        {errors.lastName && (
                          <p className="text-[12px] text-[#e02424] mt-1">{errors.lastName}</p>
                        )}
                      </div>
                    </div>

                    {/* Address with search icon */}
                    <div>
                      <div className="relative">
                        <input
                          type="text"
                          value={address}
                          onChange={(e) => {
                            setAddress(e.target.value);
                            if (errors.address) setErrors((prev) => ({ ...prev, address: '' }));
                          }}
                          placeholder="Address"
                          className={`${inputBase} pr-10 ${errors.address ? 'border-[#e02424]' : 'border-[#dedede]'}`}
                        />
                        <Search
                          className="w-[16px] h-[16px] text-[#707070] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                          strokeWidth={1.7}
                        />
                      </div>
                      {errors.address && (
                        <p className="text-[12px] text-[#e02424] mt-1">{errors.address}</p>
                      )}
                    </div>

                    {/* Apartment */}
                    <div>
                      <input
                        type="text"
                        value={apartment}
                        onChange={(e) => setApartment(e.target.value)}
                        placeholder="Apartment, suite, etc. (optional)"
                        className={`${inputBase} border-[#dedede]`}
                      />
                    </div>

                    {/* City / State / PIN code */}
                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <input
                          type="text"
                          value={city}
                          onChange={(e) => {
                            setCity(e.target.value);
                            if (errors.city) setErrors((prev) => ({ ...prev, city: '' }));
                          }}
                          placeholder="City"
                          className={`${inputBase} ${errors.city ? 'border-[#e02424]' : 'border-[#dedede]'}`}
                        />
                        {errors.city && (
                          <p className="text-[12px] text-[#e02424] mt-1">{errors.city}</p>
                        )}
                      </div>

                      <div className="relative">
                        <label className="absolute left-3.5 top-1 text-[10.5px] text-[#707070] pointer-events-none">
                          State
                        </label>
                        <select
                          value={stateName}
                          onChange={(e) => setStateName(e.target.value)}
                          className="w-full h-[46px] pt-3.5 pb-1 px-3.5 pr-8 text-[13.5px] text-[#111111] bg-white border border-[#dedede] rounded-[5px] appearance-none outline-none focus:border-[#1773b0] focus:ring-1 focus:ring-[#1773b0] cursor-pointer"
                        >
                          {INDIAN_STATES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="w-4 h-4 text-[#707070] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>

                      <div>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={pinCode}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                            setPinCode(digits);
                            if (errors.pinCode) setErrors((prev) => ({ ...prev, pinCode: '' }));
                          }}
                          placeholder="PIN code"
                          className={`${inputBase} ${errors.pinCode ? 'border-[#e02424]' : 'border-[#dedede]'}`}
                        />
                        {errors.pinCode && (
                          <p className="text-[12px] text-[#e02424] mt-1">{errors.pinCode}</p>
                        )}
                      </div>
                    </div>

                    {/* Phone (optional) */}
                    <div>
                      <div className="relative">
                        <input
                          type="tel"
                          inputMode="tel"
                          value={phone}
                          onChange={(e) => {
                            setPhone(e.target.value);
                            if (errors.phone) setErrors((prev) => ({ ...prev, phone: '' }));
                          }}
                          placeholder="Phone (optional)"
                          className={`${inputBase} pr-10 ${errors.phone ? 'border-[#e02424]' : 'border-[#dedede]'}`}
                        />
                        <button
                          type="button"
                          aria-label="Phone help"
                          onMouseEnter={() => setActiveTooltip('phone')}
                          onMouseLeave={() => setActiveTooltip(null)}
                          onClick={() => setActiveTooltip(activeTooltip === 'phone' ? null : 'phone')}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#707070] hover:text-[#111111] cursor-pointer"
                        >
                          <HelpCircle className="w-[18px] h-[18px]" strokeWidth={1.6} />
                        </button>
                        {activeTooltip === 'phone' && (
                          <div className="absolute right-0 bottom-full mb-2 w-60 bg-[#111111] text-white text-[11px] rounded-[5px] px-3 py-2 shadow-lg z-20">
                            In case we need to contact you about your order.
                          </div>
                        )}
                      </div>
                      {errors.phone && (
                        <p className="text-[12px] text-[#e02424] mt-1">{errors.phone}</p>
                      )}
                    </div>

                    <label className="pt-0.5 flex items-center gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={saveInfo}
                        onChange={(e) => setSaveInfo(e.target.checked)}
                        className="w-[16px] h-[16px] rounded-[3px] border border-[#dedede] accent-[#005bd3] cursor-pointer"
                      />
                      <span className="text-[13px] text-[#111111]">
                        Save this information for next time
                      </span>
                    </label>
                  </div>
                </section>

                {/* 3. Shipping method */}
                <section>
                  <h2 className="text-[15px] font-semibold text-[#111111] mb-2.5">
                    Shipping method
                  </h2>

                  <div className="rounded-[5px]">
                    {resolvedShippingOptions.map((option, idx) => {
                      const isSelected = shippingMethod === option.id;
                      const isFirst = idx === 0;
                      const isLast = idx === resolvedShippingOptions.length - 1;
                      const roundClass =
                        isFirst && isLast
                          ? 'rounded-[5px]'
                          : isFirst
                            ? 'rounded-t-[5px]'
                            : isLast
                              ? 'rounded-b-[5px]'
                              : '';

                      return (
                        <label
                          key={option.id}
                          onClick={() => setShippingMethod(option.id)}
                          className={`flex items-start justify-between gap-3 px-4 py-3.5 cursor-pointer relative transition-colors ${roundClass} ${
                            isSelected
                              ? `border border-[#1773b0] bg-[#f0f5ff] z-10 ${!isFirst ? '-mt-[1px]' : ''}`
                              : `border border-[#dedede] bg-white ${!isFirst ? 'border-t-0' : ''}`
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <span
                              className={`mt-0.5 w-[18px] h-[18px] rounded-full flex items-center justify-center shrink-0 transition-colors ${
                                isSelected
                                  ? 'bg-[#005bd3]'
                                  : 'bg-white border border-[#c9c9c9]'
                              }`}
                            >
                              {isSelected && (
                                <span className="w-[6px] h-[6px] rounded-full bg-white" />
                              )}
                            </span>
                            <div>
                              <div className="text-[13.5px] font-medium text-[#111111] leading-snug">
                                {option.name}
                              </div>
                              <div className="text-[12.5px] text-[#555555] mt-0.5">
                                {option.eta}
                              </div>
                            </div>
                          </div>
                          <span className="text-[13.5px] font-semibold text-[#111111] tabular-nums uppercase shrink-0">
                            {option.price <= 0 ? 'FREE' : formatINR(option.price)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </section>

                {/* 4. Payment */}
                <section>
                  <h2 className="text-[20px] font-semibold text-[#111111] tracking-[-0.01em]">
                    Payment
                  </h2>
                  <p className="text-[13px] text-[#707070] mt-0.5 mb-3">
                    All transactions are secure and encrypted.
                  </p>

                  <div className="border border-[#1773b0] rounded-[5px] overflow-hidden">
                    {/* Selected Cashfree Header Row */}
                    <div className="bg-[#f0f5ff] border-b border-[#1773b0] px-4 py-3.5 flex items-center justify-between gap-3">
                      <span className="text-[13px] font-medium text-[#111111] leading-[1.35]">
                        Cashfree (UPI, Card, Intl Card, Apple Pay, Wallet)
                      </span>

                      {/* Payment Brand Badges matching screenshot */}
                      <div className="flex items-center gap-1 shrink-0">
                        {/* UPI Badge */}
                        <span className="h-[22px] px-1.5 rounded-[3px] border border-[#dedede] bg-white inline-flex items-center justify-center">
                          <span className="text-[9px] font-extrabold italic tracking-tighter text-[#4d4d4d] leading-none">
                            UPI
                          </span>
                          <span className="ml-0.5 inline-block w-0 h-0 border-y-[3.5px] border-y-transparent border-l-[4px] border-l-[#097939]" />
                        </span>

                        {/* VISA Badge */}
                        <span className="h-[22px] px-1.5 rounded-[3px] bg-[#1a1f71] inline-flex items-center justify-center">
                          <span className="text-[9px] font-extrabold italic tracking-tight text-white leading-none">
                            VISA
                          </span>
                        </span>

                        {/* Mastercard Badge */}
                        <span className="h-[22px] w-[34px] rounded-[3px] bg-[#000000] inline-flex items-center justify-center">
                          <span className="w-[11px] h-[11px] rounded-full bg-[#eb001b] -mr-1" />
                          <span className="w-[11px] h-[11px] rounded-full bg-[#f79e1b]/95" />
                        </span>

                        {/* +11 More Badge */}
                        <span className="h-[22px] px-1.5 rounded-[3px] border border-[#dedede] bg-white inline-flex items-center justify-center text-[10px] font-medium text-[#707070]">
                          +11
                        </span>
                      </div>
                    </div>

                    {/* Redirect Info Box */}
                    <div className="bg-[#f5f5f5] px-6 py-5 text-center">
                      <p className="text-[12.5px] text-[#333333] leading-[1.45] max-w-[350px] mx-auto">
                        You&apos;ll be redirected to Cashfree (UPI, Card, Intl Card, Apple Pay, Wallet) to complete your purchase
                      </p>
                    </div>
                  </div>
                </section>

                {/* 5. Billing address */}
                <section>
                  <h2 className="text-[15px] font-semibold text-[#111111] mb-2.5">
                    Billing address
                  </h2>

                  <div className="rounded-[5px]">
                    {/* Option 1: Same as shipping */}
                    <label
                      onClick={() => setBillingMode('same')}
                      className={`flex items-center gap-3 px-4 py-3.5 rounded-t-[5px] cursor-pointer relative transition-colors ${
                        billingMode === 'same'
                          ? 'border border-[#1773b0] bg-[#f0f5ff] z-10'
                          : 'border border-[#dedede] bg-white'
                      }`}
                    >
                      <span
                        className={`w-[18px] h-[18px] rounded-full flex items-center justify-center shrink-0 transition-colors ${
                          billingMode === 'same'
                            ? 'bg-[#005bd3]'
                            : 'bg-white border border-[#c9c9c9]'
                        }`}
                      >
                        {billingMode === 'same' && (
                          <span className="w-[6px] h-[6px] rounded-full bg-white" />
                        )}
                      </span>
                      <span className="text-[13.5px] text-[#111111] font-medium">
                        Same as shipping address
                      </span>
                    </label>

                    {/* Option 2: Use a different billing address */}
                    <label
                      onClick={() => setBillingMode('different')}
                      className={`flex items-center gap-3 px-4 py-3.5 cursor-pointer relative transition-colors ${
                        billingMode === 'different'
                          ? 'border border-[#1773b0] bg-[#f0f5ff] z-10 -mt-[1px]'
                          : 'border border-[#dedede] border-t-0 bg-white rounded-b-[5px]'
                      }`}
                    >
                      <span
                        className={`w-[18px] h-[18px] rounded-full flex items-center justify-center shrink-0 transition-colors ${
                          billingMode === 'different'
                            ? 'bg-[#005bd3]'
                            : 'bg-white border border-[#c9c9c9]'
                        }`}
                      >
                        {billingMode === 'different' && (
                          <span className="w-[6px] h-[6px] rounded-full bg-white" />
                        )}
                      </span>
                      <span className="text-[13.5px] text-[#111111]">
                        Use a different billing address
                      </span>
                    </label>

                    {/* Expanded Different Billing Form */}
                    {billingMode === 'different' && (
                      <div className="bg-[#f5f5f5] border-x border-b border-[#dedede] rounded-b-[5px] p-4 space-y-3">
                        <div className="relative">
                          <label className="absolute left-3.5 top-1.5 text-[11px] text-[#707070] pointer-events-none">
                            Country/Region
                          </label>
                          <select
                            value={billingCountry}
                            onChange={(e) => setBillingCountry(e.target.value)}
                            className="w-full h-[48px] pt-4 pb-1 px-3.5 pr-9 text-[13.5px] text-[#111111] bg-white border border-[#dedede] rounded-[5px] appearance-none outline-none focus:border-[#1773b0]"
                          >
                            <option value="India">India</option>
                          </select>
                          <ChevronDown className="w-4 h-4 text-[#707070] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <input
                              type="text"
                              value={billingFirstName}
                              onChange={(e) => setBillingFirstName(e.target.value)}
                              placeholder="First name"
                              className={`${inputBase} ${errors.billingFirstName ? 'border-[#e02424]' : 'border-[#dedede]'}`}
                            />
                            {errors.billingFirstName && (
                              <p className="text-[12px] text-[#e02424] mt-1">{errors.billingFirstName}</p>
                            )}
                          </div>
                          <div>
                            <input
                              type="text"
                              value={billingLastName}
                              onChange={(e) => setBillingLastName(e.target.value)}
                              placeholder="Last name"
                              className={`${inputBase} ${errors.billingLastName ? 'border-[#e02424]' : 'border-[#dedede]'}`}
                            />
                            {errors.billingLastName && (
                              <p className="text-[12px] text-[#e02424] mt-1">{errors.billingLastName}</p>
                            )}
                          </div>
                        </div>

                        <div>
                          <input
                            type="text"
                            value={billingAddress}
                            onChange={(e) => setBillingAddress(e.target.value)}
                            placeholder="Address"
                            className={`${inputBase} ${errors.billingAddress ? 'border-[#e02424]' : 'border-[#dedede]'}`}
                          />
                          {errors.billingAddress && (
                            <p className="text-[12px] text-[#e02424] mt-1">{errors.billingAddress}</p>
                          )}
                        </div>

                        <input
                          type="text"
                          value={billingApartment}
                          onChange={(e) => setBillingApartment(e.target.value)}
                          placeholder="Apartment, suite, etc. (optional)"
                          className={`${inputBase} border-[#dedede]`}
                        />

                        <div className="grid grid-cols-3 gap-3">
                          <div>
                            <input
                              type="text"
                              value={billingCity}
                              onChange={(e) => setBillingCity(e.target.value)}
                              placeholder="City"
                              className={`${inputBase} ${errors.billingCity ? 'border-[#e02424]' : 'border-[#dedede]'}`}
                            />
                            {errors.billingCity && (
                              <p className="text-[12px] text-[#e02424] mt-1">{errors.billingCity}</p>
                            )}
                          </div>
                          <div className="relative">
                            <label className="absolute left-3.5 top-1 text-[10.5px] text-[#707070] pointer-events-none">
                              State
                            </label>
                            <select
                              value={billingState}
                              onChange={(e) => setBillingState(e.target.value)}
                              className="w-full h-[46px] pt-3.5 pb-1 px-3.5 pr-8 text-[13.5px] text-[#111111] bg-white border border-[#dedede] rounded-[5px] appearance-none outline-none focus:border-[#1773b0]"
                            >
                              {INDIAN_STATES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                            <ChevronDown className="w-4 h-4 text-[#707070] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          </div>
                          <div>
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              value={billingPinCode}
                              onChange={(e) =>
                                setBillingPinCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                              }
                              placeholder="PIN code"
                              className={`${inputBase} ${errors.billingPinCode ? 'border-[#e02424]' : 'border-[#dedede]'}`}
                            />
                            {errors.billingPinCode && (
                              <p className="text-[12px] text-[#e02424] mt-1">{errors.billingPinCode}</p>
                            )}
                          </div>
                        </div>

                        <input
                          type="tel"
                          value={billingPhone}
                          onChange={(e) => setBillingPhone(e.target.value)}
                          placeholder="Phone (optional)"
                          className={`${inputBase} border-[#dedede]`}
                        />
                      </div>
                    )}
                  </div>
                </section>

                {/* Cashfree Error / Setup Notice */}
                {paymentError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-[5px] border border-[#f5c2c7] bg-[#fff5f5] px-4 py-3 text-[12.5px] text-[#9b1c1c] leading-relaxed"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#dc2626]" />
                    <span>{paymentError}</span>
                  </div>
                )}

                {/* Primary Pay Now Button */}
                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={isSubmitting || items.length === 0}
                    className="w-full py-3.5 px-6 rounded-[5px] bg-[#005bd3] hover:bg-[#004eb3] active:bg-[#004299] text-white text-[15px] font-semibold transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {isSubmitting ? (
                      <>
                        <Lock className="w-4 h-4" />
                        <span>{paymentStatusText}</span>
                      </>
                    ) : (
                      <span>Pay now</span>
                    )}
                  </button>
                </div>
              </form>
            ) : (
              /* Order Confirmation Screen */
              <div className="max-w-[540px] lg:ml-auto py-4 space-y-6">
                <div className="flex items-start gap-4">
                  <div className="w-11 h-11 rounded-full border-2 border-[#005bd3] text-[#005bd3] flex items-center justify-center shrink-0">
                    <CheckCircle className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-[13px] text-[#707070]">Confirmation #{createdOrder?.id}</p>
                    <h1 className="text-[22px] font-semibold text-[#111111] mt-0.5">
                      Thank you, {firstName || createdOrder?.customer.fullName}!
                    </h1>
                  </div>
                </div>

                <div className="border border-[#e5e5e5] rounded-[5px] p-5 space-y-2 bg-white">
                  <h2 className="text-[15px] font-semibold text-[#111111]">
                    Your order is confirmed
                  </h2>
                  <p className="text-[13px] text-[#707070] leading-relaxed">
                    We&apos;ve received your order and sent a confirmation email to{' '}
                    <span className="text-[#111111] font-medium">{createdOrder?.customer.email}</span>.
                    Estimated delivery: <span className="text-[#111111] font-medium">{createdOrder?.estimatedDelivery}</span>.
                  </p>
                </div>

                <div className="border border-[#e5e5e5] rounded-[5px] p-5 bg-white space-y-4">
                  <h2 className="text-[15px] font-semibold text-[#111111]">Order details</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px]">
                    <div className="space-y-3">
                      <div>
                        <p className="font-semibold text-[#111111] mb-0.5">Contact information</p>
                        <p className="text-[#707070]">{createdOrder?.customer.email}</p>
                      </div>
                      <div>
                        <p className="font-semibold text-[#111111] mb-0.5">Shipping address</p>
                        <p className="text-[#707070] leading-relaxed">
                          {createdOrder?.customer.fullName}
                          <br />
                          {createdOrder?.customer.address}
                          <br />
                          {createdOrder?.customer.city}, {createdOrder?.customer.state}{' '}
                          {createdOrder?.customer.postalCode}
                          <br />
                          {country}
                        </p>
                      </div>
                    </div>
                    <div className="space-y-3">
                      <div>
                        <p className="font-semibold text-[#111111] mb-0.5">Payment method</p>
                        <p className="text-[#707070]">
                          Cashfree (UPI, Card, Intl Card, Apple Pay, Wallet) —{' '}
                          <span className="text-[#111111] font-medium tabular-nums">
                            {formatINR(createdOrder?.total || 0)}
                          </span>
                        </p>
                      </div>
                      <div>
                        <p className="font-semibold text-[#111111] mb-0.5">Shipping method</p>
                        <p className="text-[#707070]">
                          {createdOrder?.shippingMethodName
                            ? createdOrder.shippingMethodName
                            : selectedShippingOption
                              ? `${selectedShippingOption.name} (${selectedShippingOption.eta})`
                              : 'Economy (3 to 5 business days)'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 print:hidden">
                  <button
                    type="button"
                    onClick={handlePrintReceipt}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[5px] border border-[#dedede] bg-white hover:bg-[#f5f5f5] text-[13px] font-medium text-[#111111] cursor-pointer"
                  >
                    <Printer className="w-4 h-4 text-[#707070]" />
                    <span>Print receipt</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-6 py-3 rounded-[5px] bg-[#005bd3] hover:bg-[#004eb3] text-white text-[14px] font-semibold cursor-pointer"
                  >
                    Continue shopping
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: Order Summary (#fafafa) */}
          <aside className="bg-[#fafafa] border-t lg:border-t-0 lg:border-l border-[#e5e5e5] px-5 sm:px-8 lg:pl-10 lg:pr-8 py-8 lg:py-9">
            <div className="max-w-[420px] space-y-5 lg:sticky lg:top-8">
              {/* Line Items */}
              <div className="space-y-4">
                {displayItems.map((item) => (
                  <div key={item.id} className="flex items-center gap-3.5">
                    <div className="relative w-16 h-16 shrink-0">
                      <div className="w-full h-full rounded-[8px] border border-[#e5e5e5] bg-white overflow-hidden">
                        <img
                          src={item.product.image}
                          alt={item.product.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-center"
                        />
                      </div>
                      <span className="absolute -top-2 -right-2 min-w-[20px] h-[20px] px-1 rounded-full bg-[#111111] text-white text-[11px] font-semibold flex items-center justify-center tabular-nums">
                        {item.quantity}
                      </span>
                    </div>

                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] font-medium text-[#111111] leading-snug truncate">
                        {item.product.name}
                      </p>
                      <p className="text-[12px] text-[#707070] mt-0.5">
                        {formatSizeLabel(item.selectedSize)}
                      </p>
                    </div>

                    <div className="text-[13px] text-[#111111] tabular-nums shrink-0">
                      {formatINR(item.product.price * item.quantity)}
                    </div>
                  </div>
                ))}

                {displayItems.length === 0 && (
                  <p className="text-[13px] text-[#707070] py-4">Your cart is empty.</p>
                )}
              </div>

              {/* Price Breakdown */}
              <div className="space-y-2.5 pt-2 text-[13.5px]">
                <div className="flex items-center justify-between">
                  <span className="text-[#111111]">Subtotal</span>
                  <span className="text-[#111111] tabular-nums">{formatINR(displaySubtotal)}</span>
                </div>

                {displayDiscount > 0 && (
                  <div className="flex items-center justify-between text-[#15803d]">
                    <span>
                      {appliedPromo ? `Discount (${appliedPromo})` : 'Bundle Discount'}
                    </span>
                    <span className="tabular-nums">-{formatINR(displayDiscount)}</span>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[#111111] relative">
                    <span>Shipping</span>
                    <button
                      type="button"
                      aria-label="Shipping info"
                      onMouseEnter={() => setActiveTooltip('shipping')}
                      onMouseLeave={() => setActiveTooltip(null)}
                      onClick={() =>
                        setActiveTooltip(activeTooltip === 'shipping' ? null : 'shipping')
                      }
                      className="text-[#707070] hover:text-[#111111] cursor-pointer"
                    >
                      <HelpCircle className="w-3.5 h-3.5" strokeWidth={1.7} />
                    </button>
                    {activeTooltip === 'shipping' && (
                      <div className="absolute left-0 bottom-full mb-2 w-56 bg-[#111111] text-white text-[11px] rounded-[5px] px-3 py-2 shadow-lg z-20">
                        Economy shipping is FREE (3–5 business days). Express delivery is ₹60.00 (1–2 business days).
                      </div>
                    )}
                  </span>
                  <span className="text-[#111111] tabular-nums font-medium">
                    {displayShipping === 0 ? 'FREE' : formatINR(displayShipping)}
                  </span>
                </div>

                <div className="flex items-baseline justify-between pt-3">
                  <span className="text-[17px] font-semibold text-[#111111]">Total</span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-[11px] text-[#707070] font-normal">INR</span>
                    <span className="text-[17px] font-semibold text-[#111111] tabular-nums">
                      {formatINR(displayTotal)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
