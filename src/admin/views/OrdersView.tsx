import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { Download, MessageCircle, Printer } from 'lucide-react';
import { db } from '../../shared/firebase';
import type {
  InventoryRecord,
  Language,
  Order,
  OrderItem,
  OrderStatus,
  Product,
} from '../../shared/types';
import {
  buildOrderConfirmationMessage,
  buildWhatsAppLink,
  canTransitionOrderStatus,
  computeTotalStock,
  formatEGP,
  shouldDeductStockOnTransition,
} from '../../shared/commerce';
import { STATUS_LABELS, pickLocalized } from '../../shared/i18n';
import { downloadCsvFile } from '../components/csvDownload';

interface Props {
  lang: Language;
  orders: Order[];
  canCustomers?: boolean;
  canCoupons?: boolean;
}

const ALL_STATUSES: OrderStatus[] = [
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
];

export function OrdersView({ lang, orders, canCustomers = false, canCoupons = false }: Props) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [selected, setSelected] = useState<Order | null>(null);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    if (!selected) {
      setItems([]);
      return;
    }
    const orderId = selected.id;
    let active = true;
    setLoadingItems(true);
    getDocs(collection(db, 'orders', orderId, 'items'))
      .then((snap) => {
        if (active) {
          setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrderItem, 'id'>) })));
        }
      })
      .catch(() => {
        if (active) setItems([]);
      })
      .finally(() => {
        if (active) setLoadingItems(false);
      });
    return () => {
      active = false;
    };
  }, [selected?.id]);

  const handleStatusChange = async (order: Order, nextStatus: OrderStatus) => {
    setError('');
    setFeedback('');
    if (!canTransitionOrderStatus(order.status, nextStatus)) {
      setError(`Cannot transition order from ${order.status} to ${nextStatus}.`);
      return;
    }

    setUpdating(true);
    try {
      const action = shouldDeductStockOnTransition(order.stockDeducted, nextStatus);
      const orderItemsSnap = await getDocs(collection(db, 'orders', order.id, 'items'));
      const lineItems = orderItemsSnap.docs.map((d) => d.data() as OrderItem);

      const batch = writeBatch(db);
      let nextStockDeducted = order.stockDeducted;

      if (action === 'deduct' || action === 'restore') {
        const multiplier = action === 'deduct' ? -1 : 1;
        const touchedProducts = new Set(lineItems.map((i) => i.productId));

        for (const pid of touchedProducts) {
          const relevantLines = lineItems.filter((i) => i.productId === pid);
          const invRef = doc(db, 'inventory', pid);
          const prodRef = doc(db, 'products', pid);
          const [invSnap, prodSnap] = await Promise.all([getDoc(invRef), getDoc(prodRef)]);

          if (invSnap.exists()) {
            const invData = invSnap.data() as InventoryRecord;
            const updatedVariants = (invData.variants || []).map((v) => {
              const matching = relevantLines.filter(
                (li) =>
                  li.size.toLowerCase() === v.size.toLowerCase() &&
                  li.color.toLowerCase() === v.color.toLowerCase(),
              );
              if (matching.length === 0) return v;
              const delta = matching.reduce((s, li) => s + li.quantity, 0) * multiplier;
              return { ...v, stock: Math.max(0, v.stock + delta) };
            });
            const newTotal = computeTotalStock(updatedVariants);
            batch.update(invRef, {
              variants: updatedVariants,
              totalStock: newTotal,
              updatedAt: serverTimestamp(),
            });
            if (prodSnap.exists()) {
              batch.update(prodRef, {
                totalStock: newTotal,
                updatedAt: serverTimestamp(),
              });
            }
          } else if (prodSnap.exists()) {
            const prodData = prodSnap.data() as Product;
            const delta = relevantLines.reduce((s, li) => s + li.quantity, 0) * multiplier;
            batch.update(prodRef, {
              totalStock: Math.max(0, prodData.totalStock + delta),
              updatedAt: serverTimestamp(),
            });
          }
        }
        nextStockDeducted = action === 'deduct';
      }

      const nextPaymentStatus =
        nextStatus === 'delivered' ? 'collected' : nextStatus === 'cancelled' && order.paymentStatus === 'collected' ? 'refunded' : order.paymentStatus;

      batch.update(doc(db, 'orders', order.id), {
        status: nextStatus,
        paymentStatus: nextPaymentStatus,
        stockDeducted: nextStockDeducted,
        updatedAt: serverTimestamp(),
      });

      if (order.trackingKey) {
        batch.update(doc(db, 'orderTracking', order.trackingKey), {
          status: nextStatus,
          paymentStatus: nextPaymentStatus,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();

      // Update customer lifetime stats and coupon usage counts when staff has permission.
      if (action === 'deduct' || action === 'restore') {
        const deltaCount = action === 'deduct' ? 1 : -1;
        if (canCustomers && !order.isGuest && order.customerUid) {
          try {
            const custRef = doc(db, 'customers', order.customerUid);
            const custSnap = await getDoc(custRef);
            if (custSnap.exists()) {
              const prevCount = Number(custSnap.data().orderCount ?? 0);
              const prevSpent = Number(custSnap.data().totalSpent ?? 0);
              await updateDoc(custRef, {
                orderCount: Math.max(0, Math.floor(prevCount + deltaCount)),
                totalSpent: Math.max(0, Math.round((prevSpent + deltaCount * order.total) * 100) / 100),
                updatedAt: serverTimestamp(),
              });
            }
          } catch {
            // Non-blocking: order & stock batch already committed atomically.
          }
        }
        if (canCoupons && order.couponCode) {
          try {
            const couponRef = doc(db, 'coupons', order.couponCode.trim().toUpperCase());
            const couponSnap = await getDoc(couponRef);
            if (couponSnap.exists()) {
              const prevUsed = Number(couponSnap.data().usedCount ?? 0);
              await updateDoc(couponRef, {
                usedCount: Math.max(0, Math.floor(prevUsed + deltaCount)),
                updatedAt: serverTimestamp(),
              });
            }
          } catch {
            // Non-blocking: order & stock batch already committed atomically.
          }
        }
      }

      setSelected({
        ...order,
        status: nextStatus,
        paymentStatus: nextPaymentStatus,
        stockDeducted: nextStockDeducted,
      });
      setFeedback(
        action === 'deduct'
          ? 'Order updated and inventory stock deducted.'
          : action === 'restore'
            ? 'Order cancelled and inventory stock restored.'
            : 'Order status updated.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update order.');
    } finally {
      setUpdating(false);
    }
  };

  const filtered = orders.filter((o) => {
    if (statusFilter && o.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${o.orderNumber} ${o.customerName} ${o.customerPhone} ${o.governorateEn}`.toLowerCase().includes(q);
  });

  const handleExport = () => {
    downloadCsvFile(
      'pink-store-eg-orders.csv',
      ['Order Number', 'Customer', 'Phone', 'Governorate', 'Address', 'Status', 'Payment', 'Subtotal', 'Discount', 'Shipping', 'Total'],
      filtered.map((o) => [
        o.orderNumber,
        o.customerName,
        o.customerPhone,
        o.governorateEn,
        `${o.city} ${o.address}`.trim(),
        o.status,
        o.paymentStatus,
        o.subtotal,
        o.discount,
        o.shippingFee,
        o.total,
      ]),
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <h1 className="text-2xl font-semibold text-[#590D35]">
          {lang === 'ar' ? 'الطلبات' : 'Orders'}
        </h1>
        <button
          type="button"
          onClick={handleExport}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-[#F2BCD3] text-xs font-medium text-[#590D35] hover:border-[#D81B78] disabled:opacity-50 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export CSV</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-3 print:hidden">
        <input
          type="search"
          placeholder="Search order #, name, phone..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full sm:w-72 px-3 py-2 bg-white border border-[#F2BCD3] text-sm"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 bg-white border border-[#F2BCD3] text-sm"
        >
          <option value="">All Statuses</option>
          {ALL_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s][lang]}
            </option>
          ))}
        </select>
      </div>

      {error && <div role="alert" className="p-3 bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#B42318]">{error}</div>}
      {feedback && <div className="p-3 bg-[#ECFDF3] border border-[#ABEFC6] text-xs text-[#067647]">{feedback}</div>}

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#F2BCD3] p-12 text-center text-sm text-[#852E5B]">
          {lang === 'ar' ? 'لا توجد طلبات مطابقة حالياً.' : 'No orders found.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start print:block">
          <div className="xl:col-span-7 bg-white border border-[#F2BCD3] overflow-x-auto print:hidden">
            <table className="w-full text-sm">
              <thead className="bg-[#FCE4EE] border-b border-[#F2BCD3] text-xs text-[#852E5B]">
                <tr>
                  <th className="py-3 px-4 text-start font-medium">#</th>
                  <th className="py-3 px-4 text-start font-medium">Customer</th>
                  <th className="py-3 px-4 text-start font-medium">Status</th>
                  <th className="py-3 px-4 text-end font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F7D0E1]">
                {filtered.map((o) => (
                  <tr
                    key={o.id}
                    onClick={() => setSelected(o)}
                    className={`cursor-pointer ${
                      selected?.id === o.id ? 'bg-[#FAD4E5]' : 'hover:bg-[#FCE4EE]'
                    }`}
                  >
                    <td className="py-3 px-4 font-mono text-xs">{o.orderNumber}</td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#590D35]">{o.customerName}</p>
                      <p className="text-xs text-[#A14573] tabular-nums">{o.customerPhone}</p>
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-[#590D35]">
                      {STATUS_LABELS[o.status][lang]}
                    </td>
                    <td className="py-3 px-4 text-end font-mono tabular-nums">
                      {formatEGP(o.total, lang)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="xl:col-span-5 bg-white border border-[#F2BCD3] p-6 space-y-5 print:border-0 print:p-0">
            {!selected ? (
              <p className="text-sm text-[#A14573] text-center py-10">
                Select an order to view items and update status.
              </p>
            ) : (
              <>
                <div className="hidden print:flex items-center gap-3 pb-4 border-b border-[#F2BCD3]">
                  <img
                    src="/assets/aistudio/image_98bdcf9b.png"
                    alt="Pink Store EG"
                    className="w-10 h-10 object-contain"
                  />
                  <div>
                    <p className="text-base font-semibold text-[#590D35]">Pink Store EG</p>
                    <p className="text-xs text-[#852E5B]">
                      {lang === 'ar' ? 'فاتورة / بيان شحن' : 'Order Receipt / Packing Slip'}
                    </p>
                  </div>
                </div>
                <div className="pb-4 border-b border-[#F2BCD3] flex justify-between items-start gap-2">
                  <div>
                    <p className="font-mono text-sm font-semibold text-[#590D35]">
                      {selected.orderNumber}
                    </p>
                    <p className="text-xs text-[#A14573]">
                      {STATUS_LABELS[selected.status][lang]} · Stock {selected.stockDeducted ? 'Deducted' : 'Pending'}
                    </p>
                  </div>
                  <span className="text-sm font-semibold tabular-nums">
                    {formatEGP(selected.total, lang)}
                  </span>
                </div>

                <div className="text-xs space-y-1 text-[#852E5B]">
                  <p className="font-medium text-[#590D35]">{selected.customerName} ({selected.isGuest ? 'Guest' : 'Registered'})</p>
                  <p className="tabular-nums">{selected.customerPhone}</p>
                  <p>{pickLocalized(lang, selected.governorateEn, selected.governorateAr)} — {selected.city}</p>
                  <p>{selected.address}</p>
                  {selected.notes && <p className="italic pt-1">Note: {selected.notes}</p>}
                </div>

                {/* Order Fulfillment Actions: WhatsApp Confirm & Print Packing Slip */}
                <div className="flex flex-wrap gap-2 pt-3 border-t border-[#F7D0E1] print:hidden">
                  {(() => {
                    const waUrl = buildWhatsAppLink(
                      selected.customerPhone,
                      buildOrderConfirmationMessage({
                        orderNumber: selected.orderNumber,
                        customerName: selected.customerName,
                        governorate: pickLocalized(lang, selected.governorateEn, selected.governorateAr),
                        totalFormatted: formatEGP(selected.total, lang),
                        lang,
                      }),
                    );
                    return waUrl ? (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#D81B78] text-white text-xs font-medium hover:bg-[#B81264]"
                      >
                        <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{lang === 'ar' ? 'تأكيد عبر واتساب' : 'WhatsApp Confirm'}</span>
                      </a>
                    ) : null;
                  })()}
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#F2BCD3] bg-[#FCE4EE] text-[#590D35] text-xs font-medium hover:border-[#D81B78] cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 shrink-0" />
                    <span>{lang === 'ar' ? 'طباعة الفاتورة' : 'Print Receipt'}</span>
                  </button>
                </div>

                <div className="pt-3 border-t border-[#F7D0E1]">
                  <p className="text-xs font-medium text-[#852E5B] mb-2">Items</p>
                  {loadingItems ? (
                    <p className="text-xs text-[#A14573]">Loading items...</p>
                  ) : (
                    <ul className="divide-y divide-[#F7D0E1] text-xs">
                      {items.map((item, idx) => (
                        <li key={item.id || idx} className="py-2 flex justify-between gap-2">
                          <span>
                            {pickLocalized(lang, item.productNameEn, item.productNameAr)} ({item.size} / {item.color}) ×{item.quantity}
                          </span>
                          <span className="font-mono tabular-nums shrink-0">
                            {formatEGP(item.lineTotal, lang)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-3 pt-3 border-t border-[#F7D0E1] space-y-1 text-xs text-[#852E5B]">
                    <div className="flex justify-between">
                      <span>{lang === 'ar' ? 'المجموع الفرعي' : 'Subtotal'}</span>
                      <span className="font-mono tabular-nums">{formatEGP(selected.subtotal, lang)}</span>
                    </div>
                    {selected.discount > 0 && (
                      <div className="flex justify-between text-[#067647]">
                        <span>{lang === 'ar' ? 'الخصم' : 'Discount'} {selected.couponCode ? `(${selected.couponCode})` : ''}</span>
                        <span className="font-mono tabular-nums">−{formatEGP(selected.discount, lang)}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span>{lang === 'ar' ? 'الشحن' : 'Shipping'}</span>
                      <span className="font-mono tabular-nums">{formatEGP(selected.shippingFee, lang)}</span>
                    </div>
                    <div className="flex justify-between font-semibold text-[#590D35] pt-1.5 border-t border-[#F2BCD3]">
                      <span>{lang === 'ar' ? 'الإجمالي عند الاستلام' : 'COD Total'}</span>
                      <span className="font-mono tabular-nums">{formatEGP(selected.total, lang)}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#F7D0E1] space-y-2 print:hidden">
                  <p className="text-xs font-medium text-[#852E5B]">Update Status</p>
                  <div className="flex flex-wrap gap-2">
                    {ALL_STATUSES.filter((st) => st !== selected.status && canTransitionOrderStatus(selected.status, st)).map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={updating}
                        onClick={() => handleStatusChange(selected, st)}
                        className={`px-3 py-1.5 text-xs font-medium border cursor-pointer disabled:opacity-50 ${
                          st === 'cancelled'
                            ? 'border-[#FECDCA] text-[#B42318] hover:bg-[#FEF3F2]'
                            : 'border-[#D81B78] bg-[#D81B78] text-white hover:bg-[#B81264]'
                        }`}
                      >
                        {STATUS_LABELS[st][lang]}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
