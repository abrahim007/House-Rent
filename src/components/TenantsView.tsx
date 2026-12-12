import { useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { CheckCircle2, Edit3, Plus, Search, Trash2, Users, X, XCircle } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AdvanceScheduleStep,
  Language,
  SCHEMA_LIMITS,
  Tenant,
  TenantStatus,
  addMonthsToYM,
  getCurrentMonthStr,
  getTodayStr,
  sanitizeNonNeg,
  sanitizeStr,
} from '../types';
import { UI_COPY, formatMoney } from '../i18n';

interface TenantsViewProps {
  ownerId: string;
  tenants: Tenant[];
  loading: boolean;
  currencySymbol: string;
  lang: Language;
  onCollectForTenant: (tenant: Tenant) => void;
}

interface TenantFormState {
  unitName: string;
  tenantName: string;
  phone: string;
  nidOrId: string;
  baseRent: string;
  waterBill: string;
  gasBill: string;
  serviceCharge: string;
  securityDeposit: string;
  advanceBalance: string;
  monthlyAdvanceDeduction: string;
  advanceSchedule: { fromMonth: string; toMonth: string; amount: string }[];
  moveInDate: string;
  status: TenantStatus;
}

function emptyForm(): TenantFormState {
  return {
    unitName: '',
    tenantName: '',
    phone: '',
    nidOrId: '',
    baseRent: '',
    waterBill: '0',
    gasBill: '0',
    serviceCharge: '0',
    securityDeposit: '0',
    advanceBalance: '0',
    monthlyAdvanceDeduction: '0',
    advanceSchedule: [],
    moveInDate: getTodayStr(),
    status: 'active',
  };
}

