import { useEffect, useState, type FormEvent } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider } from '../../shared/firebase';
import type { Language, Order } from '../../shared/types';
import { formatEGP } from '../../shared/commerce';
import { STATUS_LABELS, STOREFRONT_COPY, pickLocalized } from '../../shared/i18n';

interface Props {
  lang: Language;
  user: User | null;
}

export function AccountPage({ lang, user }: Props) {
  const t = STOREFRONT_COPY[lang];
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [authError, setAuthError] = useState('');
  const [busy, setBusy] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  useEffect(() => {
    if (!user) {
      setOrders([]);
      return;
    }
    const uid = user.uid;
    let active = true;
    async function syncProfileAndOrders() {
      setLoadingOrders(true);
      try {
        const custRef = doc(db, 'customers', uid);
        const custSnap = await getDoc(custRef);
        if (!custSnap.exists()) {
          await setDoc(custRef, {
            uid,
            displayName: user?.displayName || user?.email?.split('@')[0] || 'Customer',
            email: user?.email || '',
            phone: '',
            defaultGovernorate: '',
            defaultAddress: '',
            orderCount: 0,
            totalSpent: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        const q = query(
          collection(db, 'orders'),
          where('customerUid', '==', uid),
          limit(50),
        );
        const snap = await getDocs(q);
        if (active) {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }));
          list.sort((a, b) => String(b.orderNumber).localeCompare(String(a.orderNumber)));
          setOrders(list);
        }
      } catch (err) {
        console.error('Failed loading customer account:', err);
      } finally {
        if (active) setLoadingOrders(false);
      }
    }
    syncProfileAndOrders();
    return () => {
      active = false;
    };
  }, [user]);

  const handleGoogle = async () => {
    setAuthError('');
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to sign in with Google.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setBusy(true);
    try {
      if (authMode === 'login') {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      } else {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (fullName.trim()) {
          await updateProfile(cred.user, { displayName: fullName.trim() });
        }
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setAuthError(
          lang === 'ar'
            ? 'تسجيل الدخول بالبريد الإلكتروني غير مفعّل بعد في Firebase Console. يرجى استخدام Google أو تفعيل Email/Password من لوحة Firebase.'
            : 'Email/Password sign-in is not yet enabled in Firebase Console. Use Continue with Google, or enable Email/Password in Firebase Authentication -> Sign-in method.',
        );
      } else {
        setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
      }
    } finally {
      setBusy(false);
    }
  };

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 sm:px-6 py-16 sm:py-20">
        <div className="bg-white border border-[#F2BCD3] p-8">
          <h1 className="font-display text-3xl font-semibold text-[#590D35] mb-2 text-center">
            {t.accountTitle}
          </h1>
          <p className="text-xs text-[#A14573] text-center mb-6">
            {lang === 'ar'
              ? 'سجلي الدخول لمشاهدة طلباتك السابقة وتتبع مشترياتك.'
              : 'Sign in to view your order history and save your profile.'}
          </p>

          <button
            type="button"
            onClick={handleGoogle}
            disabled={busy}
            className="w-full py-3 bg-[#D81B78] text-white text-sm font-medium hover:bg-[#B81264] disabled:opacity-60 transition-colors cursor-pointer mb-6"
          >
            {t.signInGoogle}
          </button>

          <div className="relative mb-6">
            <div className="border-t border-[#F2BCD3]" />
            <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white px-3 text-xs text-[#A14573]">
              {lang === 'ar' ? 'أو' : 'OR'}
            </span>
          </div>

          <div className="grid grid-cols-2 mb-5 border border-[#F2BCD3] p-1 bg-[#FCE4EE]">
            <button
              type="button"
              onClick={() => setAuthMode('login')}
              className={`py-2 text-xs font-medium cursor-pointer ${
                authMode === 'login' ? 'bg-white text-[#590D35]' : 'text-[#852E5B]'
              }`}
            >
              {t.signInEmail}
            </button>
            <button
              type="button"
              onClick={() => setAuthMode('signup')}
              className={`py-2 text-xs font-medium cursor-pointer ${
                authMode === 'signup' ? 'bg-white text-[#590D35]' : 'text-[#852E5B]'
              }`}
            >
              {t.signUpEmail}
            </button>
          </div>

          <form onSubmit={handleEmailSubmit} className="space-y-4">
            {authMode === 'signup' && (
              <div>
                <label htmlFor="acc-name" className="block text-xs font-medium text-[#852E5B] mb-1">
                  {t.fullName}
                </label>
                <input
                  id="acc-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 border border-[#F2BCD3] text-sm focus:outline-none focus:border-[#D81B78]"
                />
              </div>
            )}
            <div>
              <label htmlFor="acc-email" className="block text-xs font-medium text-[#852E5B] mb-1">
                {t.email}
              </label>
              <input
                id="acc-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 border border-[#F2BCD3] text-sm focus:outline-none focus:border-[#D81B78]"
              />
            </div>
            <div>
              <label htmlFor="acc-pass" className="block text-xs font-medium text-[#852E5B] mb-1">
                {t.password}
              </label>
              <input
                id="acc-pass"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 border border-[#F2BCD3] text-sm focus:outline-none focus:border-[#D81B78]"
              />
            </div>
            {authError && (
              <p role="alert" className="text-xs text-[#B42318] leading-relaxed">
                {authError}
              </p>
            )}
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 bg-[#D81B78] text-white text-sm font-medium hover:bg-[#B81264] disabled:opacity-60 cursor-pointer"
            >
              {authMode === 'login' ? t.signInEmail : t.signUpEmail}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#F2BCD3] mb-10">
        <div>
          <h1 className="font-display text-4xl font-semibold text-[#590D35]">
            {t.accountTitle}
          </h1>
          <p className="text-sm text-[#852E5B] mt-1">
            {user.displayName || user.email} · {user.email}
          </p>
        </div>
        <button
          type="button"
          onClick={() => signOut(auth)}
          className="px-4 py-2 border border-[#F2BCD3] text-xs font-medium text-[#590D35] hover:border-[#D81B78] cursor-pointer"
        >
          {t.signOut}
        </button>
      </div>

      <h2 className="text-lg font-semibold text-[#590D35] mb-5">{t.orderHistoryTitle}</h2>

      {loadingOrders ? (
        <div className="bg-white border border-[#F2BCD3] p-8 text-sm text-[#A14573]">
          Loading...
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white border border-[#F2BCD3] p-12 text-center text-sm text-[#852E5B]">
          {t.orderHistoryEmpty}
        </div>
      ) : (
        <div className="bg-white border border-[#F2BCD3] overflow-x-auto">
          <table className="w-full text-sm text-start">
            <thead className="bg-[#FCE4EE] border-b border-[#F2BCD3] text-xs text-[#852E5B]">
              <tr>
                <th className="py-3 px-4 text-start font-medium">{t.orderNumberLabel}</th>
                <th className="py-3 px-4 text-start font-medium">{t.governorate}</th>
                <th className="py-3 px-4 text-start font-medium">Status</th>
                <th className="py-3 px-4 text-end font-medium">{t.total}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F7D0E1]">
              {orders.map((order) => (
                <tr key={order.id} className="hover:bg-[#FCE4EE]">
                  <td className="py-3.5 px-4 font-mono text-xs font-medium text-[#590D35]">
                    {order.orderNumber}
                  </td>
                  <td className="py-3.5 px-4 text-[#852E5B]">
                    {pickLocalized(lang, order.governorateEn, order.governorateAr)}
                  </td>
                  <td className="py-3.5 px-4 text-[#590D35] font-medium">
                    {STATUS_LABELS[order.status][lang]}
                  </td>
                  <td className="py-3.5 px-4 text-end tabular-nums font-medium text-[#590D35]">
                    {formatEGP(order.total, lang)}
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
