import { useState, type FormEvent } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Download, Plus, Trash2 } from 'lucide-react';
import { db } from '../../shared/firebase';
import type { Expense, ExpenseCategory, Language, Order, Product } from '../../shared/types';
import { formatEGP } from '../../shared/commerce';
import { EXPENSE_CATEGORY_LABELS } from '../../shared/i18n';
import { downloadCsvFile } from '../components/csvDownload';

interface Props {
  lang: Language;
  currentUid: string;
  expenses: Expense[];
  orders: Order[];
  products: Product[];
}

const EXP_CATEGORIES: ExpenseCategory[] = [
  'inventory',
  'marketing',
  'shipping',
  'packaging',
  'rent',
  'salaries',
  'software',
  'other',
];

export function ExpensesReportsView({ lang, currentUid, expenses, orders, products }: Props) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('inventory');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const validOrders = orders.filter((o) => o.status !== 'cancelled');
  const totalRevenue = validOrders.reduce((s, o) => s + o.total, 0);
  const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
  const netProfit = totalRevenue - totalExpenses;

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) return;
    setSaving(true);
    try {
      const id = `exp_${Date.now()}`;
      await setDoc(doc(db, 'expenses', id), {
        title: title.trim(),
        category,
        amount: Math.round(num * 100) / 100,
        date,
        notes: notes.trim(),
        createdBy: currentUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTitle('');
      setAmount('');
      setNotes('');
    } finally {
      setSaving(false);
    }
  };

  const exportProfitLoss = () => {
    downloadCsvFile(
      'pink-store-eg-profit-loss.csv',
      ['Metric', 'Amount (EGP)'],
      [
        ['Total Non-Cancelled Orders', validOrders.length],
        ['Gross Order Revenue', totalRevenue],
        ['Total Expenses', totalExpenses],
        ['Net Profit / (Loss)', netProfit],
      ],
    );
  };

  const exportExpenses = () => {
    downloadCsvFile(
      'pink-store-eg-expenses.csv',
      ['Date', 'Title', 'Category', 'Amount (EGP)', 'Notes'],
      expenses.map((e) => [e.date, e.title, e.category, e.amount, e.notes || '']),
    );
  };

  const exportProducts = () => {
    downloadCsvFile(
      'pink-store-eg-products.csv',
      ['SKU', 'Name EN', 'Name AR', 'Price (EGP)', 'Stock', 'Active'],
      products.map((p) => [p.sku, p.nameEn, p.nameAr, p.price, p.totalStock, p.active ? 'Yes' : 'No']),
    );
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-[#590D35]">
          {lang === 'ar' ? 'المصروفات والتقارير' : 'Expenses & Financial Reports'}
        </h1>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={exportProfitLoss} className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#F2BCD3] text-xs font-medium hover:border-[#D81B78] cursor-pointer">
            <Download className="w-3.5 h-3.5" /> P&L CSV
          </button>
          <button type="button" onClick={exportExpenses} className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#F2BCD3] text-xs font-medium hover:border-[#D81B78] cursor-pointer">
            <Download className="w-3.5 h-3.5" /> Expenses CSV
          </button>
          <button type="button" onClick={exportProducts} className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-[#F2BCD3] text-xs font-medium hover:border-[#D81B78] cursor-pointer">
            <Download className="w-3.5 h-3.5" /> Products CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#F2BCD3] p-5">
          <p className="text-xs text-[#A14573] mb-1">Order Revenue</p>
          <p className="text-2xl font-semibold tabular-nums">{formatEGP(totalRevenue, lang)}</p>
        </div>
        <div className="bg-white border border-[#F2BCD3] p-5">
          <p className="text-xs text-[#A14573] mb-1">Total Expenses</p>
          <p className="text-2xl font-semibold tabular-nums">{formatEGP(totalExpenses, lang)}</p>
        </div>
        <div className="bg-white border border-[#F2BCD3] p-5">
          <p className="text-xs text-[#A14573] mb-1">Net Profit / Balance</p>
          <p className={`text-2xl font-semibold tabular-nums ${netProfit < 0 ? 'text-[#B42318]' : 'text-[#067647]'}`}>
            {formatEGP(netProfit, lang)}
          </p>
        </div>
      </div>

      <form onSubmit={handleAdd} className="bg-white border border-[#F2BCD3] p-6 space-y-4">
        <h2 className="text-sm font-semibold text-[#590D35]">Record Expense</h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input required placeholder="Expense title" value={title} onChange={(e) => setTitle(e.target.value)} className="px-3 py-2 border border-[#F2BCD3] text-sm" />
          <select value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)} className="px-3 py-2 border border-[#F2BCD3] bg-white text-sm">
            {EXP_CATEGORIES.map((c) => (
              <option key={c} value={c}>{EXPENSE_CATEGORY_LABELS[c][lang]}</option>
            ))}
          </select>
          <input required type="number" min="0.01" step="0.01" placeholder="Amount (EGP)" value={amount} onChange={(e) => setAmount(e.target.value)} className="px-3 py-2 border border-[#F2BCD3] text-sm tabular-nums" />
          <input required type="date" value={date} onChange={(e) => setDate(e.target.value)} className="px-3 py-2 border border-[#F2BCD3] text-sm" />
        </div>
        <div className="flex flex-wrap gap-3">
          <input placeholder="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} className="flex-1 min-w-[200px] px-3 py-2 border border-[#F2BCD3] text-sm" />
          <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-5 py-2 bg-[#D81B78] text-white text-sm font-medium hover:bg-[#B81264] cursor-pointer">
            <Plus className="w-4 h-4" />
            <span>Add Expense</span>
          </button>
        </div>
      </form>

      {expenses.length === 0 ? (
        <div className="bg-white border border-[#F2BCD3] p-10 text-center text-sm text-[#852E5B]">
          No expenses recorded yet.
        </div>
      ) : (
        <div className="bg-white border border-[#F2BCD3] overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#FCE4EE] border-b border-[#F2BCD3] text-xs text-[#852E5B]">
              <tr>
                <th className="py-3 px-4 text-start font-medium">Date</th>
                <th className="py-3 px-4 text-start font-medium">Title</th>
                <th className="py-3 px-4 text-start font-medium">Category</th>
                <th className="py-3 px-4 text-end font-medium">Amount</th>
                <th className="py-3 px-4 text-end font-medium">Delete</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F7D0E1]">
              {expenses.map((exp) => (
                <tr key={exp.id}>
                  <td className="py-3 px-4 font-mono text-xs text-[#A14573]">{exp.date}</td>
                  <td className="py-3 px-4 font-medium text-[#590D35]">{exp.title}</td>
                  <td className="py-3 px-4 text-xs text-[#852E5B]">
                    {EXPENSE_CATEGORY_LABELS[exp.category]?.[lang] || exp.category}
                  </td>
                  <td className="py-3 px-4 text-end font-mono tabular-nums">{formatEGP(exp.amount, lang)}</td>
                  <td className="py-3 px-4 text-end">
                    <button
                      type="button"
                      onClick={() => deleteDoc(doc(db, 'expenses', exp.id))}
                      aria-label={`Delete ${exp.title}`}
                      className="p-1.5 text-[#852E5B] hover:text-[#B42318] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
