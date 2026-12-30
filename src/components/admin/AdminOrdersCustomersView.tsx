import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Download,
  Plus,
  ArrowLeft,
  Package,
  Truck,
  Users,
  Calendar,
  Trash2,
  CheckCircle2,
  ShoppingCart
} from 'lucide-react';
import type {
  Order,
  Product,
  AdminCustomerRecord,
  AbandonedCheckoutRecord
} from '../../types';

interface AdminOrdersCustomersViewProps {
  mode: 'orders' | 'drafts' | 'abandoned' | 'customers';
  orders: Order[];
  abandonedCheckouts: AbandonedCheckoutRecord[];
  customers: AdminCustomerRecord[];
  products: Product[];
  authToken: string;
  onOrdersUpdated: (orders: Order[], customers?: AdminCustomerRecord[]) => void;
  onAbandonedUpdated?: (abandonedCheckouts: AbandonedCheckoutRecord[]) => void;
}

const FULFILLMENT_BADGE: Record<Order['status'], { label: string; className: string }> = {
  Confirmed: { label: 'Unfulfilled', className: 'bg-[#fef08a] text-[#713f12]' },
  Preparing: { label: 'Preparing', className: 'bg-[#bae6fd] text-[#075985]' },
  Shipped: { label: 'Fulfilled', className: 'bg-[#e9d5ff] text-[#5b21b6]' },
  'Out for Delivery': { label: 'In transit', className: 'bg-[#fed7aa] text-[#9a3412]' },
  Delivered: { label: 'Fulfilled', className: 'bg-[#bbf7d0] text-[#14532d]' },
  Cancelled: { label: 'Cancelled', className: 'bg-[#fecaca] text-[#991b1b]' }
};

function formatShopifyTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  const now = new Date();
  const sameDay = dt.toDateString() === now.toDateString();
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  const isYesterday = dt.toDateString() === yest.toDateString();
  const timeStr = dt.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  }).toLowerCase();
  if (sameDay) return `Today at ${timeStr}`;
  if (isYesterday) return `Yesterday at ${timeStr}`;
  const weekday = dt.toLocaleDateString('en-IN', { weekday: 'long' });
  const ageDays = (now.getTime() - dt.getTime()) / (1000 * 60 * 60 * 24);
  if (ageDays < 7) return `${weekday} at ${timeStr}`;
  return `${dt.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })} at ${timeStr}`;
}

