import React, { useState } from 'react';
import { X, Search, Package, CheckCircle2, Clock, Truck, MapPin } from 'lucide-react';
import { Order } from '../types';
import { BRAND_LOGO } from '../data/products';

interface OrderTrackingModalProps {
  isOpen: boolean;
  onClose: () => void;
  recentOrders: Order[];
  logoUrl?: string;
  storeName?: string;
}

export const OrderTrackingModal: React.FC<OrderTrackingModalProps> = ({
  isOpen,
  onClose,
  recentOrders,
  logoUrl = BRAND_LOGO,
  storeName = 'Blizzet'
}) => {
  const [searchId, setSearchId] = useState('');
  const [searchedOrder, setSearchedOrder] = useState<Order | null>(
    recentOrders.length > 0 ? recentOrders[0] : null
  );
  const [searchError, setSearchError] = useState(false);
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearchError(false);
    const cleaned = searchId.trim();
    if (!cleaned) return;

    const foundLocal = recentOrders.find(
      (o) =>
        o.id.toUpperCase() === cleaned.toUpperCase() ||
        o.customer.email.toLowerCase() === cleaned.toLowerCase()
    );

    if (foundLocal) {
      setSearchedOrder(foundLocal);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/orders/track?orderId=${encodeURIComponent(cleaned)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.order) {
          const srv = data.order;
          setSearchedOrder({
            id: srv.id,
            createdAt: srv.createdAt,
            items: Array.isArray(srv.items) ? srv.items : [],
            subtotal: srv.total,
            discount: 0,
            shippingFee: 0,
            total: srv.total,
            shippingMethodName: srv.shippingMethodName,
            trackingNumber: srv.trackingNumber,
            customer: {
              fullName: srv.customer?.fullName || 'Customer',
              email: '',
              phone: '',
              address: srv.customer?.city ? `${srv.customer.city}, ${srv.customer.state}` : 'Dispatch Hub',
              city: srv.customer?.city || '',
              state: srv.customer?.state || '',
              postalCode: '',
              paymentMethod: 'upi'
            },
            status: srv.status || 'Confirmed',
            estimatedDelivery: srv.estimatedDelivery || '3 to 5 business days'
          });
          setLoading(false);
          return;
        }
      }
    } catch {
      // fall through to error state
    }
    setLoading(false);
    setSearchError(true);
  };

  const statusOrder = searchedOrder?.status || 'Confirmed';
  const stepRank =
    statusOrder === 'Delivered'
      ? 4
      : statusOrder === 'Out for Delivery'
        ? 3
        : statusOrder === 'Shipped'
          ? 2
          : statusOrder === 'Preparing'
            ? 1
            : 0;

  const steps = [
    { label: 'Order Confirmed', time: 'Verified', icon: CheckCircle2, done: stepRank >= 0 && statusOrder !== 'Cancelled' },
    { label: 'Packed & Quality Checked', time: 'Warehouse', icon: Clock, done: stepRank >= 1 },
    { label: 'Shipped via Courier', time: searchedOrder?.trackingNumber ? `AWB: ${searchedOrder.trackingNumber}` : 'In transit', icon: Package, done: stepRank >= 2 },
    { label: statusOrder === 'Delivered' ? 'Delivered' : 'Out for Delivery', time: searchedOrder?.estimatedDelivery || 'Scheduled', icon: Truck, done: stepRank >= 3 }
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div onClick={onClose} className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity" />

      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-stone-200 overflow-hidden z-10 animate-in fade-in zoom-in-95 duration-200">
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50">
          <div className="flex items-center gap-2.5">
            <img src={logoUrl} alt={storeName} className="h-7 w-auto object-contain shrink-0" />
            <span aria-hidden="true" className="text-stone-300">|</span>
            <h3 className="text-sm sm:text-base font-bold text-stone-900">Track Your Shipment</h3>
          </div>
          <button
            onClick={onClose}
            aria-label="Close tracking"
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Search Bar */}
          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchId}
                onChange={(e) => setSearchId(e.target.value)}
                placeholder="Enter Order ID (e.g. KZ_1740...)"
                className="w-full pl-9 pr-3 py-2 text-xs bg-stone-50 border border-stone-200 rounded-lg font-mono focus:outline-none focus:border-orange-500 focus:bg-white"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 bg-stone-900 text-white rounded-lg text-xs font-semibold hover:bg-stone-800 transition-colors cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Checking...' : 'Track'}
            </button>
          </form>

          {searchError && (
            <p className="text-xs text-rose-600 text-center">
              No matching order found. Please check your order ID or email address.
            </p>
          )}

          {/* Tracking Milestone Timeline */}
          {searchedOrder ? (
            <div className="space-y-6">
              <div className="bg-stone-50 p-4 rounded-xl border border-stone-200 text-xs">
                <div className="flex justify-between items-center mb-1 gap-2">
                  <span className="font-mono text-stone-500 truncate">Order ID: {searchedOrder.id}</span>
                  <span
                    className={`px-2 py-0.5 rounded font-semibold text-[11px] shrink-0 ${
                      searchedOrder.status === 'Cancelled'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    Status: {searchedOrder.status}
                  </span>
                </div>
                <div className="text-stone-700 font-medium">
                  Expected Arrival:{' '}
                  <strong className="text-stone-900 font-mono">{searchedOrder.estimatedDelivery}</strong>
                </div>
              </div>

              {/* Progress Milestones */}
              <div className="space-y-4">
                {steps.map((st, i) => {
                  const Icon = st.icon;
                  return (
                    <div key={i} className="flex items-start gap-3">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                          st.done
                            ? 'bg-orange-600 text-white shadow-2xs'
                            : 'bg-stone-100 text-stone-400 border border-stone-200'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="flex-1 pt-0.5">
                        <div className="text-xs font-bold text-stone-900">{st.label}</div>
                        <div className="text-[11px] text-stone-500 font-mono">{st.time}</div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Destination */}
              <div className="flex items-start gap-2.5 p-3 rounded-lg bg-orange-50/60 border border-orange-200 text-xs text-stone-700">
                <MapPin className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-stone-900">Destination: </span>
                  {searchedOrder.customer.address}
                  {searchedOrder.customer.city && !searchedOrder.customer.address.includes(searchedOrder.customer.city)
                    ? `, ${searchedOrder.customer.city}`
                    : ''}
                  {searchedOrder.customer.postalCode ? ` (${searchedOrder.customer.postalCode})` : ''}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-6 text-stone-500 text-xs">
              Place an order or enter your Order ID above to view live dispatch milestones.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
