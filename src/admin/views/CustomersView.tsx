import { useState } from 'react';
import { Download } from 'lucide-react';
import type { Customer, Language, Order } from '../../shared/types';
import { formatEGP } from '../../shared/commerce';
import { downloadCsvFile } from '../components/csvDownload';

interface Props {
  lang: Language;
  customers: Customer[];
  orders: Order[];
}

export function CustomersView({ lang, customers, orders }: Props) {
  const [search, setSearch] = useState('');

  // Derive live spend/order metrics from real orders by email/phone/uid
  const rows = customers.map((c) => {
    const matched = orders.filter(
      (o) => o.customerUid === c.uid && o.status !== 'cancelled',
    );
    return {
      ...c,
      liveOrders: matched.length,
      liveSpent: matched.reduce((s, o) => s + o.total, 0),
    };
  });

  const filtered = rows.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${c.displayName} ${c.email} ${c.phone}`.toLowerCase().includes(q);
  });

  const handleExport = () => {
    downloadCsvFile(
      'pink-store-eg-customers.csv',
      ['Name', 'Email', 'Phone', 'Governorate', 'Orders', 'Total Spent (EGP)'],
      filtered.map((c) => [
        c.displayName,
        c.email,
        c.phone,
        c.defaultGovernorate,
        c.liveOrders,
        c.liveSpent,
      ]),
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-[#590D35]">
          {lang === 'ar' ? 'العملاء' : 'Customers'}
        </h1>
        <button
          type="button"
          onClick={handleExport}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-[#F2BCD3] text-xs font-medium hover:border-[#D81B78] disabled:opacity-50 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export CSV</span>
        </button>
      </div>

      <input
        type="search"
        placeholder="Search customers..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full sm:w-72 px-3 py-2 bg-white border border-[#F2BCD3] text-sm"
      />

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#F2BCD3] p-12 text-center text-sm text-[#852E5B]">
          {lang === 'ar'
            ? 'لا يوجد عملاء مسجلون بعد.'
            : 'No registered customers yet. Customers appear here once they create an account.'}
        </div>
      ) : (
        <div className="bg-white border border-[#F2BCD3] overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#FCE4EE] border-b border-[#F2BCD3] text-xs text-[#852E5B]">
              <tr>
                <th className="py-3 px-4 text-start font-medium">Name</th>
                <th className="py-3 px-4 text-start font-medium">Email</th>
                <th className="py-3 px-4 text-start font-medium">Phone</th>
                <th className="py-3 px-4 text-end font-medium">Orders</th>
                <th className="py-3 px-4 text-end font-medium">Total Spent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F7D0E1]">
              {filtered.map((c) => (
                <tr key={c.id}>
                  <td className="py-3 px-4 font-medium text-[#590D35]">{c.displayName}</td>
                  <td className="py-3 px-4 text-[#852E5B]">{c.email}</td>
                  <td className="py-3 px-4 tabular-nums text-[#852E5B]">{c.phone || '—'}</td>
                  <td className="py-3 px-4 text-end font-mono tabular-nums">{c.liveOrders}</td>
                  <td className="py-3 px-4 text-end font-mono tabular-nums">{formatEGP(c.liveSpent, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