export function TenantsView({
  ownerId,
  tenants,
  loading,
  currencySymbol,
  lang,
  onCollectForTenant,
}: TenantsViewProps) {
  const t = UI_COPY[lang];
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TenantStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTenant, setEditingTenant] = useState<Tenant | null>(null);
  const [form, setForm] = useState<TenantFormState>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filteredTenants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tenants.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.unitName.toLowerCase().includes(q) ||
        item.tenantName.toLowerCase().includes(q) ||
        item.phone.toLowerCase().includes(q)
      );
    });
  }, [tenants, search, statusFilter]);

  function openCreate() {
    setEditingTenant(null);
    setForm(emptyForm());
    setModalOpen(true);
  }

  function openEdit(tenant: Tenant) {
    setEditingTenant(tenant);
    setForm({
      unitName: tenant.unitName,
      tenantName: tenant.tenantName,
      phone: tenant.phone,
      nidOrId: tenant.nidOrId,
      baseRent: String(tenant.baseRent),
      waterBill: String(tenant.waterBill),
      gasBill: String(tenant.gasBill),
      serviceCharge: String(tenant.serviceCharge),
      securityDeposit: String(tenant.securityDeposit),
      advanceBalance: String(tenant.advanceBalance ?? 0),
      monthlyAdvanceDeduction: String(tenant.monthlyAdvanceDeduction ?? 0),
      advanceSchedule: (tenant.advanceSchedule ?? []).map((s) => ({
        fromMonth: s.fromMonth,
        toMonth: s.toMonth,
        amount: String(s.amount),
      })),
      moveInDate: tenant.moveInDate,
      status: tenant.status,
    });
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const unitName = sanitizeStr(form.unitName, SCHEMA_LIMITS.UNIT_NAME_MAX);
    const tenantName = sanitizeStr(form.tenantName, SCHEMA_LIMITS.TENANT_NAME_MAX);
    if (!unitName || !tenantName) return;

    const moveInDate = /^\d{4}-\d{2}-\d{2}$/.test(form.moveInDate)
      ? form.moveInDate
      : getTodayStr();

    const cleanSchedule: AdvanceScheduleStep[] = form.advanceSchedule
      .filter(
        (s) =>
          /^\d{4}-\d{2}$/.test(s.fromMonth) && /^\d{4}-\d{2}$/.test(s.toMonth)
      )
      .slice(0, 12)
      .map((s) => ({
        fromMonth: s.fromMonth,
        toMonth: s.toMonth >= s.fromMonth ? s.toMonth : s.fromMonth,
        amount: sanitizeNonNeg(s.amount),
      }));

    setSaving(true);
    try {
      const payload = {
        unitName,
        tenantName,
        phone: sanitizeStr(form.phone, SCHEMA_LIMITS.PHONE_MAX),
        nidOrId: sanitizeStr(form.nidOrId, SCHEMA_LIMITS.NID_MAX),
        baseRent: sanitizeNonNeg(form.baseRent),
        waterBill: sanitizeNonNeg(form.waterBill),
        gasBill: sanitizeNonNeg(form.gasBill),
        serviceCharge: sanitizeNonNeg(form.serviceCharge),
        securityDeposit: sanitizeNonNeg(form.securityDeposit),
        advanceBalance: sanitizeNonNeg(form.advanceBalance),
        monthlyAdvanceDeduction: sanitizeNonNeg(form.monthlyAdvanceDeduction),
        advanceSchedule: cleanSchedule,
        moveInDate,
        status: form.status,
        updatedAt: serverTimestamp(),
      };

      if (editingTenant) {
        await updateDoc(doc(db, 'tenants', editingTenant.id), payload);
      } else {
        await addDoc(collection(db, 'tenants'), {
          ownerId,
          ...payload,
          createdAt: serverTimestamp(),
        });
      }
      setModalOpen(false);
    } catch (err) {
      handleFirestoreError(
        err,
        editingTenant ? OperationType.UPDATE : OperationType.CREATE,
        editingTenant ? `tenants/${editingTenant.id}` : 'tenants'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    setDeletingId(id);
    try {
      await deleteDoc(doc(db, 'tenants', id));
      setConfirmDeleteId(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `tenants/${id}`);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {(['all', 'active', 'vacated'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === status
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status === 'all' ? t.all : status === 'active' ? t.active : t.vacated}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{t.addTenant}</span>
        </button>
      </div>

      {/* Table / Empty / Loading */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {[1, 2, 3].map((row) => (
            <div key={row} className="p-4 flex items-center justify-between gap-4">
              <div className="h-4 w-40 bg-slate-100 rounded" />
              <div className="h-4 w-24 bg-slate-100 rounded" />
              <div className="h-4 w-20 bg-slate-100 rounded" />
            </div>
          ))}
        </div>
      ) : tenants.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
          <Users className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-base font-semibold text-slate-900">{t.noTenantsYet}</h3>
            <p className="text-sm text-slate-500">{t.noTenantsSub}</p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.addFirstTenant}</span>
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-3 px-4 text-left font-medium">{t.unitName}</th>
                  <th className="py-3 px-4 text-left font-medium">{t.tenantName}</th>
                  <th className="py-3 px-4 text-right font-medium">{t.baseRent}</th>
                  <th className="py-3 px-4 text-right font-medium">
                    {lang === 'bn' ? 'পানি/গ্যাস/সার্ভিস' : 'Utilities'}
                  </th>
                  <th className="py-3 px-4 text-right font-medium">
                    {lang === 'bn' ? 'মাসিক মোট' : 'Monthly Fixed'}
                  </th>
                  <th className="py-3 px-4 text-right font-medium">
                    {lang === 'bn' ? 'অবশিষ্ট অগ্রিম' : 'Advance Balance'}
                  </th>
                  <th className="py-3 px-4 text-left font-medium">{t.status}</th>
                  <th className="py-3 px-4 text-right font-medium">{t.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTenants.map((tenant) => {
                  const fixedUtilities =
                    tenant.waterBill + tenant.gasBill + tenant.serviceCharge;
                  const monthlyFixed = tenant.baseRent + fixedUtilities;
                  const advBal = tenant.advanceBalance ?? 0;
                  const advDed = tenant.monthlyAdvanceDeduction ?? 0;
                  return (
                    <tr key={tenant.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        {tenant.unitName}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{tenant.tenantName}</p>
                        {tenant.phone && (
                          <p className="text-xs text-slate-500 font-mono-tabular">
                            {tenant.phone}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-slate-900">
                        {formatMoney(tenant.baseRent, currencySymbol)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-slate-600">
                        {formatMoney(fixedUtilities, currencySymbol)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-slate-900">
                        {formatMoney(monthlyFixed, currencySymbol)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {advBal > 0 || advDed > 0 ? (
                          <div>
                            <p className="font-mono-tabular font-semibold text-emerald-700">
                              {formatMoney(advBal, currencySymbol)}
                            </p>
                            {advDed > 0 && (
                              <p className="text-xs text-slate-500 font-mono-tabular">
                                -{formatMoney(advDed, currencySymbol)}/{lang === 'bn' ? 'মাস' : 'mo'}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 font-mono-tabular">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {tenant.status === 'active' ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{t.active}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                            <XCircle className="w-3.5 h-3.5" />
                            <span>{t.vacated}</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {tenant.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => onCollectForTenant(tenant)}
                              className="px-2.5 py-1.5 text-xs font-medium bg-emerald-700 text-white rounded-md hover:bg-emerald-800 transition-colors cursor-pointer"
                            >
                              {lang === 'bn' ? 'ভাড়া নিন' : 'Collect'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEdit(tenant)}
                            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 cursor-pointer"
                            title={t.editTenant}
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          {confirmDeleteId === tenant.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={deletingId === tenant.id}
                                onClick={() => handleDelete(tenant.id)}
                                className="px-2 py-1 text-xs font-semibold bg-rose-600 text-white rounded hover:bg-rose-700 cursor-pointer"
                              >
                                {t.confirmDelete}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                              >
                                {t.cancel}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(tenant.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50 cursor-pointer"
                              title={t.delete}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="w-full max-w-xl bg-white border border-slate-200 rounded-xl overflow-hidden my-6">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingTenant ? t.editTenant : t.addTenant}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-900 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {t.unitName} *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.UNIT_NAME_MAX}
                    placeholder={lang === 'bn' ? 'যেমন: ফ্ল্যাট ৩এ' : 'e.g. Flat 3A'}
                    value={form.unitName}
                    onChange={(e) => setForm({ ...form, unitName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {t.tenantName} *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.TENANT_NAME_MAX}
                    value={form.tenantName}
                    onChange={(e) => setForm({ ...form, tenantName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {t.phone}
                  </label>
                  <input
                    type="text"
                    maxLength={SCHEMA_LIMITS.PHONE_MAX}
                    placeholder="017XXXXXXXX"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {t.nidOrId}
                  </label>
                  <input
                    type="text"
                    maxLength={SCHEMA_LIMITS.NID_MAX}
                    value={form.nidOrId}
                    onChange={(e) => setForm({ ...form, nidOrId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {t.baseRent} *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={form.baseRent}
                    onChange={(e) => setForm({ ...form, baseRent: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {t.waterBill}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={form.waterBill}
                    onChange={(e) => setForm({ ...form, waterBill: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {t.gasBill}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={form.gasBill}
                    onChange={(e) => setForm({ ...form, gasBill: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {t.serviceCharge}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={form.serviceCharge}
                    onChange={(e) => setForm({ ...form, serviceCharge: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
              </div>

              {/* Adjustable Advance Section */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                <div>
                  <p className="text-xs font-semibold text-slate-800">
                    {lang === 'bn'
                      ? 'মাসিক ভাড়া থেকে সমন্বয়যোগ্য অগ্রিম (ঐচ্ছিক)'
                      : 'Monthly Adjustable Advance Plan (Optional)'}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {lang === 'bn'
                      ? 'যেমন: ১৫,০০,০০০ টাকা অগ্রিম নিয়ে প্রতি মাসে ভাড়া থেকে ২০,০০০ টাকা করে কাটতে চাইলে এখানে লিখুন।'
                      : 'Example: If you took 15,00,000 advance and deduct 20,000 from rent every month, enter both below.'}
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      {t.advanceBalance}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={form.advanceBalance}
                      onChange={(e) => setForm({ ...form, advanceBalance: e.target.value })}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      {t.monthlyAdvanceDeduction}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={form.monthlyAdvanceDeduction}
                      onChange={(e) =>
                        setForm({ ...form, monthlyAdvanceDeduction: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                </div>

                {/* Optional Stepped Schedule */}
                <div className="pt-2 border-t border-slate-200 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-medium text-slate-700">
                        {lang === 'bn'
                          ? 'ধাপভিত্তিক সমন্বয় সূচি (যদি কয়েক মাস পর পর পরিমাণ বদলায়)'
                          : 'Stepped Schedule (if monthly deduction changes over time)'}
                      </p>
                      <p className="text-xs text-slate-500">
                        {lang === 'bn'
                          ? 'যেমন: প্রথম ৬ মাস ২০,০০০ · পরের ৬ মাস ৩০,০০০'
                          : 'e.g. Months 1-6: 20,000 · Months 7-12: 30,000'}
                      </p>
                    </div>
                    {form.advanceSchedule.length < 12 && (
                      <button
                        type="button"
                        onClick={() => {
                          const prev = form.advanceSchedule[form.advanceSchedule.length - 1];
                          const start = prev
                            ? addMonthsToYM(prev.toMonth, 1)
                            : getCurrentMonthStr();
                          const end = addMonthsToYM(start, 5);
                          setForm({
                            ...form,
                            advanceSchedule: [
                              ...form.advanceSchedule,
                              {
                                fromMonth: start,
                                toMonth: end,
                                amount: form.monthlyAdvanceDeduction || '0',
                              },
                            ],
                          });
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-white border border-slate-300 text-slate-800 rounded-md hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? 'নতুন ধাপ (+৬ মাস)' : 'Add Step (+6 mo)'}</span>
                      </button>
                    )}
                  </div>

                  {form.advanceSchedule.length > 0 && (
                    <div className="space-y-2">
                      {form.advanceSchedule.map((step, idx) => (
                        <div
                          key={idx}
                          className="grid grid-cols-12 gap-2 items-center bg-white p-2 border border-slate-200 rounded-lg"
                        >
                          <div className="col-span-4">
                            <label className="block text-[11px] text-slate-500 mb-0.5">
                              {lang === 'bn' ? 'শুরু' : 'From'}
                            </label>
                            <input
                              type="month"
                              value={step.fromMonth}
                              onChange={(e) => {
                                const next = [...form.advanceSchedule];
                                next[idx] = { ...next[idx], fromMonth: e.target.value };
                                setForm({ ...form, advanceSchedule: next });
                              }}
                              className="w-full px-2 py-1 text-xs font-mono-tabular border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-slate-900"
                            />
                          </div>
                          <div className="col-span-4">
                            <label className="block text-[11px] text-slate-500 mb-0.5">
                              {lang === 'bn' ? 'শেষ' : 'To'}
                            </label>
                            <input
                              type="month"
                              value={step.toMonth}
                              onChange={(e) => {
                                const next = [...form.advanceSchedule];
                                next[idx] = { ...next[idx], toMonth: e.target.value };
                                setForm({ ...form, advanceSchedule: next });
                              }}
                              className="w-full px-2 py-1 text-xs font-mono-tabular border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-slate-900"
                            />
                          </div>
                          <div className="col-span-3">
                            <label className="block text-[11px] text-slate-500 mb-0.5">
                              {lang === 'bn' ? 'মাসিক কাটবে' : 'Amount'}
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={step.amount}
                              onChange={(e) => {
                                const next = [...form.advanceSchedule];
                                next[idx] = { ...next[idx], amount: e.target.value };
                                setForm({ ...form, advanceSchedule: next });
                              }}
                              className="w-full px-2 py-1 text-xs font-mono-tabular border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-slate-900"
                            />
                          </div>
                          <div className="col-span-1 flex justify-end pt-4">
                            <button
                              type="button"
                              onClick={() => {
                                const next = form.advanceSchedule.filter((_, i) => i !== idx);
                                setForm({ ...form, advanceSchedule: next });
                              }}
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                              aria-label="Remove step"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {t.securityDeposit}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={form.securityDeposit}
                    onChange={(e) => setForm({ ...form, securityDeposit: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {t.moveInDate}
                  </label>
                  <input
                    type="date"
                    required
                    value={form.moveInDate}
                    onChange={(e) => setForm({ ...form, moveInDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {t.status}
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as TenantStatus })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                  >
                    <option value="active">{t.active}</option>
                    <option value="vacated">{t.vacated}</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? '...' : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
