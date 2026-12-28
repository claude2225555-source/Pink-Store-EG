import { useEffect, useState, type FormEvent } from 'react';
import { signInWithEmailAndPassword, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { ShieldAlert, Lock, UserPlus, CheckCircle2, KeyRound } from 'lucide-react';
import { auth, db, googleProvider } from '../../shared/firebase';
import type { AdminInvite, Language } from '../../shared/types';
import {
  getDefaultPermissions,
  getRoleLabel,
  isValidEmailFormat,
  PERMISSION_META,
} from '../../shared/permissions';
import { apiUrl } from '../../shared/api';

interface Props {
  lang: Language;
  onToggleLang: () => void;
  user: User | null;
  checking: boolean;
  setupNeeded: boolean;
  pendingInvite: AdminInvite | null;
  revoked: boolean;
  denied: boolean;
  onAuthComplete: () => Promise<void>;
}

export function AdminAuthGate({
  lang,
  onToggleLang,
  user,
  checking,
  setupNeeded,
  pendingInvite,
  revoked,
  denied,
  onAuthComplete,
}: Props) {
  const [chosenOwnerEmail, setChosenOwnerEmail] = useState('');
  const [ownerDisplayName, setOwnerDisplayName] = useState('');
  const [envLocked, setEnvLocked] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!setupNeeded) return;
    fetch(apiUrl('/api/setup/config'))
      .then((r) => r.json())
      .then((d: { hasConfiguredOwnerEmail?: boolean }) => {
        setEnvLocked(Boolean(d.hasConfiguredOwnerEmail));
      })
      .catch(() => setEnvLocked(false));
  }, [setupNeeded]);

  useEffect(() => {
    if (user?.email && !chosenOwnerEmail) {
      setChosenOwnerEmail(user.email.toLowerCase());
    }
    if (user?.displayName && !ownerDisplayName) {
      setOwnerDisplayName(user.displayName);
    }
  }, [user, chosenOwnerEmail, ownerDisplayName]);

  const handleGoogle = async () => {
    setError('');
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setError(
          lang === 'ar'
            ? 'تسجيل الدخول بالبريد الإلكتروني غير مفعّل في Firebase Console. استخدمي Google أو فعّلي Email/Password من لوحة Firebase.'
            : 'Email/Password sign-in is not enabled in Firebase Console. Use Continue with Google, or enable Email/Password in Firebase Authentication.',
        );
      } else {
        setError(err instanceof Error ? err.message : 'Invalid credentials.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleClaimOwnership = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!user || !user.email) {
      setError(
        lang === 'ar'
          ? 'يرجى تسجيل الدخول أولاً بالحساب الذي اخترته ليكون مالك المتجر.'
          : 'Please sign in first using the verified account you choose as Store Owner.',
      );
      return;
    }
    if (!user.emailVerified) {
      setError(
        lang === 'ar'
          ? 'يجب أن يكون البريد الإلكتروني موثّقاً (verified) لإنشاء حساب المالك.'
          : 'Your email address must be verified before claiming store ownership.',
      );
      return;
    }

    const cleanChosen = chosenOwnerEmail.trim().toLowerCase();
    const signedInEmail = user.email.trim().toLowerCase();
    if (!isValidEmailFormat(cleanChosen)) {
      setError(lang === 'ar' ? 'يرجى إدخال بريد إلكتروني صحيح.' : 'Please enter a valid email address.');
      return;
    }
    if (cleanChosen !== signedInEmail) {
      setError(
        lang === 'ar'
          ? `البريد الذي أدخلته (${cleanChosen}) لا يطابق الحساب المسجل حالياً (${signedInEmail}).`
          : `Entered email (${cleanChosen}) must match your signed-in verified account (${signedInEmail}).`,
      );
      return;
    }

    setBusy(true);
    try {
      // Optional server env lock check (INITIAL_OWNER_EMAIL)
      const checkRes = await fetch(apiUrl('/api/setup/verify-owner-email'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: signedInEmail }),
      });
      const checkJson = (await checkRes.json()) as { allowed?: boolean; error?: string };
      if (!checkRes.ok || !checkJson.allowed) {
        setError(checkJson.error || 'This account is not permitted to initialize store ownership.');
        return;
      }

      // Atomic bootstrap: lock systemConfig/ownerSetup + create Owner doc in /admins/{uid}
      const batch = writeBatch(db);
      batch.set(doc(db, 'systemConfig', 'ownerSetup'), {
        initialized: true,
        ownerUid: user.uid,
        ownerEmail: signedInEmail,
        initializedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'admins', user.uid), {
        uid: user.uid,
        email: signedInEmail,
        displayName: (ownerDisplayName.trim() || user.displayName || signedInEmail.split('@')[0]).slice(0, 120),
        role: 'owner',
        permissions: getDefaultPermissions('owner'),
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await onAuthComplete();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to claim store ownership. Setup may already be initialized.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptInvite = async () => {
    if (!user || !user.email || !pendingInvite) return;
    setError('');
    setBusy(true);
    try {
      const signedInEmail = user.email.trim().toLowerCase();
      const batch = writeBatch(db);
      batch.set(doc(db, 'admins', user.uid), {
        uid: user.uid,
        email: signedInEmail,
        displayName: (user.displayName || pendingInvite.displayName || signedInEmail.split('@')[0]).slice(0, 120),
        role: pendingInvite.role,
        permissions: pendingInvite.permissions,
        active: true,
        invitedBy: pendingInvite.invitedBy,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'adminInvites', pendingInvite.inviteKey), {
        status: 'accepted',
        acceptedUid: user.uid,
        acceptedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await onAuthComplete();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not accept invitation. It may have been revoked or already used.',
      );
    } finally {
      setBusy(false);
    }
  };

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FCE4EE] text-sm text-[#852E5B]">
        {lang === 'ar' ? 'جاري التحقق من صلاحيات الإدارة...' : 'Verifying administrator access...'}
      </div>
    );
  }

  // Case 1: First-Time Secure Owner Setup (no hardcoded email anywhere!)
  if (setupNeeded) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FCE4EE] px-4 py-10">
        <div className="max-w-lg w-full bg-white border border-[#F2BCD3] p-8 sm:p-10 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <img
                src="/assets/aistudio/image_98bdcf9b.png"
                alt="Pink Store EG"
                className="w-8 h-8 object-contain shrink-0"
              />
              <span className="text-sm font-semibold text-[#590D35]">Pink Store EG</span>
            </div>
            <button
              type="button"
              onClick={onToggleLang}
              className="px-2.5 py-1 text-xs border border-[#F2BCD3] text-[#852E5B] hover:text-[#590D35] cursor-pointer"
            >
              {lang === 'en' ? 'العربية' : 'EN'}
            </button>
          </div>

          <div>
            <div className="inline-flex items-center gap-2 text-xs text-[#B81264] font-medium mb-2">
              <KeyRound className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'الإعداد الأول الآمن' : 'One-Time Secure Setup'}</span>
            </div>
            <h1 className="text-2xl font-semibold text-[#590D35]">
              {lang === 'ar' ? 'تعيين مالك المتجر الأول' : 'Choose the First Store Owner'}
            </h1>
            <p className="text-sm text-[#852E5B] mt-2 leading-relaxed">
              {lang === 'ar'
                ? 'لا يوجد أي بريد إلكتروني ثابت في النظام. سجلي الدخول بالحساب الموثّق الذي تريدينه مالكاً للمتجر، وسيُغلق هذا الإعداد نهائياً بعد التأكيد.'
                : 'No admin email is hardcoded. Sign in with the verified email you choose as the store owner. Once confirmed, initial setup locks permanently in Firestore.'}
            </p>
            {envLocked && (
              <p className="text-xs text-[#067647] mt-2">
                {lang === 'ar'
                  ? 'تم تفعيل قفل INITIAL_OWNER_EMAIL على الخادم لحماية إضافية.'
                  : 'Server lock enabled: email must match INITIAL_OWNER_EMAIL.'}
              </p>
            )}
          </div>

          {!user ? (
            <div className="space-y-4">
              <button
                type="button"
                onClick={handleGoogle}
                disabled={busy}
                className="w-full py-3 bg-[#D81B78] text-white text-sm font-medium hover:bg-[#B81264] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {lang === 'ar' ? 'تسجيل الدخول بحساب Google لاختيار المالك' : 'Sign in with Google to Claim Ownership'}
              </button>

              <div className="relative">
                <div className="border-t border-[#F2BCD3]" />
                <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white px-3 text-xs text-[#A14573]">
                  {lang === 'ar' ? 'أو' : 'OR'}
                </span>
              </div>

              <form onSubmit={handleEmailSignIn} className="space-y-3">
                <input
                  type="email"
                  required
                  placeholder={lang === 'ar' ? 'البريد الإلكتروني للمالك' : 'Owner email address'}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-[#F2BCD3] text-sm focus:outline-none focus:border-[#D81B78]"
                />
                <input
                  type="password"
                  required
                  placeholder={lang === 'ar' ? 'كلمة المرور' : 'Password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-[#F2BCD3] text-sm focus:outline-none focus:border-[#D81B78]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 border border-[#D81B78] text-[#B81264] text-sm font-medium hover:bg-[#D81B78] hover:text-white cursor-pointer"
                >
                  {lang === 'ar' ? 'دخول بالبريد' : 'Sign in with Email'}
                </button>
              </form>
              {error && <p role="alert" className="text-xs text-[#B42318]">{error}</p>}
            </div>
          ) : (
            <form onSubmit={handleClaimOwnership} className="space-y-4">
              <div className="p-3.5 bg-[#FCE4EE] border border-[#F2BCD3] text-xs space-y-1">
                <p className="text-[#852E5B]">
                  {lang === 'ar' ? 'الحساب المسجل حالياً:' : 'Signed-in verified account:'}
                </p>
                <p className="font-mono font-medium text-[#590D35]">{user.email}</p>
                <p className={user.emailVerified ? 'text-[#067647]' : 'text-[#B42318]'}>
                  {user.emailVerified
                    ? lang === 'ar' ? 'البريد موثّق ✓' : 'Email verified'
                    : lang === 'ar' ? 'البريد غير موثّق' : 'Email not verified yet'}
                </p>
              </div>

              <div>
                <label htmlFor="setup-owner-email" className="block text-xs font-medium text-[#852E5B] mb-1">
                  {lang === 'ar' ? 'تأكيد البريد الإلكتروني لمالك المتجر' : 'Confirm First Owner Email'}
                </label>
                <input
                  id="setup-owner-email"
                  type="email"
                  required
                  value={chosenOwnerEmail}
                  onChange={(e) => setChosenOwnerEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-[#F2BCD3] text-sm focus:outline-none focus:border-[#D81B78]"
                />
              </div>

              <div>
                <label htmlFor="setup-owner-name" className="block text-xs font-medium text-[#852E5B] mb-1">
                  {lang === 'ar' ? 'اسم العرض للمالك' : 'Owner Display Name'}
                </label>
                <input
                  id="setup-owner-name"
                  type="text"
                  required
                  maxLength={120}
                  value={ownerDisplayName}
                  onChange={(e) => setOwnerDisplayName(e.target.value)}
                  className="w-full px-3 py-2 border border-[#F2BCD3] text-sm focus:outline-none focus:border-[#D81B78]"
                />
              </div>

              {error && <p role="alert" className="text-xs text-[#B42318] leading-relaxed">{error}</p>}

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="submit"
                  disabled={busy || !user.emailVerified}
                  className="flex-1 py-2.5 bg-[#D81B78] text-white text-sm font-medium hover:bg-[#B81264] disabled:opacity-50 cursor-pointer"
                >
                  {busy
                    ? lang === 'ar' ? 'جاري التفعيل...' : 'Activating...'
                    : lang === 'ar' ? 'تفعيل المالك وإغلاق الإعداد' : 'Activate Owner & Lock Setup'}
                </button>
                <button
                  type="button"
                  onClick={() => signOut(auth)}
                  className="px-4 py-2.5 border border-[#F2BCD3] text-xs font-medium text-[#852E5B] hover:text-[#590D35] cursor-pointer"
                >
                  {lang === 'ar' ? 'تبديل الحساب' : 'Switch Account'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  // Case 2: User signed in with a valid pending invitation
  if (user && pendingInvite) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FCE4EE] px-4 py-10">
        <div className="max-w-lg w-full bg-white border border-[#F2BCD3] p-8 space-y-5">
          <div className="flex items-center gap-2 text-[#B81264] text-xs font-medium">
            <UserPlus className="w-4 h-4" />
            <span>{lang === 'ar' ? 'دعوة فريق الإدارة' : 'Team Invitation'}</span>
          </div>
          <h1 className="text-xl font-semibold text-[#590D35]">
            {lang === 'ar'
              ? `دعوة للانضمام بدور ${getRoleLabel(pendingInvite.role, lang)}`
              : `You are invited as ${getRoleLabel(pendingInvite.role, lang)}`}
          </h1>
          <p className="text-sm text-[#852E5B]">
            {user.email}
          </p>
          <div className="bg-[#FCE4EE] border border-[#F2BCD3] p-4 space-y-2">
            <p className="text-xs font-medium text-[#590D35]">
              {lang === 'ar' ? 'الصلاحيات الممنوحة:' : 'Assigned permissions:'}
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-[#852E5B]">
              {PERMISSION_META.filter((p) => pendingInvite.role === 'owner' || pendingInvite.permissions[p.key]).map((p) => (
                <li key={p.key} className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#067647] shrink-0" />
                  <span>{lang === 'ar' ? p.labelAr : p.labelEn}</span>
                </li>
              ))}
            </ul>
          </div>
          {error && <p role="alert" className="text-xs text-[#B42318]">{error}</p>}
          <div className="flex gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={handleAcceptInvite}
              className="flex-1 py-2.5 bg-[#D81B78] text-white text-sm font-medium hover:bg-[#B81264] disabled:opacity-60 cursor-pointer"
            >
              {busy
                ? lang === 'ar' ? 'جاري التفعيل...' : 'Accepting...'
                : lang === 'ar' ? 'قبول الدعوة والدخول' : 'Accept Invitation'}
            </button>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="px-4 py-2.5 border border-[#F2BCD3] text-xs font-medium text-[#852E5B] cursor-pointer"
            >
              {lang === 'ar' ? 'خروج' : 'Sign Out'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Case 3: Signed in, but revoked or not authorized
  if (user && (denied || revoked)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FCE4EE] px-4">
        <div className="max-w-md w-full bg-white border border-[#F2BCD3] p-8 text-center">
          <ShieldAlert className="w-10 h-10 text-[#B42318] mx-auto mb-4" strokeWidth={1.5} />
          <h1 className="text-xl font-semibold text-[#590D35] mb-2">
            {revoked
              ? lang === 'ar' ? 'تم إيقاف الصلاحية' : 'Access Revoked'
              : lang === 'ar' ? 'غير مصرح بالدخول' : 'Access Denied'}
          </h1>
          <p className="text-sm text-[#852E5B] leading-relaxed mb-5">
            {revoked
              ? lang === 'ar'
                ? `تم إيقاف صلاحية الحساب ${user.email}. تواصلي مع مالك المتجر.`
                : `Access for ${user.email || 'this account'} has been revoked by the store owner.`
              : lang === 'ar'
                ? `الحساب ${user.email} ليس لديه صلاحية أو دعوة مفعّلة للدخول إلى لوحة الإدارة.`
                : `The account ${user.email || 'signed in'} is not authorized and has no pending invitation for Pink Store EG Administration.`}
          </p>
          <p className="text-xs text-[#A14573] mb-6 font-mono break-all">
            UID: {user.uid}
          </p>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="w-full py-2.5 bg-[#D81B78] text-white text-sm font-medium hover:bg-[#B81264] cursor-pointer"
          >
            {lang === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}
          </button>
        </div>
      </div>
    );
  }

  // Case 4: Normal Admin Sign In (setup already locked)
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#FFD1E6] via-[#FCE4EE] to-[#FFF0F6] px-4">
      <div className="max-w-md w-full bg-white border border-[#F48FB9] p-8 sm:p-10 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2.5">
            <img
              src="/assets/aistudio/image_98bdcf9b.png"
              alt="Pink Store EG"
              className="w-8 h-8 object-contain shrink-0"
            />
            <span className="text-sm font-semibold text-[#590D35] tracking-tight">
              Pink Store EG
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleLang}
            className="px-2.5 py-1 text-xs border border-[#F2BCD3] text-[#852E5B] hover:text-[#590D35] cursor-pointer"
          >
            {lang === 'en' ? 'العربية' : 'EN'}
          </button>
        </div>

        <div className="mb-7">
          <div className="inline-flex items-center gap-2 text-xs text-[#A14573] mb-2">
            <Lock className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'إدارة المتجر' : 'Store Administration'}</span>
          </div>
          <h1 className="text-2xl font-semibold text-[#590D35]">
            {lang === 'ar' ? 'تسجيل دخول الفريق' : 'Admin Sign In'}
          </h1>
          <p className="text-sm text-[#852E5B] mt-1">
            {lang === 'ar'
              ? 'مخصص للمالك والمديرين والموظفين المدعوين. إذا لم يُهيأ المتجر بعد، سجلي الدخول لاختيار المالك الأول.'
              : 'For authorized staff and invited members. If the store is not initialized yet, sign in to choose the first owner.'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={busy}
          className="w-full py-3 bg-[#D81B78] text-white text-sm font-medium hover:bg-[#B81264] disabled:opacity-60 transition-colors cursor-pointer mb-6"
        >
          {lang === 'ar' ? 'تسجيل الدخول بحساب Google' : 'Continue with Google'}
        </button>

        <div className="relative mb-6">
          <div className="border-t border-[#F2BCD3]" />
          <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white px-3 text-xs text-[#A14573]">
            {lang === 'ar' ? 'أو' : 'OR'}
          </span>
        </div>

        <form onSubmit={handleEmailSignIn} className="space-y-4">
          <div>
            <label htmlFor="adm-email" className="block text-xs font-medium text-[#852E5B] mb-1">
              {lang === 'ar' ? 'البريد الإلكتروني' : 'Email'}
            </label>
            <input
              id="adm-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 border border-[#F2BCD3] text-sm focus:outline-none focus:border-[#D81B78]"
            />
          </div>
          <div>
            <label htmlFor="adm-pass" className="block text-xs font-medium text-[#852E5B] mb-1">
              {lang === 'ar' ? 'كلمة المرور' : 'Password'}
            </label>
            <input
              id="adm-pass"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 border border-[#F2BCD3] text-sm focus:outline-none focus:border-[#D81B78]"
            />
          </div>
          {error && (
            <p role="alert" className="text-xs text-[#B42318] leading-relaxed">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 border border-[#D81B78] text-[#B81264] text-sm font-medium hover:bg-[#D81B78] hover:text-white disabled:opacity-60 transition-colors cursor-pointer"
          >
            {lang === 'ar' ? 'دخول' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
