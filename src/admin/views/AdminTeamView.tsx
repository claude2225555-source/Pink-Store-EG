import { useState, type FormEvent } from 'react';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Check,
  Copy,
  Edit3,
  MailPlus,
  RotateCcw,
  ShieldBan,
  Trash2,
  X,
} from 'lucide-react';
import { db } from '../../shared/firebase';
import { resetStoreTestData } from '../resetStoreData';
import {
  canManageTargetUser,
  countActivePermissions,
  createInviteKey,
  getDefaultPermissions,
  getRoleLabel,
  hasAdminPermission,
  isValidEmailFormat,
  normalizePermissions,
  PERMISSION_KEYS,
  PERMISSION_META,
} from '../../shared/permissions';
import type {
  AdminInvite,
  AdminPermissions,
  AdminRole,
  AdminUser,
  Language,
} from '../../shared/types';

interface Props {
  lang: Language;
  currentAdmin: AdminUser;
  admins: AdminUser[];
  invites: AdminInvite[];
}

export function AdminTeamView({ lang, currentAdmin, admins, invites }: Props) {
  const isOwner = currentAdmin.role === 'owner';
  const actorCanManageTeam = hasAdminPermission(
    currentAdmin.role,
    currentAdmin.permissions,
    currentAdmin.active,
    'manageTeam',
  );

  // Invite form state
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<AdminRole>('employee');
  const [invitePerms, setInvitePerms] = useState<AdminPermissions>(
    getDefaultPermissions('employee'),
  );
  const [inviting, setInviting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Edit existing admin modal/inline state
  const [editingMember, setEditingMember] = useState<AdminUser | null>(null);
  const [editRole, setEditRole] = useState<AdminRole>('employee');
  const [editPerms, setEditPerms] = useState<AdminPermissions>(
    getDefaultPermissions('employee'),
  );
  const [savingEdit, setSavingEdit] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Owner-only reset test data state
  const [showResetBox, setShowResetBox] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [resetIncludeShipping, setResetIncludeShipping] = useState(false);
  const [resetting, setResetting] = useState(false);

  const handleResetTestData = async () => {
    if (!isOwner || resetConfirmText.trim().toUpperCase() !== 'RESET') return;
    setResetting(true);
    setFeedback(null);
    try {
      const summary = await resetStoreTestData(db, {
        includeShipping: resetIncludeShipping,
      });
      setShowResetBox(false);
      setResetConfirmText('');
      setResetIncludeShipping(false);
      setFeedback({
        type: 'ok',
        text:
          lang === 'ar'
            ? `تم تصفير المتجر بنجاح (${summary.deletedCount} سجل محذوف). الموقع الآن جاهز للتسليم بصفر منتجات وصفر أرقام.`
            : `Store reset complete (${summary.deletedCount} records deleted). Ready for handover with zero test products or metrics.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : lang === 'ar'
              ? 'تعذر تصفير البيانات. تأكدي من صلاحيات حساب المالك.'
              : 'Failed to reset test data.',
      });
    } finally {
      setResetting(false);
    }
  };

  const adminPortalUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/admin` : '/admin';

  const handleCopyInviteLink = async (key: string) => {
    try {
      await navigator.clipboard.writeText(adminPortalUrl);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setFeedback({
        type: 'err',
        text:
          lang === 'ar'
            ? `تعذر النسخ تلقائياً. شاركي الرابط: ${adminPortalUrl}`
            : `Copy unavailable. Share this link manually: ${adminPortalUrl}`,
      });
    }
  };

  const handleInviteRoleChange = (nextRole: AdminRole) => {
    const safeRole: AdminRole = isOwner ? nextRole : 'employee';
    setInviteRole(safeRole);
    const defaults = getDefaultPermissions(safeRole);
    if (!isOwner) defaults.manageTeam = false;
    setInvitePerms(defaults);
  };

  const toggleInvitePerm = (key: keyof AdminPermissions) => {
    if (inviteRole === 'owner') return;
    if (!isOwner && key === 'manageTeam') return;
    setInvitePerms((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSendInvite = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const cleanEmail = inviteEmail.trim().toLowerCase();
    const cleanName = inviteName.trim() || cleanEmail.split('@')[0];

    if (!isValidEmailFormat(cleanEmail)) {
      setFeedback({
        type: 'err',
        text: lang === 'ar' ? 'يرجى إدخال بريد إلكتروني صحيح.' : 'Enter a valid email address.',
      });
      return;
    }

    if (admins.some((a) => a.email.toLowerCase() === cleanEmail)) {
      setFeedback({
        type: 'err',
        text:
          lang === 'ar'
            ? 'هذا البريد مضاف بالفعل في فريق الإدارة.'
            : 'This email already belongs to a team member.',
      });
      return;
    }

    setInviting(true);
    try {
      const inviteKey = await createInviteKey(cleanEmail);
      const effectiveRole: AdminRole = isOwner ? inviteRole : 'employee';
      const effectivePerms = normalizePermissions(effectiveRole, invitePerms);
      if (!isOwner) effectivePerms.manageTeam = false;

      const existingInvite = invites.find((inv) => inv.inviteKey === inviteKey);

      if (existingInvite) {
        if (existingInvite.status === 'pending') {
          setFeedback({
            type: 'err',
            text:
              lang === 'ar'
                ? 'توجد دعوة معلقة بالفعل لهذا البريد.'
                : 'A pending invitation already exists for this email.',
          });
          return;
        }
        await updateDoc(doc(db, 'adminInvites', inviteKey), {
          displayName: cleanName.slice(0, 120),
          role: effectiveRole,
          permissions: effectivePerms,
          status: 'pending',
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'adminInvites', inviteKey), {
          inviteKey,
          email: cleanEmail,
          displayName: cleanName.slice(0, 120),
          role: effectiveRole,
          permissions: effectivePerms,
          status: 'pending',
          invitedBy: currentAdmin.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      setInviteEmail('');
      setInviteName('');
      handleInviteRoleChange('employee');
      setFeedback({
        type: 'ok',
        text:
          lang === 'ar'
            ? `تم إنشاء دعوة لـ ${cleanEmail}. لا توجد خدمة بريد تلقائي مفعّلة، لذا شاركي رابط لوحة الإدارة (${adminPortalUrl}) ليُسجّل الدخول بهذا البريد ويقبل الدعوة.`
            : `Invitation saved for ${cleanEmail}. Because no email sender is configured, share ${adminPortalUrl} so they can sign in with that exact verified email and accept access.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : lang === 'ar'
              ? 'تعذر إنشاء الدعوة.'
              : 'Failed to create invitation.',
      });
    } finally {
      setInviting(false);
    }
  };

  const openEditMember = (member: AdminUser) => {
    setEditingMember(member);
    setEditRole(member.role);
    setEditPerms(normalizePermissions(member.role, member.permissions));
    setFeedback(null);
  };

  const handleEditRoleChange = (nextRole: AdminRole) => {
    const safeRole: AdminRole = isOwner ? nextRole : 'employee';
    setEditRole(safeRole);
    const defaults = getDefaultPermissions(safeRole);
    if (!isOwner) defaults.manageTeam = false;
    setEditPerms(defaults);
  };

  const toggleEditPerm = (key: keyof AdminPermissions) => {
    if (editRole === 'owner') return;
    if (!isOwner && key === 'manageTeam') return;
    setEditPerms((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSaveMemberEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    setSavingEdit(true);
    setFeedback(null);
    try {
      const effectiveRole: AdminRole = isOwner ? editRole : 'employee';
      const effectivePerms = normalizePermissions(effectiveRole, editPerms);
      if (!isOwner) effectivePerms.manageTeam = false;

      await updateDoc(doc(db, 'admins', editingMember.id), {
        role: effectiveRole,
        permissions: effectivePerms,
        updatedAt: serverTimestamp(),
      });
      setEditingMember(null);
      setFeedback({
        type: 'ok',
        text:
          lang === 'ar'
            ? `تم تحديث صلاحيات ${editingMember.displayName}.`
            : `Updated role and permissions for ${editingMember.displayName}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : lang === 'ar'
              ? 'تعذر تحديث الصلاحيات.'
              : 'Failed to update permissions.',
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleMemberActive = async (member: AdminUser) => {
    setBusyId(member.id);
    setFeedback(null);
    try {
      await updateDoc(doc(db, 'admins', member.id), {
        active: !member.active,
        updatedAt: serverTimestamp(),
      });
      setFeedback({
        type: 'ok',
        text: member.active
          ? lang === 'ar'
            ? `تم إيقاف صلاحية ${member.displayName}.`
            : `Access revoked for ${member.displayName}.`
          : lang === 'ar'
            ? `تمت استعادة صلاحية ${member.displayName}.`
            : `Access restored for ${member.displayName}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to update member status.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveMember = async (member: AdminUser) => {
    setBusyId(member.id);
    setFeedback(null);
    try {
      await deleteDoc(doc(db, 'admins', member.id));
      setFeedback({
        type: 'ok',
        text:
          lang === 'ar'
            ? `تم حذف ${member.displayName} من فريق الإدارة.`
            : `Removed ${member.displayName} from the admin team.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to remove member.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateInviteStatus = async (inv: AdminInvite, status: 'pending' | 'revoked') => {
    setBusyId(inv.id);
    setFeedback(null);
    try {
      await updateDoc(doc(db, 'adminInvites', inv.id), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to update invitation.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteInvite = async (inv: AdminInvite) => {
    setBusyId(inv.id);
    setFeedback(null);
    try {
      await deleteDoc(doc(db, 'adminInvites', inv.id));
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to delete invitation.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const sortedAdmins = [...admins].sort((a, b) => {
    const order: Record<AdminRole, number> = { owner: 0, admin: 1, employee: 2 };
    return order[a.role] - order[b.role] || a.displayName.localeCompare(b.displayName);
  });

  const sortedInvites = [...invites].sort((a, b) => {
    const order: Record<AdminInvite['status'], number> = { pending: 0, accepted: 1, revoked: 2 };
    return order[a.status] - order[b.status] || a.email.localeCompare(b.email);
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-[#590D35]">
            {lang === 'ar' ? 'المستخدمون والصلاحيات والدعوات' : 'Admin Users & Permissions'}
          </h1>
          <p className="text-sm text-[#852E5B] mt-1">
            {lang === 'ar' ? 'مسجل الدخول:' : 'Signed in as'}{' '}
            <span className="font-medium text-[#590D35]">{currentAdmin.email}</span> ·{' '}
            <span className="font-medium text-[#B81264]">
              {getRoleLabel(currentAdmin.role, lang)}
            </span>{' '}
            · <span className="font-mono text-xs text-[#A14573]">UID: {currentAdmin.uid}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => handleCopyInviteLink('header')}
          className="inline-flex items-center gap-2 px-3.5 py-2 border border-[#F2BCD3] bg-white text-xs font-medium text-[#590D35] hover:border-[#D81B78] cursor-pointer self-start sm:self-auto"
        >
          {copiedKey === 'header' ? (
            <Check className="w-3.5 h-3.5 text-[#067647]" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
          <span>
            {copiedKey === 'header'
              ? lang === 'ar'
                ? 'تم نسخ رابط الإدارة'
                : 'Portal Link Copied'
              : lang === 'ar'
                ? 'نسخ رابط لوحة الإدارة'
                : 'Copy Admin Portal Link'}
          </span>
        </button>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`p-3.5 border text-xs leading-relaxed ${
            feedback.type === 'err'
              ? 'bg-[#FEF3F2] border-[#FECDCA] text-[#B42318]'
              : 'bg-[#ECFDF3] border-[#ABEFC6] text-[#067647]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Invite by Email Form */}
      <form onSubmit={handleSendInvite} className="bg-white border border-[#F2BCD3] p-6 space-y-5">
        <div className="flex items-start gap-3">
          <MailPlus className="w-5 h-5 text-[#D81B78] shrink-0 mt-0.5" strokeWidth={1.7} />
          <div>
            <h2 className="text-sm font-semibold text-[#590D35]">
              {lang === 'ar' ? 'دعوة مستخدم جديد بالبريد الإلكتروني' : 'Invite Team Member by Email'}
            </h2>
            <p className="text-xs text-[#852E5B] mt-1">
              {isOwner
                ? lang === 'ar'
                  ? 'يمكنك دعوة مالك أو مدير أو موظف وتحديد الصلاحيات بدقة. تُطبّق الصلاحيات مباشرة داخل قواعد Firestore.'
                  : 'Owners can invite Owners, Admins, or Employees with custom permissions. All checks are enforced inside Firestore Rules.'
                : lang === 'ar'
                  ? 'يمكنك دعوة موظفين فقط وتخصيص صلاحياتهم التشغيلية دون صلاحية إدارة الفريق.'
                  : 'You can invite Employees and configure operational permissions (Owner/Admin roles are reserved for Store Owners).'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="inv-email" className="block text-xs font-medium text-[#852E5B] mb-1">
              {lang === 'ar' ? 'البريد الإلكتروني الموثّق' : 'Verified Email Address'}
            </label>
            <input
              id="inv-email"
              type="email"
              required
              placeholder="name@example.com"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              className="w-full px-3 py-2 border border-[#F2BCD3] text-sm focus:outline-none focus:border-[#D81B78]"
            />
          </div>
          <div>
            <label htmlFor="inv-name" className="block text-xs font-medium text-[#852E5B] mb-1">
              {lang === 'ar' ? 'الاسم المعروض' : 'Display Name'}
            </label>
            <input
              id="inv-name"
              type="text"
              maxLength={120}
              placeholder={lang === 'ar' ? 'مثال: سارة أحمد' : 'e.g. Sara Ahmed'}
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              className="w-full px-3 py-2 border border-[#F2BCD3] text-sm focus:outline-none focus:border-[#D81B78]"
            />
          </div>
          <div>
            <label htmlFor="inv-role" className="block text-xs font-medium text-[#852E5B] mb-1">
              {lang === 'ar' ? 'الدور' : 'Role'}
            </label>
            <select
              id="inv-role"
              value={inviteRole}
              disabled={!isOwner}
              onChange={(e) => handleInviteRoleChange(e.target.value as AdminRole)}
              className="w-full px-3 py-2 border border-[#F2BCD3] bg-white text-sm disabled:bg-[#FCE4EE] disabled:text-[#A14573]"
            >
              <option value="employee">{getRoleLabel('employee', lang)}</option>
              {isOwner && <option value="admin">{getRoleLabel('admin', lang)}</option>}
              {isOwner && <option value="owner">{getRoleLabel('owner', lang)}</option>}
            </select>
          </div>
        </div>

        <div className="border-t border-[#F7D0E1] pt-4">
          <p className="text-xs font-medium text-[#590D35] mb-3">
            {lang === 'ar'
              ? `الصلاحيات المحددة (${countActivePermissions(invitePerms)} / ${PERMISSION_KEYS.length})`
              : `Permissions (${countActivePermissions(invitePerms)} / ${PERMISSION_KEYS.length})`}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {PERMISSION_META.map((perm) => {
              const locked = inviteRole === 'owner' || (!isOwner && perm.key === 'manageTeam');
              const checked = inviteRole === 'owner' ? true : invitePerms[perm.key];
              return (
                <label
                  key={perm.key}
                  className={`flex items-start gap-2.5 p-2.5 border text-xs transition-colors ${
                    checked
                      ? 'border-[#D9A7BA] bg-[#FDF7F9]'
                      : 'border-[#F2BCD3] bg-white'
                  } ${locked ? 'opacity-75 cursor-not-allowed' : 'cursor-pointer hover:border-[#D81B78]'}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={locked}
                    onChange={() => toggleInvitePerm(perm.key)}
                    className="mt-0.5 accent-[#D81B78]"
                  />
                  <span className="min-w-0">
                    <span className="block font-medium text-[#590D35]">
                      {lang === 'ar' ? perm.labelAr : perm.labelEn}
                    </span>
                    <span className="block text-[11px] text-[#A14573] leading-snug mt-0.5">
                      {lang === 'ar' ? perm.descAr : perm.descEn}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#A14573]">
            {lang === 'ar'
              ? 'بعد إنشاء الدعوة، يظهر خيار القبول تلقائياً عند تسجيل الدخول بنفس البريد الموثّق.'
              : 'After inviting, the recipient signs in at /admin with that exact verified email to accept.'}
          </p>
          <button
            type="submit"
            disabled={inviting}
            className="px-5 py-2.5 bg-[#D81B78] text-white text-sm font-medium hover:bg-[#B81264] disabled:opacity-60 cursor-pointer"
          >
            {inviting
              ? lang === 'ar'
                ? 'جاري الحفظ...'
                : 'Creating Invite...'
              : lang === 'ar'
                ? 'إنشاء الدعوة'
                : 'Create Invitation'}
          </button>
        </div>
      </form>

      {/* Active & Revoked Team Members Table */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[#590D35]">
          {lang === 'ar'
            ? `أعضاء الفريق (${sortedAdmins.length})`
            : `Team Members (${sortedAdmins.length})`}
        </h2>
        <div className="bg-white border border-[#F2BCD3] overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#FCE4EE] border-b border-[#F2BCD3] text-xs text-[#852E5B]">
              <tr>
                <th className="py-3 px-4 text-start font-medium">{lang === 'ar' ? 'الاسم' : 'Name'}</th>
                <th className="py-3 px-4 text-start font-medium">{lang === 'ar' ? 'البريد' : 'Email'}</th>
                <th className="py-3 px-4 text-start font-medium">{lang === 'ar' ? 'الدور' : 'Role'}</th>
                <th className="py-3 px-4 text-start font-medium">{lang === 'ar' ? 'الصلاحيات' : 'Access'}</th>
                <th className="py-3 px-4 text-start font-medium">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                <th className="py-3 px-4 text-end font-medium">{lang === 'ar' ? 'الإجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F7D0E1]">
              {sortedAdmins.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 px-4 text-center text-xs text-[#A14573]">
                    {lang === 'ar' ? 'لا يوجد أعضاء آخرون حالياً.' : 'No team members loaded yet.'}
                  </td>
                </tr>
              ) : (
                sortedAdmins.map((member) => {
                  const normalized = normalizePermissions(member.role, member.permissions);
                  const canEdit = canManageTargetUser(
                    currentAdmin.role,
                    currentAdmin.uid,
                    actorCanManageTeam,
                    member.role,
                    member.uid,
                  );
                  const isSelf = member.uid === currentAdmin.uid;
                  return (
                    <tr key={member.id} className={!member.active ? 'opacity-65 bg-[#FCE4EE]' : ''}>
                      <td className="py-3 px-4 font-medium text-[#590D35]">
                        {member.displayName}
                        {isSelf && (
                          <span className="ms-2 text-[11px] font-normal text-[#A14573]">
                            ({lang === 'ar' ? 'أنت' : 'You'})
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-[#852E5B]">{member.email}</td>
                      <td className="py-3 px-4 text-xs font-medium text-[#590D35]">
                        {getRoleLabel(member.role, lang)}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#852E5B] tabular-nums">
                        {member.role === 'owner'
                          ? lang === 'ar'
                            ? 'كامل الصلاحيات (9/9)'
                            : 'Full access (9/9)'
                          : `${countActivePermissions(normalized)} / ${PERMISSION_KEYS.length}`}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium">
                        <span className={member.active ? 'text-[#067647]' : 'text-[#B42318]'}>
                          {member.active
                            ? lang === 'ar'
                              ? 'مفعّل'
                              : 'Active'
                            : lang === 'ar'
                              ? 'موقوف'
                              : 'Revoked'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-end">
                        {canEdit ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === member.id}
                              onClick={() => openEditMember(member)}
                              title={lang === 'ar' ? 'تعديل الصلاحيات' : 'Edit role & permissions'}
                              className="p-1.5 text-[#852E5B] hover:text-[#B81264] cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={busyId === member.id}
                              onClick={() => handleToggleMemberActive(member)}
                              title={
                                member.active
                                  ? lang === 'ar'
                                    ? 'إيقاف الصلاحية'
                                    : 'Revoke access'
                                  : lang === 'ar'
                                    ? 'استعادة الصلاحية'
                                    : 'Restore access'
                              }
                              className="p-1.5 text-[#852E5B] hover:text-[#B54708] cursor-pointer"
                            >
                              {member.active ? (
                                <ShieldBan className="w-4 h-4" />
                              ) : (
                                <RotateCcw className="w-4 h-4" />
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={busyId === member.id}
                              onClick={() => handleRemoveMember(member)}
                              title={lang === 'ar' ? 'حذف المستخدم' : 'Delete member'}
                              className="p-1.5 text-[#852E5B] hover:text-[#B42318] cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#9B8D92]">
                            {isSelf
                              ? lang === 'ar'
                                ? 'محمي'
                                : 'Protected'
                              : lang === 'ar'
                                ? 'للمالك فقط'
                                : 'Owner only'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Invitations Table */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[#590D35]">
          {lang === 'ar'
            ? `الدعوات (${sortedInvites.length})`
            : `Email Invitations (${sortedInvites.length})`}
        </h2>
        <div className="bg-white border border-[#F2BCD3] overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#FCE4EE] border-b border-[#F2BCD3] text-xs text-[#852E5B]">
              <tr>
                <th className="py-3 px-4 text-start font-medium">{lang === 'ar' ? 'البريد' : 'Email'}</th>
                <th className="py-3 px-4 text-start font-medium">{lang === 'ar' ? 'الاسم' : 'Name'}</th>
                <th className="py-3 px-4 text-start font-medium">{lang === 'ar' ? 'الدور' : 'Role'}</th>
                <th className="py-3 px-4 text-start font-medium">{lang === 'ar' ? 'الصلاحيات' : 'Permissions'}</th>
                <th className="py-3 px-4 text-start font-medium">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                <th className="py-3 px-4 text-end font-medium">{lang === 'ar' ? 'الإجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F7D0E1]">
              {sortedInvites.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 px-4 text-center text-xs text-[#A14573]">
                    {lang === 'ar'
                      ? 'لا توجد دعوات مرسلة بعد. أضيفي بريداً إلكترونياً بالأعلى لدعوة مدير أو موظف.'
                      : 'No invitations yet. Invite an email above to grant Owner, Admin, or Employee access.'}
                  </td>
                </tr>
              ) : (
                sortedInvites.map((inv) => {
                  const canEditInvite = isOwner || (actorCanManageTeam && inv.role === 'employee');
                  const statusText =
                    inv.status === 'pending'
                      ? lang === 'ar'
                        ? 'معلقة'
                        : 'Pending'
                      : inv.status === 'accepted'
                        ? lang === 'ar'
                          ? 'مقبولة'
                          : 'Accepted'
                        : lang === 'ar'
                          ? 'ملغاة'
                          : 'Revoked';
                  const statusColor =
                    inv.status === 'accepted'
                      ? 'text-[#067647]'
                      : inv.status === 'pending'
                        ? 'text-[#B54708]'
                        : 'text-[#B42318]';
                  return (
                    <tr key={inv.id}>
                      <td className="py-3 px-4 font-medium text-[#590D35]">{inv.email}</td>
                      <td className="py-3 px-4 text-[#852E5B]">{inv.displayName}</td>
                      <td className="py-3 px-4 text-xs">{getRoleLabel(inv.role, lang)}</td>
                      <td className="py-3 px-4 text-xs text-[#852E5B] tabular-nums">
                        {inv.role === 'owner'
                          ? '9 / 9'
                          : `${countActivePermissions(normalizePermissions(inv.role, inv.permissions))} / ${PERMISSION_KEYS.length}`}
                      </td>
                      <td className={`py-3 px-4 text-xs font-medium ${statusColor}`}>{statusText}</td>
                      <td className="py-3 px-4 text-end">
                        <div className="inline-flex items-center gap-1.5">
                          {inv.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => handleCopyInviteLink(inv.id)}
                              title={lang === 'ar' ? 'نسخ الرابط' : 'Copy sign-in link'}
                              className="p-1.5 text-[#852E5B] hover:text-[#590D35] cursor-pointer"
                            >
                              {copiedKey === inv.id ? (
                                <Check className="w-4 h-4 text-[#067647]" />
                              ) : (
                                <Copy className="w-4 h-4" />
                              )}
                            </button>
                          )}
                          {canEditInvite && inv.status === 'pending' && (
                            <button
                              type="button"
                              disabled={busyId === inv.id}
                              onClick={() => handleUpdateInviteStatus(inv, 'revoked')}
                              title={lang === 'ar' ? 'إلغاء الدعوة' : 'Revoke invitation'}
                              className="p-1.5 text-[#852E5B] hover:text-[#B54708] cursor-pointer"
                            >
                              <ShieldBan className="w-4 h-4" />
                            </button>
                          )}
                          {canEditInvite && inv.status === 'revoked' && (
                            <button
                              type="button"
                              disabled={busyId === inv.id}
                              onClick={() => handleUpdateInviteStatus(inv, 'pending')}
                              title={lang === 'ar' ? 'إعادة التفعيل' : 'Restore invitation'}
                              className="p-1.5 text-[#852E5B] hover:text-[#067647] cursor-pointer"
                            >
                              <RotateCcw className="w-4 h-4" />
                            </button>
                          )}
                          {canEditInvite && (
                            <button
                              type="button"
                              disabled={busyId === inv.id}
                              onClick={() => handleDeleteInvite(inv)}
                              title={lang === 'ar' ? 'حذف الدعوة' : 'Delete invitation'}
                              className="p-1.5 text-[#852E5B] hover:text-[#B42318] cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Owner-Only Pre-Handover Reset */}
      {isOwner && (
        <section className="bg-white border border-[#FECDCA] p-6 space-y-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#B42318] shrink-0 mt-0.5" strokeWidth={1.8} />
            <div className="flex-1 min-w-0">
              <h2 className="text-sm font-semibold text-[#B42318]">
                {lang === 'ar'
                  ? 'تصفير بيانات التجربة (جاهز للتسليم)'
                  : 'Reset Test Data (Pre-Handover)'}
              </h2>
              <p className="text-xs text-[#852E5B] mt-1 leading-relaxed">
                {lang === 'ar'
                  ? 'يحذف جميع المنتجات التجريبية، المخزون، الأقسام، الطلبات، العملاء، الكوبونات، البانرات، المصروفات، والصور المرفوعة ليصبح المتجر بصفر أرقام. يحتفظ بحساب المالك وفريق الإدارة وإعدادات المتجر.'
                  : 'Deletes all test products, inventory, categories, orders, customers, coupons, banners, expenses, and uploaded images so the store starts at zero. Keeps owner/admin accounts and store settings intact.'}
              </p>
            </div>
          </div>

          {!showResetBox ? (
            <button
              type="button"
              onClick={() => setShowResetBox(true)}
              className="inline-flex items-center gap-2 px-4 py-2 border border-[#B42318] text-[#B42318] text-xs font-medium hover:bg-[#FEF3F2] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>
                {lang === 'ar' ? 'تصفير بيانات التجربة' : 'Reset Test Data'}
              </span>
            </button>
          ) : (
            <div className="p-4 bg-[#FEF3F2] border border-[#FECDCA] space-y-3">
              <label className="inline-flex items-center gap-2 text-xs text-[#590D35] cursor-pointer">
                <input
                  type="checkbox"
                  checked={resetIncludeShipping}
                  onChange={(e) => setResetIncludeShipping(e.target.checked)}
                  className="accent-[#B42318]"
                />
                <span>
                  {lang === 'ar'
                    ? 'حذف أسعار الشحن التجريبية أيضاً'
                    : 'Also clear shipping governorate fees'}
                </span>
              </label>

              <div>
                <label
                  htmlFor="reset-confirm-input"
                  className="block text-xs font-medium text-[#B42318] mb-1"
                >
                  {lang === 'ar'
                    ? 'اكتبي RESET للتأكيد النهائي (لا يمكن التراجع):'
                    : 'Type RESET to confirm (cannot be undone):'}
                </label>
                <input
                  id="reset-confirm-input"
                  type="text"
                  autoComplete="off"
                  value={resetConfirmText}
                  onChange={(e) => setResetConfirmText(e.target.value)}
                  placeholder="RESET"
                  className="w-full sm:w-56 px-3 py-2 bg-white border border-[#FECDCA] text-sm font-mono focus:outline-none focus:border-[#B42318]"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={resetting || resetConfirmText.trim().toUpperCase() !== 'RESET'}
                  onClick={() => void handleResetTestData()}
                  className="px-4 py-2 bg-[#B42318] text-white text-xs font-medium hover:bg-[#912018] disabled:opacity-50 cursor-pointer"
                >
                  {resetting
                    ? lang === 'ar'
                      ? 'جاري التصفير...'
                      : 'Resetting...'
                    : lang === 'ar'
                      ? 'تأكيد التصفير الآن'
                      : 'Confirm Full Reset'}
                </button>
                <button
                  type="button"
                  disabled={resetting}
                  onClick={() => {
                    setShowResetBox(false);
                    setResetConfirmText('');
                  }}
                  className="px-4 py-2 bg-white border border-[#F2BCD3] text-xs font-medium text-[#852E5B] cursor-pointer"
                >
                  {lang === 'ar' ? 'إلغاء' : 'Cancel'}
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Edit Member Modal */}
      {editingMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleSaveMemberEdit}
            className="bg-white border border-[#F2BCD3] max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold text-[#590D35]">
                  {lang === 'ar' ? 'تعديل الدور والصلاحيات' : 'Edit Role & Permissions'}
                </h3>
                <p className="text-xs text-[#852E5B] mt-0.5">
                  {editingMember.displayName} · {editingMember.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                aria-label="Close"
                className="p-1 text-[#852E5B] hover:text-[#590D35] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label htmlFor="edit-role" className="block text-xs font-medium text-[#852E5B] mb-1">
                {lang === 'ar' ? 'الدور' : 'Role'}
              </label>
              <select
                id="edit-role"
                value={editRole}
                disabled={!isOwner}
                onChange={(e) => handleEditRoleChange(e.target.value as AdminRole)}
                className="w-full sm:w-64 px-3 py-2 border border-[#F2BCD3] bg-white text-sm disabled:bg-[#FCE4EE]"
              >
                <option value="employee">{getRoleLabel('employee', lang)}</option>
                {isOwner && <option value="admin">{getRoleLabel('admin', lang)}</option>}
                {isOwner && <option value="owner">{getRoleLabel('owner', lang)}</option>}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PERMISSION_META.map((perm) => {
                const locked = editRole === 'owner' || (!isOwner && perm.key === 'manageTeam');
                const checked = editRole === 'owner' ? true : editPerms[perm.key];
                return (
                  <label
                    key={perm.key}
                    className={`flex items-start gap-2.5 p-2.5 border text-xs ${
                      checked ? 'border-[#D9A7BA] bg-[#FDF7F9]' : 'border-[#F2BCD3] bg-white'
                    } ${locked ? 'opacity-75 cursor-not-allowed' : 'cursor-pointer hover:border-[#D81B78]'}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={locked}
                      onChange={() => toggleEditPerm(perm.key)}
                      className="mt-0.5 accent-[#D81B78]"
                    />
                    <span>
                      <span className="block font-medium text-[#590D35]">
                        {lang === 'ar' ? perm.labelAr : perm.labelEn}
                      </span>
                      <span className="block text-[11px] text-[#A14573] mt-0.5">
                        {lang === 'ar' ? perm.descAr : perm.descEn}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#F7D0E1]">
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="px-4 py-2 border border-[#F2BCD3] text-xs font-medium text-[#852E5B] cursor-pointer"
              >
                {lang === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-5 py-2 bg-[#D81B78] text-white text-xs font-medium hover:bg-[#B81264] disabled:opacity-60 cursor-pointer"
              >
                {savingEdit
                  ? lang === 'ar'
                    ? 'جاري الحفظ...'
                    : 'Saving...'
                  : lang === 'ar'
                    ? 'حفظ التعديلات'
                    : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