export const AdminOrdersCustomersView: React.FC<AdminOrdersCustomersViewProps> = ({
  mode,
  orders,
  abandonedCheckouts,
  customers,
  products,
  authToken,
  onOrdersUpdated,
  onAbandonedUpdated
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [abandonedFilter, setAbandonedFilter] = useState<'incomplete' | 'recovered' | 'all'>('incomplete');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [selectedAbandoned, setSelectedAbandoned] = useState<AbandonedCheckoutRecord | null>(null);
  const [trackingDraft, setTrackingDraft] = useState('');
  const [statusDraft, setStatusDraft] = useState<Order['status']>('Confirmed');
  const [tagsDraft, setTagsDraft] = useState('');
  const [isCreatingOrder, setIsCreatingOrder] = useState(false);

  // Manual / Draft order form
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerEmail, setNewCustomerEmail] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [newCity, setNewCity] = useState('Mumbai');
  const [newState, setNewState] = useState('Maharashtra');
  const [newProductId, setNewProductId] = useState(products[0]?.id || '');
  const [newQty, setNewQty] = useState(1);
  const [newShippingFee, setNewShippingFee] = useState(0);
  const [newTags, setNewTags] = useState('');
  const [newAsDraft, setNewAsDraft] = useState(mode === 'drafts');

  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const scopedOrders = useMemo(
    () => (mode === 'drafts' ? orders.filter((o) => Boolean(o.isDraft)) : orders.filter((o) => !o.isDraft)),
    [orders, mode]
  );

  useEffect(() => {
    setSelectedOrder(null);
    setSelectedAbandoned(null);
    setIsCreatingOrder(false);
    setSearchQuery('');
    setNewAsDraft(mode === 'drafts');
  }, [mode]);

  const showToast = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 3000);
  };

  const openOrder = (order: Order) => {
    setSelectedOrder(order);
    setStatusDraft(order.status);
    setTrackingDraft(order.trackingNumber || '');
    setTagsDraft((order.tags || []).join(', '));
  };

  const handleSaveOrderFulfillment = async (confirmDraft = false) => {
    if (!selectedOrder) return;
    setIsSaving(true);
    try {
      const tags = tagsDraft
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(selectedOrder.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({
          status: statusDraft,
          trackingNumber: trackingDraft,
          tags,
          ...(confirmDraft ? { isDraft: false, paymentStatus: 'PAID' } : {})
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.orders)) {
        onOrdersUpdated(data.orders, data.customers);
        setSelectedOrder(data.order);
        showToast(confirmDraft ? 'Draft confirmed as paid order.' : 'Order fulfillment updated.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleQuickConfirmDraft = async (e: React.MouseEvent, order: Order) => {
    e.stopPropagation();
    setIsSaving(true);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ isDraft: false, paymentStatus: 'PAID' })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.orders)) {
        onOrdersUpdated(data.orders, data.customers);
        showToast(`Order ${order.id} marked Paid & moved to Orders.`);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateManualOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const tags = newTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const res = await fetch('/api/admin/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({
          customerName: newCustomerName,
          customerEmail: newCustomerEmail,
          customerPhone: newCustomerPhone,
          city: newCity,
          state: newState,
          productId: newProductId,
          quantity: newQty,
          shippingFee: newShippingFee,
          isDraft: mode === 'drafts' || newAsDraft,
          tags,
          channel: mode === 'drafts' || newAsDraft ? 'Draft Orders' : 'Online Store'
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.orders)) {
        onOrdersUpdated(data.orders, data.customers);
        setIsCreatingOrder(false);
        setNewCustomerName('');
        setNewCustomerEmail('');
        setNewCustomerPhone('');
        setNewTags('');
        showToast(mode === 'drafts' || newAsDraft ? 'Draft order created.' : 'Order created.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteAbandoned = async (id: string) => {
    setIsSaving(true);
    try {
      const res = await fetch(`/api/admin/abandoned-checkouts/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` }
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.abandonedCheckouts)) {
        onAbandonedUpdated?.(data.abandonedCheckouts);
        if (selectedAbandoned?.id === id) setSelectedAbandoned(null);
        showToast('Abandoned checkout removed.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportOrdersCsv = (list: Order[], filenamePrefix: string) => {
    const headers = [
      'Order',
      'Date',
      'Customer',
      'Email',
      'City',
      'Channel',
      'TotalINR',
      'PaymentStatus',
      'FulfillmentStatus',
      'ItemsCount',
      'DeliveryMethod',
      'Tags'
    ];
    const rows = list.map((o) =>
      [
        o.id,
        o.createdAt,
        `"${o.customer.fullName.replace(/"/g, '""')}"`,
        o.customer.email,
        o.customer.city,
        o.channel || 'Online Store',
        o.total,
        o.paymentStatus || 'PAID',
        o.status,
        (o.items || []).reduce((s, it) => s + it.quantity, 0),
        o.shippingMethodName || 'Economy',
        `"${(o.tags || []).join(', ')}"`
      ].join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kidzzone-${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportAbandonedCsv = () => {
    const headers = ['CheckoutID', 'Created', 'Customer', 'Email', 'Phone', 'City', 'Region', 'Status', 'TotalINR'];
    const rows = abandonedCheckouts.map((c) =>
      [
        `#${c.id}`,
        c.createdAt,
        `"${c.customerName.replace(/"/g, '""')}"`,
        c.email,
        c.phone || '',
        c.city,
        c.country,
        c.recoveryStatus === 'recovered' ? 'Recovered' : 'Not recovered',
        c.total
      ].join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kidzzone-abandoned-checkouts-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ==================== CUSTOMERS VIEW ====================
  if (mode === 'customers') {
    const filteredCustomers = customers.filter((c) =>
      searchQuery.trim()
        ? c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.city.toLowerCase().includes(searchQuery.toLowerCase())
        : true
    );

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#1a1a1a]" />
            <h1 className="text-xl font-semibold text-[#1a1a1a]">Customers</h1>
          </div>
          <span className="text-xs text-[#616161] font-mono tabular-nums">
            {customers.length} total customers
          </span>
        </div>

        <div className="bg-white border border-[#e3e3e3] rounded-xl overflow-hidden">
          <div className="p-3 border-b border-[#e3e3e3]">
            <div className="relative max-w-sm">
              <Search className="w-3.5 h-3.5 text-[#8a8a8a] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search customers by name, email, city"
                className="w-full h-8 pl-8 pr-3 text-xs border border-[#d4d4d4] rounded-lg"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#e3e3e3] bg-[#fafafa] text-[12px] font-medium text-[#616161]">
                  <th className="py-2.5 px-4">Customer name</th>
                  <th className="py-2.5 px-4">Email</th>
                  <th className="py-2.5 px-4">Location</th>
                  <th className="py-2.5 px-4 text-right">Orders</th>
                  <th className="py-2.5 px-4 text-right">Amount spent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#efefef] text-[13px]">
                {filteredCustomers.map((c) => (
                  <tr key={c.email} className="hover:bg-[#fafafa]">
                    <td className="py-3 px-4 font-semibold text-[#1a1a1a]">{c.name}</td>
                    <td className="py-3 px-4 text-xs text-[#4a4a4a]">{c.email}</td>
                    <td className="py-3 px-4 text-xs text-[#616161]">
                      {[c.city, c.state].filter(Boolean).join(', ') || 'India'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                      {c.ordersCount} order{c.ordersCount === 1 ? '' : 's'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#1a1a1a]">
                      ₹{c.totalSpent.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
                {filteredCustomers.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-xs text-[#616161]">
                      Customers appear automatically once orders are placed via Cashfree or created manually.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ==================== ABANDONED CHECKOUTS VIEW ====================
  if (mode === 'abandoned') {
    if (selectedAbandoned) {
      return (
        <div className="space-y-4 max-w-4xl mx-auto">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSelectedAbandoned(null)}
                className="p-2 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f7f7f7] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-lg font-semibold font-mono text-[#1a1a1a]">
                    #{selectedAbandoned.id}
                  </h1>
                  <span
                    className={`px-2 py-0.5 rounded-md text-xs font-medium ${
                      selectedAbandoned.recoveryStatus === 'recovered'
                        ? 'bg-[#bbf7d0] text-[#14532d]'
                        : 'bg-[#fed7aa] text-[#9a3412]'
                    }`}
                  >
                    {selectedAbandoned.recoveryStatus === 'recovered' ? 'Recovered' : 'Not recovered'}
                  </span>
                </div>
                <p className="text-xs text-[#616161]">
                  {formatShopifyTime(selectedAbandoned.createdAt)} · {selectedAbandoned.country}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleDeleteAbandoned(selectedAbandoned.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#fecaca] text-[#b91c1c] hover:bg-[#fef2f2] text-xs font-semibold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2 bg-white border border-[#e3e3e3] rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[#1a1a1a]">Checkout Details</h3>
              <div className="divide-y divide-[#efefef]">
                {selectedAbandoned.items.map((it, idx) => (
                  <div key={`${it.name}-${idx}`} className="py-2.5 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2.5">
                      {it.image && (
                        <img
                          src={it.image}
                          alt={it.name}
                          className="w-10 h-10 rounded-lg object-cover border border-[#e3e3e3]"
                          referrerPolicy="no-referrer"
                        />
                      )}
                      <div>
                        <div className="font-medium text-[#1a1a1a]">{it.name}</div>
                        <div className="text-[#616161]">Qty: {it.quantity}</div>
                      </div>
                    </div>
                    <div className="font-mono font-semibold text-[#1a1a1a]">
                      ₹{(it.price * it.quantity).toLocaleString('en-IN')}
                    </div>
                  </div>
                ))}
              </div>
              <div className="pt-2 border-t border-[#efefef] flex justify-between text-sm font-bold text-[#1a1a1a]">
                <span>Total price</span>
                <span className="font-mono">₹{selectedAbandoned.total.toLocaleString('en-IN')}</span>
              </div>
            </div>

            <div className="bg-white border border-[#e3e3e3] rounded-xl p-5 space-y-2 text-xs">
              <h3 className="text-sm font-semibold text-[#1a1a1a] mb-2">Customer</h3>
              <p className="font-semibold text-[#1a1a1a]">{selectedAbandoned.customerName}</p>
              {selectedAbandoned.email && <p className="text-[#4a4a4a]">{selectedAbandoned.email}</p>}
              {selectedAbandoned.phone && <p className="font-mono text-[#4a4a4a]">+91 {selectedAbandoned.phone}</p>}
              <p className="text-[#616161] pt-1">
                {[selectedAbandoned.city, selectedAbandoned.state, selectedAbandoned.country]
                  .filter(Boolean)
                  .join(', ')}
              </p>
            </div>
          </div>
        </div>
      );
    }

    const filteredAbandoned = abandonedCheckouts.filter((c) => {
      if (abandonedFilter === 'incomplete' && c.recoveryStatus !== 'not_recovered') return false;
      if (abandonedFilter === 'recovered' && c.recoveryStatus !== 'recovered') return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          c.id.toLowerCase().includes(q) ||
          c.customerName.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.city.toLowerCase().includes(q)
        );
      }
      return true;
    });

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShoppingCart className="w-5 h-5 text-[#1a1a1a]" />
            <h1 className="text-xl font-semibold text-[#1a1a1a]">Abandoned checkouts</h1>
            <select
              value={abandonedFilter}
              onChange={(e) => setAbandonedFilter(e.target.value as 'incomplete' | 'recovered' | 'all')}
              className="h-7 px-2.5 rounded-lg bg-[#e3e3e3]/60 text-xs font-medium text-[#1a1a1a] border border-transparent focus:border-[#1a1a1a] cursor-pointer"
            >
              <option value="incomplete">Incomplete</option>
              <option value="recovered">Recovered</option>
              <option value="all">All checkouts</option>
            </select>
          </div>
          <button
            type="button"
            onClick={handleExportAbandonedCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
        </div>

        {feedback && (
          <div className="px-4 py-2.5 rounded-lg text-xs font-medium bg-[#ecfdf5] border border-[#a7f3d0] text-[#047857]">
            {feedback}
          </div>
        )}

        <div className="bg-white border border-[#e3e3e3] rounded-xl overflow-hidden">
          <div className="p-2.5 border-b border-[#e3e3e3] flex items-center gap-2">
            <span className="px-2 py-1 text-xs font-semibold text-[#1a1a1a]">All</span>
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-[#8a8a8a] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search and filter"
                className="w-full h-8 pl-8 pr-3 text-xs border border-transparent rounded-lg bg-[#f6f6f7] focus:bg-white focus:border-[#d4d4d4] focus:outline-none"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#e3e3e3] bg-[#fafafa] text-[12px] font-medium text-[#616161]">
                  <th className="py-2.5 px-4 w-8"><input type="checkbox" disabled className="rounded" /></th>
                  <th className="py-2.5 px-3">Checkout</th>
                  <th className="py-2.5 px-3">Created ↓</th>
                  <th className="py-2.5 px-3">Customer name</th>
                  <th className="py-2.5 px-3">Region</th>
                  <th className="py-2.5 px-3">Recovery status</th>
                  <th className="py-2.5 px-4 text-right">Total price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#efefef] text-[13px]">
                {filteredAbandoned.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => setSelectedAbandoned(c)}
                    className="hover:bg-[#fafafa] cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-4" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" className="rounded border-[#d4d4d4]" />
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs font-semibold text-[#1a1a1a]">
                      #{c.id}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#4a4a4a] whitespace-nowrap">
                      {formatShopifyTime(c.createdAt)}
                    </td>
                    <td className="py-2.5 px-3 text-xs font-medium text-[#1a1a1a]">
                      {c.customerName}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#4a4a4a]">{c.country || 'India'}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          c.recoveryStatus === 'recovered'
                            ? 'bg-[#bbf7d0] text-[#14532d]'
                            : 'bg-[#fdba74]/70 text-[#7c2d12]'
                        }`}
                      >
                        {c.recoveryStatus === 'recovered' ? 'Recovered' : 'Not recovered'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs font-semibold text-[#1a1a1a]">
                      ₹{Number(c.total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))}
                {filteredAbandoned.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-xs text-[#616161]">
                      Live abandoned checkouts appear here automatically when shoppers start entering checkout info without paying.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ==================== ORDER DETAIL VIEW ====================
  if (selectedOrder) {
    const fulBadge = FULFILLMENT_BADGE[selectedOrder.status];
    return (
      <div className="space-y-4 max-w-5xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedOrder(null)}
              className="p-2 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f7f7f7] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-lg font-semibold font-mono text-[#1a1a1a]">
                  {selectedOrder.id}
                </h1>
                {selectedOrder.isDraft && (
                  <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-[#e0e7ff] text-[#3730a3]">
                    Draft
                  </span>
                )}
                <span className={`px-2 py-0.5 rounded-md text-xs font-medium ${fulBadge.className}`}>
                  {fulBadge.label}
                </span>
              </div>
              <p className="text-xs text-[#616161]">
                {formatShopifyTime(selectedOrder.createdAt)} ·{' '}
                {selectedOrder.channel || 'Online Store'} ·{' '}
                {selectedOrder.shippingMethodName || 'Economy'} Shipping
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {selectedOrder.isDraft && (
              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleSaveOrderFulfillment(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-semibold cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Mark Paid & Confirm</span>
              </button>
            )}
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSaveOrderFulfillment(false)}
              className="px-4 py-2 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold cursor-pointer"
            >
              {isSaving ? 'Updating...' : 'Save changes'}
            </button>
          </div>
        </div>

        {feedback && (
          <div className="px-4 py-2.5 rounded-lg text-xs font-medium bg-[#ecfdf5] border border-[#a7f3d0] text-[#047857]">
            {feedback}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white border border-[#e3e3e3] rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[#1a1a1a] flex items-center gap-2">
                <Package className="w-4 h-4" />
                <span>Order Items</span>
              </h3>
              <div className="divide-y divide-[#efefef]">
                {selectedOrder.items.map((item) => (
                  <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={item.product.image}
                        alt={item.product.name}
                        className="w-12 h-12 rounded-lg object-cover border border-[#e3e3e3]"
                        referrerPolicy="no-referrer"
                      />
                      <div>
                        <div className="text-sm font-medium text-[#1a1a1a]">
                          {item.product.name}
                        </div>
                        <div className="text-xs text-[#616161]">
                          Size: {item.selectedSize} · Color: {item.selectedColor} · Qty:{' '}
                          {item.quantity}
                        </div>
                      </div>
                    </div>
                    <div className="font-mono tabular-nums text-sm font-semibold text-[#1a1a1a]">
                      ₹{(item.product.price * item.quantity).toLocaleString('en-IN')}
                    </div>
                  </div>
                ))}
              </div>
              <div className="pt-3 border-t border-[#efefef] space-y-1.5 text-xs">
                <div className="flex justify-between text-[#616161]">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">
                    ₹{selectedOrder.subtotal.toLocaleString('en-IN')}
                  </span>
                </div>
                {selectedOrder.discount > 0 && (
                  <div className="flex justify-between text-[#047857]">
                    <span>Discount {selectedOrder.promoApplied ? `(${selectedOrder.promoApplied})` : ''}</span>
                    <span className="font-mono tabular-nums">
                      -₹{selectedOrder.discount.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-[#616161]">
                  <span>Shipping ({selectedOrder.shippingMethodName || 'Economy'})</span>
                  <span className="font-mono tabular-nums">
                    {selectedOrder.shippingFee === 0
                      ? 'FREE'
                      : `₹${selectedOrder.shippingFee.toLocaleString('en-IN')}`}
                  </span>
                </div>
                <div className="flex justify-between text-sm font-bold text-[#1a1a1a] pt-1.5 border-t border-[#efefef]">
                  <span>Total</span>
                  <span className="font-mono tabular-nums">
                    ₹{selectedOrder.total.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white border border-[#e3e3e3] rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[#1a1a1a] flex items-center gap-2">
                <Truck className="w-4 h-4" />
                <span>Fulfillment, Tracking & Tags</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#616161] mb-1">
                    Order Status
                  </label>
                  <select
                    value={statusDraft}
                    onChange={(e) => setStatusDraft(e.target.value as Order['status'])}
                    className="w-full h-9 px-3 text-xs border border-[#d4d4d4] rounded-lg bg-white"
                  >
                    <option value="Confirmed">Confirmed (Unfulfilled)</option>
                    <option value="Preparing">Preparing</option>
                    <option value="Shipped">Shipped (Fulfilled)</option>
                    <option value="Out for Delivery">Out for Delivery</option>
                    <option value="Delivered">Delivered</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#616161] mb-1">
                    Courier Tracking ID
                  </label>
                  <input
                    type="text"
                    value={trackingDraft}
                    onChange={(e) => setTrackingDraft(e.target.value)}
                    placeholder="e.g. DELHIVERY-993821"
                    className="w-full h-9 px-3 text-xs font-mono border border-[#d4d4d4] rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#616161] mb-1">
                    Tags (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={tagsDraft}
                    onChange={(e) => setTagsDraft(e.target.value)}
                    placeholder="e.g. Gift, VIP, Priority"
                    className="w-full h-9 px-3 text-xs border border-[#d4d4d4] rounded-lg"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="bg-white border border-[#e3e3e3] rounded-xl p-5 space-y-2 text-xs">
              <h3 className="text-sm font-semibold text-[#1a1a1a] mb-2">Customer</h3>
              <p className="font-semibold text-[#1a1a1a]">{selectedOrder.customer.fullName}</p>
              <p className="text-[#4a4a4a]">{selectedOrder.customer.email}</p>
              {selectedOrder.customer.phone && (
                <p className="font-mono text-[#4a4a4a]">+91 {selectedOrder.customer.phone}</p>
              )}
              <div className="pt-2 border-t border-[#efefef] text-[#4a4a4a] leading-relaxed">
                <div className="font-semibold text-[#1a1a1a] mb-1">Shipping Address</div>
                <p>{selectedOrder.customer.address}</p>
                <p>
                  {selectedOrder.customer.city}, {selectedOrder.customer.state}{' '}
                  {selectedOrder.customer.postalCode}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== ORDERS & DRAFTS LIST VIEW ====================
  const filteredOrders = scopedOrders.filter((o) => {
    if (statusFilter !== 'all' && o.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        o.id.toLowerCase().includes(q) ||
        o.customer.fullName.toLowerCase().includes(q) ||
        o.customer.email.toLowerCase().includes(q) ||
        o.customer.city.toLowerCase().includes(q) ||
        (o.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    }
    return true;
  });

  // Top KPI strip calculations matching Shopify Orders screenshot
  const todayStr = new Date().toDateString();
  const todayOrders = scopedOrders.filter((o) => new Date(o.createdAt).toDateString() === todayStr);
  const kpiOrders = todayOrders.length;
  const kpiItemsOrdered = todayOrders.reduce(
    (sum, o) => sum + (o.items || []).reduce((s, it) => s + it.quantity, 0),
    0
  );
  const kpiReversals = scopedOrders
    .filter((o) => o.status === 'Cancelled')
    .reduce((sum, o) => sum + Number(o.total || 0), 0);
  const kpiFulfilled = scopedOrders.filter(
    (o) => o.status === 'Shipped' || o.status === 'Out for Delivery' || o.status === 'Delivered'
  ).length;
  const kpiDelivered = scopedOrders.filter((o) => o.status === 'Delivered').length;
  const fulfilledTimes = scopedOrders
    .filter((o) => o.fulfilledAt)
    .map((o) => Math.max(0, Date.parse(o.fulfilledAt!) - Date.parse(o.createdAt)));
  const avgFulfillHours =
    fulfilledTimes.length > 0
      ? `${(fulfilledTimes.reduce((a, b) => a + b, 0) / fulfilledTimes.length / 3600000).toFixed(1)} hrs`
      : '—';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-[#1a1a1a]">
          {mode === 'drafts' ? 'Drafts' : 'Orders'}
        </h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleExportOrdersCsv(scopedOrders, mode === 'drafts' ? 'drafts' : 'orders')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#d4d4d4] hover:bg-[#f5f5f5] text-xs font-semibold text-[#1a1a1a] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setNewAsDraft(mode === 'drafts');
              setIsCreatingOrder((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{mode === 'drafts' ? 'Create draft' : 'Order'}</span>
          </button>
        </div>
      </div>

      {/* Shopify Orders Top KPI Strip */}
      {mode === 'orders' && (
        <div className="bg-white border border-[#e3e3e3] rounded-xl px-4 py-3 flex flex-wrap lg:flex-nowrap items-center divide-y lg:divide-y-0 lg:divide-x divide-[#efefef] gap-y-3">
          <div className="pr-5 flex items-center gap-1.5 text-xs font-medium text-[#303030] shrink-0">
            <Calendar className="w-3.5 h-3.5 text-[#616161]" />
            <span>Today</span>
          </div>
          <div className="px-4 flex-1 min-w-[115px] flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-[#616161]">Orders</div>
              <div className="text-sm font-bold font-mono tabular-nums text-[#1a1a1a] mt-0.5">
                {kpiOrders}
              </div>
            </div>
            <svg viewBox="0 0 46 14" className="w-11 h-3.5 shrink-0" aria-hidden="true">
              <line x1="0" y1="11" x2="46" y2="11" stroke="#63b3ed" strokeWidth="1.5" strokeDasharray="2 2" />
            </svg>
          </div>
          <div className="px-4 flex-1 min-w-[115px] flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-[#616161]">Items ordered</div>
              <div className="text-sm font-bold font-mono tabular-nums text-[#1a1a1a] mt-0.5">
                {kpiItemsOrdered}
              </div>
            </div>
            <svg viewBox="0 0 46 14" className="w-11 h-3.5 shrink-0" aria-hidden="true">
              <line x1="0" y1="11" x2="46" y2="11" stroke="#63b3ed" strokeWidth="1.5" strokeDasharray="2 2" />
            </svg>
          </div>
          <div className="px-4 flex-1 min-w-[110px]">
            <div className="text-[11px] font-medium text-[#616161]">Sales reversals</div>
            <div className="text-sm font-bold font-mono tabular-nums text-[#1a1a1a] mt-0.5">
              ₹{kpiReversals.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="px-4 flex-1 min-w-[105px]">
            <div className="text-[11px] font-medium text-[#616161]">Orders fulfilled</div>
            <div className="text-sm font-bold font-mono tabular-nums text-[#1a1a1a] mt-0.5">
              {kpiFulfilled}
            </div>
          </div>
          <div className="px-4 flex-1 min-w-[105px]">
            <div className="text-[11px] font-medium text-[#616161]">Orders delivered</div>
            <div className="text-sm font-bold font-mono tabular-nums text-[#1a1a1a] mt-0.5">
              {kpiDelivered}
            </div>
          </div>
          <div className="pl-4 flex-1 min-w-[130px]">
            <div className="text-[11px] font-medium text-[#616161]">Order to fulfillment time</div>
            <div className="text-sm font-bold font-mono tabular-nums text-[#1a1a1a] mt-0.5">
              {avgFulfillHours}
            </div>
          </div>
        </div>
      )}

      {feedback && (
        <div className="px-4 py-2.5 rounded-lg text-xs font-medium bg-[#ecfdf5] border border-[#a7f3d0] text-[#047857]">
          {feedback}
        </div>
      )}

      {isCreatingOrder && (
        <form
          onSubmit={handleCreateManualOrder}
          className="bg-white border border-[#e3e3e3] rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#1a1a1a]">
              {mode === 'drafts' || newAsDraft ? 'Create Draft Order' : 'Create Confirmed Order'}
            </h3>
            {mode === 'orders' && (
              <label className="inline-flex items-center gap-2 text-xs text-[#4a4a4a] cursor-pointer">
                <input
                  type="checkbox"
                  checked={newAsDraft}
                  onChange={(e) => setNewAsDraft(e.target.checked)}
                />
                <span>Save as Draft</span>
              </label>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <input
              type="text"
              required
              value={newCustomerName}
              onChange={(e) => setNewCustomerName(e.target.value)}
              placeholder="Customer full name"
              className="h-9 px-3 border border-[#d4d4d4] rounded-lg"
            />
            <input
              type="email"
              required
              value={newCustomerEmail}
              onChange={(e) => setNewCustomerEmail(e.target.value)}
              placeholder="Customer email"
              className="h-9 px-3 border border-[#d4d4d4] rounded-lg"
            />
            <input
              type="tel"
              value={newCustomerPhone}
              onChange={(e) => setNewCustomerPhone(e.target.value)}
              placeholder="Phone (optional)"
              className="h-9 px-3 border border-[#d4d4d4] rounded-lg"
            />
            <select
              value={newProductId}
              onChange={(e) => setNewProductId(e.target.value)}
              className="h-9 px-3 border border-[#d4d4d4] rounded-lg bg-white sm:col-span-2"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (₹{p.price})
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <input
                type="number"
                min={1}
                value={newQty}
                onChange={(e) => setNewQty(Math.max(1, Number(e.target.value)))}
                className="w-20 h-9 px-2.5 border border-[#d4d4d4] rounded-lg font-mono"
              />
              <select
                value={newShippingFee}
                onChange={(e) => setNewShippingFee(Number(e.target.value))}
                className="flex-1 h-9 px-2.5 border border-[#d4d4d4] rounded-lg bg-white"
              >
                <option value={0}>Economy (FREE)</option>
                <option value={60}>Express (₹60)</option>
              </select>
            </div>
            <input
              type="text"
              value={newCity}
              onChange={(e) => setNewCity(e.target.value)}
              placeholder="City"
              className="h-9 px-3 border border-[#d4d4d4] rounded-lg"
            />
            <input
              type="text"
              value={newState}
              onChange={(e) => setNewState(e.target.value)}
              placeholder="State"
              className="h-9 px-3 border border-[#d4d4d4] rounded-lg"
            />
            <input
              type="text"
              value={newTags}
              onChange={(e) => setNewTags(e.target.value)}
              placeholder="Tags (comma-separated)"
              className="h-9 px-3 border border-[#d4d4d4] rounded-lg"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 rounded-lg bg-[#1a1a1a] text-white text-xs font-semibold cursor-pointer"
            >
              {isSaving ? 'Creating...' : mode === 'drafts' || newAsDraft ? 'Save draft' : 'Confirm order'}
            </button>
            <button
              type="button"
              onClick={() => setIsCreatingOrder(false)}
              className="px-3.5 py-2 rounded-lg border border-[#d4d4d4] text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="bg-white border border-[#e3e3e3] rounded-xl overflow-hidden">
        <div className="p-2.5 border-b border-[#e3e3e3] flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 px-2.5 text-xs font-semibold text-[#1a1a1a] rounded-lg bg-white border border-transparent hover:bg-[#f6f6f7] cursor-pointer"
          >
            <option value="all">All</option>
            <option value="Confirmed">Unfulfilled</option>
            <option value="Preparing">Preparing</option>
            <option value="Shipped">Fulfilled</option>
            <option value="Delivered">Delivered</option>
            <option value="Cancelled">Cancelled</option>
          </select>
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-[#8a8a8a] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search and filter"
              className="w-full h-8 pl-8 pr-3 text-xs border border-transparent rounded-lg bg-[#f6f6f7] focus:bg-white focus:border-[#d4d4d4] focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#e3e3e3] bg-[#fafafa] text-[12px] font-medium text-[#616161] whitespace-nowrap">
                <th className="py-2.5 px-4 w-8"><input type="checkbox" disabled className="rounded" /></th>
                <th className="py-2.5 px-2.5">Order</th>
                <th className="py-2.5 px-2.5">Date ↓</th>
                <th className="py-2.5 px-2.5">Customer</th>
                <th className="py-2.5 px-2.5">Fulfill by</th>
                <th className="py-2.5 px-2.5">Channel</th>
                <th className="py-2.5 px-2.5 text-right">Total</th>
                <th className="py-2.5 px-2.5">Payment status</th>
                <th className="py-2.5 px-2.5">Fulfillment status</th>
                <th className="py-2.5 px-2.5">Items</th>
                <th className="py-2.5 px-2.5">Delivery status</th>
                <th className="py-2.5 px-2.5">Delivery method</th>
                <th className="py-2.5 px-3">{mode === 'drafts' ? 'Action' : 'Tags'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efefef] text-[12.5px]">
              {filteredOrders.map((o) => {
                const itemsTotal = (o.items || []).reduce((s, it) => s + it.quantity, 0);
                const fulBadge = FULFILLMENT_BADGE[o.status] || FULFILLMENT_BADGE.Confirmed;
                const isPaid = (o.paymentStatus || 'PAID') === 'PAID';
                return (
                  <tr
                    key={o.id}
                    onClick={() => openOrder(o)}
                    className="hover:bg-[#fafafa] cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <td className="py-2.5 px-4" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" className="rounded border-[#d4d4d4]" />
                    </td>
                    <td className="py-2.5 px-2.5 font-mono font-semibold text-[#1a1a1a]">
                      #{o.id.slice(-8)}
                    </td>
                    <td className="py-2.5 px-2.5 text-[#4a4a4a]">
                      {formatShopifyTime(o.createdAt)}
                    </td>
                    <td className="py-2.5 px-2.5 font-medium text-[#1a1a1a]">
                      {o.customer.fullName}
                    </td>
                    <td className="py-2.5 px-2.5 text-[#616161]">
                      {o.estimatedDelivery || '—'}
                    </td>
                    <td className="py-2.5 px-2.5 text-[#4a4a4a]">
                      {o.channel || 'Online Store'}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-semibold text-[#1a1a1a]">
                      ₹{Number(o.total || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 px-2.5">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium ${
                          isPaid ? 'bg-[#e9eaec] text-[#303030]' : 'bg-[#fef3c7] text-[#92400e]'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${isPaid ? 'bg-[#4b5563]' : 'bg-[#d97706]'}`}
                        />
                        {isPaid ? 'Paid' : o.paymentStatus === 'COD' ? 'COD' : 'Pending'}
                      </span>
                    </td>
                    <td className="py-2.5 px-2.5">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium ${fulBadge.className}`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full border border-current" />
                        {fulBadge.label}
                      </span>
                    </td>
                    <td className="py-2.5 px-2.5 text-[#4a4a4a]">
                      {itemsTotal} {itemsTotal === 1 ? 'item' : 'items'}
                    </td>
                    <td className="py-2.5 px-2.5 text-[#616161]">
                      {o.trackingNumber ? (
                        <span className="font-mono text-[11px]">{o.status}</span>
                      ) : (
                        ''
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 text-[#4a4a4a]">
                      {o.shippingMethodName || 'Economy'}
                    </td>
                    <td className="py-2.5 px-3">
                      {mode === 'drafts' ? (
                        <button
                          type="button"
                          onClick={(e) => handleQuickConfirmDraft(e, o)}
                          className="px-2.5 py-1 rounded-md bg-[#16a34a] hover:bg-[#15803d] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Mark Paid
                        </button>
                      ) : (o.tags || []).length > 0 ? (
                        <div className="flex items-center gap-1">
                          {(o.tags || []).slice(0, 2).map((tag) => (
                            <span
                              key={tag}
                              className="px-1.5 py-0.5 rounded bg-[#f1f5f9] text-[#334155] text-[10.5px] font-medium"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
              {filteredOrders.length === 0 && (
                <tr>
                  <td colSpan={13} className="py-12 text-center text-xs text-[#616161]">
                    {mode === 'drafts'
                      ? 'No draft orders yet. Click "Create draft" to save an order before payment.'
                      : 'No orders yet. Live Cashfree checkout orders and manual orders will appear here.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
