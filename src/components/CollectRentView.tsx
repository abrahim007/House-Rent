import { useEffect, useMemo, useRef, useState } from 'react';
import { addDoc, collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import {
  Building2,
  Check,
  ChevronDown,
  FileCheck2,
  Plus,
  Users,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  LandlordProfile,
  Language,
  PaymentMethod,
  Receipt,
  ReceiptUnitLine,
  SCHEMA_LIMITS,
  Tenant,
  generateReceiptNo,
  getCurrentMonthStr,
  getScheduledAdvanceDeduction,
  getTodayStr,
  sanitizeNonNeg,
  sanitizeStr,
} from '../types';
import { UI_COPY, formatBillingMonth, formatMoney } from '../i18n';

interface CollectRentViewProps {
  ownerId: string;
  defaultDisplayName: string;
  profile: LandlordProfile | null;
  tenants: Tenant[];
  receipts: Receipt[];
  currencySymbol: string;
  lang: Language;
  preselectedTenantId: string | null;
  preselectedMonth: string | null;
  onGoToTenants: () => void;
  onReceiptIssued: (receipt: Receipt) => void;
}

export function CollectRentView({
  ownerId,
  defaultDisplayName,
  profile,
  tenants,
  receipts,
  currencySymbol,
  lang,
  preselectedTenantId,
  preselectedMonth,
  onGoToTenants,
  onReceiptIssued,
}: CollectRentViewProps) {
  const t = UI_COPY[lang];
  const activeTenants = useMemo(
    () => tenants.filter((item) => item.status === 'active'),
    [tenants]
  );

  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    if (preselectedTenantId) return [preselectedTenantId];
    if (activeTenants[0]?.id) return [activeTenants[0].id];
    if (tenants[0]?.id) return [tenants[0].id];
    return [];
  });

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Quick inline "Add Unit" form inside dropdown
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [qUnitName, setQUnitName] = useState('');
  const [qTenantName, setQTenantName] = useState('');
  const [qBaseRent, setQBaseRent] = useState('');
  const [qSaving, setQSaving] = useState(false);

  const [recipientName, setRecipientName] = useState<string>('');
  const [recipientTouched, setRecipientTouched] = useState(false);

  const [billingMonth, setBillingMonth] = useState<string>(
    preselectedMonth || getCurrentMonthStr()
  );
  const [paymentDate, setPaymentDate] = useState<string>(getTodayStr());

  const [baseRent, setBaseRent] = useState<string>('0');
  const [waterBill, setWaterBill] = useState<string>('0');
  const [gasBill, setGasBill] = useState<string>('0');
  const [electricityBill, setElectricityBill] = useState<string>('0');
  const [serviceCharge, setServiceCharge] = useState<string>('0');
  const [otherCharges, setOtherCharges] = useState<string>('0');
  const [previousDue, setPreviousDue] = useState<string>('0');
  const [discount, setDiscount] = useState<string>('0');
  const [advanceDeducted, setAdvanceDeducted] = useState<string>('0');
  const [advanceTouched, setAdvanceTouched] = useState(false);

  const [amountPaid, setAmountPaid] = useState<string>('0');
  const [amountTouched, setAmountTouched] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [transactionRef, setTransactionRef] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  // Close dropdown on outside click
  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    if (dropdownOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [dropdownOpen]);

  // Sync preselected tenant & month when triggered from Overview / Tenants
  useEffect(() => {
    if (preselectedTenantId) {
      setSelectedIds([preselectedTenantId]);
      setRecipientTouched(false);
      setAdvanceTouched(false);
      setAmountTouched(false);
    } else if (selectedIds.length === 0) {
      const fallback = activeTenants[0]?.id || tenants[0]?.id;
      if (fallback) setSelectedIds([fallback]);
    }
  }, [preselectedTenantId, activeTenants, tenants]);

  useEffect(() => {
    if (preselectedMonth) {
      setBillingMonth(preselectedMonth);
      setAdvanceTouched(false);
    }
  }, [preselectedMonth]);

  const selectedUnits = useMemo(
    () =>
      selectedIds
        .map((id) => tenants.find((item) => item.id === id))
        .filter((item): item is Tenant => Boolean(item)),
    [selectedIds, tenants]
  );

  // Sum base rent and fixed utilities whenever selectedUnits change
  const selectedIdsKey = selectedUnits.map((u) => u.id).join(',');
  useEffect(() => {
    if (selectedUnits.length === 0) return;

    const sumBase = selectedUnits.reduce((s, u) => s + u.baseRent, 0);
    const sumWater = selectedUnits.reduce((s, u) => s + u.waterBill, 0);
    const sumGas = selectedUnits.reduce((s, u) => s + u.gasBill, 0);
    const sumService = selectedUnits.reduce((s, u) => s + u.serviceCharge, 0);

    setBaseRent(String(sumBase));
    setWaterBill(String(sumWater));
    setGasBill(String(sumGas));
    setServiceCharge(String(sumService));
    setElectricityBill('0');
    setOtherCharges('0');
    setPreviousDue('0');
    setDiscount('0');
    setAmountTouched(false);

    if (!recipientTouched) {
      setRecipientName(selectedUnits[0].tenantName);
    }
  }, [selectedIdsKey]);

  // Resolve scheduled advance deduction whenever selectedUnits or billingMonth change
  const scheduleResolution = useMemo(() => {
    let totalSuggested = 0;
    let matchedRuleCount = 0;
    for (const u of selectedUnits) {
      const avail = sanitizeNonNeg(u.advanceBalance ?? 0);
      if (avail <= 0) continue;
      const { amount, matchedRule } = getScheduledAdvanceDeduction(u, billingMonth);
      if (matchedRule) matchedRuleCount += 1;
      totalSuggested += Math.min(avail, amount);
    }
    return {
      totalSuggested: sanitizeNonNeg(totalSuggested),
      hasMatchedRule: matchedRuleCount > 0,
    };
  }, [selectedUnits, billingMonth]);

  useEffect(() => {
    if (!advanceTouched) {
      setAdvanceDeducted(String(scheduleResolution.totalSuggested));
    }
  }, [scheduleResolution.totalSuggested, advanceTouched]);

  const tenantUnpaidBalance = useMemo(() => {
    if (selectedUnits.length === 0) return 0;
    const idSet = new Set(selectedUnits.map((u) => u.id));
    return receipts
      .filter((r) => {
        if (r.status !== 'partial') return false;
        const rIds = r.tenantIds && r.tenantIds.length > 0 ? r.tenantIds : [r.tenantId];
        return rIds.some((id) => idSet.has(id));
      })
      .reduce((sum, r) => sum + r.balanceDue, 0);
  }, [receipts, selectedUnits]);

  const currentAdvanceBalance = useMemo(
    () =>
      sanitizeNonNeg(
        selectedUnits.reduce((sum, u) => sum + sanitizeNonNeg(u.advanceBalance ?? 0), 0)
      ),
    [selectedUnits]
  );

  const grossAfterDiscount = useMemo(() => {
    const gross =
      sanitizeNonNeg(baseRent) +
      sanitizeNonNeg(waterBill) +
      sanitizeNonNeg(gasBill) +
      sanitizeNonNeg(electricityBill) +
      sanitizeNonNeg(serviceCharge) +
      sanitizeNonNeg(otherCharges) +
      sanitizeNonNeg(previousDue);
    const disc = sanitizeNonNeg(discount);
    return Math.max(0, sanitizeNonNeg(gross - disc));
  }, [
    baseRent,
    waterBill,
    gasBill,
    electricityBill,
    serviceCharge,
    otherCharges,
    previousDue,
    discount,
  ]);

  const deductedNum = Math.min(
    sanitizeNonNeg(advanceDeducted),
    currentAdvanceBalance,
    grossAfterDiscount
  );
  const advanceBalanceAfter = Math.max(
    0,
    sanitizeNonNeg(currentAdvanceBalance - deductedNum)
  );
  const totalPayable = Math.max(
    0,
    sanitizeNonNeg(grossAfterDiscount - deductedNum)
  );

  useEffect(() => {
    if (!amountTouched) {
      setAmountPaid(String(totalPayable));
    }
  }, [totalPayable, amountTouched]);

  const paidNum = sanitizeNonNeg(amountPaid);
  const balanceDue = Math.max(0, sanitizeNonNeg(totalPayable - paidNum));
  const computedStatus = balanceDue <= 0 ? 'paid' : 'partial';

  function toggleUnitSelection(id: string) {
    if (selectedIds.includes(id)) {
      if (selectedIds.length <= 1) return;
      setSelectedIds(selectedIds.filter((item) => item !== id));
    } else {
      if (selectedIds.length >= 20) return;
      setSelectedIds([...selectedIds, id]);
    }
    setAdvanceTouched(false);
  }

  async function handleQuickAddUnit(e: React.FormEvent) {
    e.preventDefault();
    const unitName = sanitizeStr(qUnitName, SCHEMA_LIMITS.UNIT_NAME_MAX);
    const tenantName = sanitizeStr(
      qTenantName || recipientName || selectedUnits[0]?.tenantName || '',
      SCHEMA_LIMITS.TENANT_NAME_MAX
    );
    if (!unitName || !tenantName) return;

    setQSaving(true);
    try {
      const docRef = await addDoc(collection(db, 'tenants'), {
        ownerId,
        unitName,
        tenantName,
        phone: sanitizeStr(selectedUnits[0]?.phone || '', SCHEMA_LIMITS.PHONE_MAX),
        nidOrId: '',
        baseRent: sanitizeNonNeg(qBaseRent),
        waterBill: 0,
        gasBill: 0,
        serviceCharge: 0,
        securityDeposit: 0,
        advanceBalance: 0,
        monthlyAdvanceDeduction: 0,
        advanceSchedule: [],
        moveInDate: getTodayStr(),
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSelectedIds((prev) =>
        prev.includes(docRef.id) ? prev : [...prev, docRef.id]
      );
      setQUnitName('');
      setQTenantName('');
      setQBaseRent('');
      setQuickAddOpen(false);
      setAdvanceTouched(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'tenants');
    } finally {
      setQSaving(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (selectedUnits.length === 0) return;

    const cleanBillingMonth = /^\d{4}-\d{2}$/.test(billingMonth)
      ? billingMonth
      : getCurrentMonthStr();
    const cleanPaymentDate = /^\d{4}-\d{2}-\d{2}$/.test(paymentDate)
      ? paymentDate
      : getTodayStr();
    const receiptNo = sanitizeStr(
      generateReceiptNo(cleanBillingMonth),
      SCHEMA_LIMITS.RECEIPT_NO_MAX
    );

    const houseName = sanitizeStr(
      profile?.houseName || (lang === 'bn' ? 'আমার বাড়ি' : 'My Residence'),
      SCHEMA_LIMITS.HOUSE_NAME_MAX
    );
    const landlordName = sanitizeStr(
      profile?.landlordName ||
        defaultDisplayName ||
        (lang === 'bn' ? 'বাড়ির মালিক' : 'Landlord'),
      SCHEMA_LIMITS.LANDLORD_NAME_MAX
    );
    const landlordPhone = sanitizeStr(profile?.phone || '', SCHEMA_LIMITS.PHONE_MAX);
    const houseAddress = sanitizeStr(profile?.address || '', SCHEMA_LIMITS.ADDRESS_MAX);
    const finalNotes = sanitizeStr(
      notes || profile?.receiptNote || '',
      SCHEMA_LIMITS.NOTES_MAX
    );

    const primaryUnit = selectedUnits[0];
    const combinedUnitName = sanitizeStr(
      selectedUnits.map((u) => u.unitName).join(', '),
      SCHEMA_LIMITS.RECEIPT_UNIT_NAME_MAX
    );
    const finalTenantName = sanitizeStr(
      recipientName || primaryUnit.tenantName,
      SCHEMA_LIMITS.RECEIPT_TENANT_NAME_MAX
    );

    // Allocate deductedNum across selected units with available advanceBalance
    let remainingToDeduct = deductedNum;
    const perUnitAllocated = new Map<string, number>();
    for (const u of selectedUnits) {
      const avail = sanitizeNonNeg(u.advanceBalance ?? 0);
      if (avail <= 0 || remainingToDeduct <= 0) {
        perUnitAllocated.set(u.id, 0);
        continue;
      }
      const { amount: scheduled } = getScheduledAdvanceDeduction(u, cleanBillingMonth);
      const take = Math.min(avail, scheduled > 0 ? scheduled : avail, remainingToDeduct);
      perUnitAllocated.set(u.id, sanitizeNonNeg(take));
      remainingToDeduct = sanitizeNonNeg(remainingToDeduct - take);
    }
    if (remainingToDeduct > 0) {
      for (const u of selectedUnits) {
        if (remainingToDeduct <= 0) break;
        const avail = sanitizeNonNeg(u.advanceBalance ?? 0);
        const already = perUnitAllocated.get(u.id) ?? 0;
        const spare = sanitizeNonNeg(avail - already);
        if (spare > 0) {
          const extra = Math.min(spare, remainingToDeduct);
          perUnitAllocated.set(u.id, sanitizeNonNeg(already + extra));
          remainingToDeduct = sanitizeNonNeg(remainingToDeduct - extra);
        }
      }
    }

    const unitBreakdown: ReceiptUnitLine[] = selectedUnits.map((u) => {
      const avail = sanitizeNonNeg(u.advanceBalance ?? 0);
      const unitDed = perUnitAllocated.get(u.id) ?? 0;
      const unitAfter = Math.max(0, sanitizeNonNeg(avail - unitDed));
      return {
        tenantId: u.id,
        unitName: sanitizeStr(u.unitName, SCHEMA_LIMITS.UNIT_NAME_MAX),
        tenantName: sanitizeStr(u.tenantName, SCHEMA_LIMITS.TENANT_NAME_MAX),
        baseRent: u.baseRent,
        waterBill: u.waterBill,
        gasBill: u.gasBill,
        serviceCharge: u.serviceCharge,
        advanceDeducted: unitDed,
        advanceBalanceAfter: unitAfter,
      };
    });

    const payload = {
      ownerId,
      tenantId: primaryUnit.id,
      tenantIds: selectedUnits.map((u) => u.id),
      unitBreakdown,
      receiptNo,
      unitName: combinedUnitName,
      tenantName: finalTenantName,
      tenantPhone: sanitizeStr(primaryUnit.phone, SCHEMA_LIMITS.PHONE_MAX),
      houseName,
      landlordName,
      landlordPhone,
      houseAddress,
      billingMonth: cleanBillingMonth,
      paymentDate: cleanPaymentDate,
      baseRent: sanitizeNonNeg(baseRent),
      waterBill: sanitizeNonNeg(waterBill),
      gasBill: sanitizeNonNeg(gasBill),
      electricityBill: sanitizeNonNeg(electricityBill),
      serviceCharge: sanitizeNonNeg(serviceCharge),
      otherCharges: sanitizeNonNeg(otherCharges),
      previousDue: sanitizeNonNeg(previousDue),
      discount: sanitizeNonNeg(discount),
      advanceDeducted: deductedNum,
      advanceBalanceAfter,
      totalPayable,
      amountPaid: paidNum,
      balanceDue,
      paymentMethod,
      transactionRef: sanitizeStr(transactionRef, SCHEMA_LIMITS.TX_REF_MAX),
      notes: finalNotes,
      status: computedStatus as 'paid' | 'partial',
    };

    setSubmitting(true);
    try {
      const batch = writeBatch(db);
      const newReceiptRef = doc(collection(db, 'receipts'));
      batch.set(newReceiptRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const line of unitBreakdown) {
        if (line.advanceDeducted > 0) {
          batch.update(doc(db, 'tenants', line.tenantId), {
            advanceBalance: line.advanceBalanceAfter,
            updatedAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();
      onReceiptIssued({
        id: newReceiptRef.id,
        ...payload,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'receipts');
    } finally {
      setSubmitting(false);
    }
  }

  if (tenants.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
        <Users className="w-8 h-8 text-slate-400 mx-auto" />
        <div className="space-y-1 max-w-md mx-auto">
          <h3 className="text-base font-semibold text-slate-900">{t.noTenantsYet}</h3>
          <p className="text-sm text-slate-500">{t.noTenantsSub}</p>
        </div>
        <button
          type="button"
          onClick={onGoToTenants}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{t.addFirstTenant}</span>
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
    >
      {/* Left Form Column */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        {/* Multi-Unit Selection Dropdown Box */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-xs font-semibold text-slate-800">
              {t.selectTenant} *
            </label>
            <button
              type="button"
              onClick={() => setQuickAddOpen((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {lang === 'bn' ? 'নতুন ইউনিট তৈরি করে যোগ করুন' : 'Quick Add New Unit'}
              </span>
            </button>
          </div>

          {/* Always-visible Multi-Select Dropdown Trigger */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setDropdownOpen((o) => !o)}
              className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 cursor-pointer text-left"
            >
              <span className="truncate font-medium text-slate-900">
                {selectedUnits.length === 0
                  ? t.addUnitToReceipt
                  : lang === 'bn'
                  ? `${selectedUnits.length}টি ইউনিট নির্বাচিত: ${selectedUnits
                      .map((u) => u.unitName)
                      .join(', ')}`
                  : `${selectedUnits.length} unit(s) selected: ${selectedUnits
                      .map((u) => u.unitName)
                      .join(', ')}`}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                  dropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {dropdownOpen && (
              <div className="absolute left-0 right-0 mt-1.5 z-30 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
                <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs text-slate-500">
                  <span>
                    {lang === 'bn'
                      ? 'একাধিক ইউনিটে টিক দিন (একই রসিদের জন্য)'
                      : 'Check multiple units to combine into 1 receipt'}
                  </span>
                  <span>
                    {selectedUnits.length}/{tenants.length}
                  </span>
                </div>

                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                  {tenants.map((item) => {
                    const checked = selectedIds.includes(item.id);
                    const fixed =
                      item.baseRent +
                      item.waterBill +
                      item.gasBill +
                      item.serviceCharge;
                    const adv = sanitizeNonNeg(item.advanceBalance ?? 0);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleUnitSelection(item.id)}
                        className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left text-sm transition-colors cursor-pointer ${
                          checked ? 'bg-emerald-50/60' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                              checked
                                ? 'bg-emerald-700 border-emerald-700 text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {checked && <Check className="w-3 h-3" />}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">
                              {item.unitName}{' '}
                              <span className="font-normal text-slate-600">
                                — {item.tenantName}
                              </span>
                            </p>
                            {adv > 0 && (
                              <p className="text-xs text-emerald-700 font-mono-tabular">
                                {lang === 'bn' ? 'অগ্রিম:' : 'Advance:'}{' '}
                                {formatMoney(adv, currencySymbol)}
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="text-xs font-mono-tabular font-medium text-slate-700 shrink-0">
                          {formatMoney(fixed, currencySymbol)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="px-3.5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDropdownOpen(false);
                      setQuickAddOpen(true);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'bn' ? 'নতুন ইউনিট যোগ করুন' : 'Create New Unit'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDropdownOpen(false)}
                    className="px-3 py-1 text-xs font-semibold bg-slate-900 text-white rounded-md hover:bg-slate-800 cursor-pointer"
                  >
                    {lang === 'bn' ? 'সম্পন্ন' : 'Done'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Quick Inline Add New Unit Box */}
          {quickAddOpen && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-800">
                  {lang === 'bn'
                    ? 'নতুন ফ্ল্যাট / ইউনিট যোগ করে রসিদে যুক্ত করুন'
                    : 'Create & Add New Unit to This Receipt'}
                </p>
                <button
                  type="button"
                  onClick={() => setQuickAddOpen(false)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  placeholder={lang === 'bn' ? 'ইউনিট (যেমন: ফ্ল্যাট ২বি)' : 'Unit (e.g. Flat 2B)'}
                  maxLength={SCHEMA_LIMITS.UNIT_NAME_MAX}
                  value={qUnitName}
                  onChange={(e) => setQUnitName(e.target.value)}
                  className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                <input
                  type="text"
                  placeholder={
                    selectedUnits[0]?.tenantName ||
                    (lang === 'bn' ? 'ভাড়াটিয়া / কোম্পানির নাম' : 'Tenant / Company Name')
                  }
                  maxLength={SCHEMA_LIMITS.TENANT_NAME_MAX}
                  value={qTenantName}
                  onChange={(e) => setQTenantName(e.target.value)}
                  className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                <input
                  type="number"
                  min="0"
                  step="any"
                  placeholder={lang === 'bn' ? 'মাসিক ভাড়া (৳)' : 'Monthly Rent'}
                  value={qBaseRent}
                  onChange={(e) => setQBaseRent(e.target.value)}
                  className="px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setQuickAddOpen(false)}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="button"
                  disabled={qSaving || !qUnitName.trim()}
                  onClick={handleQuickAddUnit}
                  className="px-3.5 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                >
                  {qSaving ? '...' : lang === 'bn' ? 'সেভ ও যুক্ত করুন' : 'Save & Add'}
                </button>
              </div>
            </div>
          )}

          {/* Selected Units Summary List */}
          <div className="space-y-2">
            {selectedUnits.map((unit) => {
              const unitTotal =
                unit.baseRent + unit.waterBill + unit.gasBill + unit.serviceCharge;
              const unitAdv = sanitizeNonNeg(unit.advanceBalance ?? 0);
              return (
                <div
                  key={unit.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Building2 className="w-4 h-4 text-slate-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">
                        {unit.unitName}{' '}
                        <span className="font-normal text-slate-600">
                          · {unit.tenantName}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500 font-mono-tabular">
                        {lang === 'bn' ? 'নির্ধারিত:' : 'Fixed:'}{' '}
                        {formatMoney(unitTotal, currencySymbol)}
                        {unitAdv > 0
                          ? ` · ${lang === 'bn' ? 'অগ্রিম:' : 'Adv:'} ${formatMoney(
                              unitAdv,
                              currencySymbol
                            )}`
                          : ''}
                      </p>
                    </div>
                  </div>
                  {selectedUnits.length > 1 && (
                    <button
                      type="button"
                      onClick={() => toggleUnitSelection(unit.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer shrink-0"
                      aria-label={`Remove ${unit.unitName}`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.recipientOrCompany} *
              </label>
              <input
                type="text"
                required
                maxLength={SCHEMA_LIMITS.RECEIPT_TENANT_NAME_MAX}
                value={recipientName}
                onChange={(e) => {
                  setRecipientTouched(true);
                  setRecipientName(e.target.value);
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.billingMonth} *
              </label>
              <input
                type="month"
                required
                value={billingMonth}
                onChange={(e) => {
                  setBillingMonth(e.target.value);
                  setAdvanceTouched(false);
                }}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.paymentDate} *
              </label>
              <input
                type="date"
                required
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
          </div>
        </div>

        {/* Rent & Utility Charges */}
        <div className="border-t border-slate-200 pt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              {lang === 'bn' ? 'ভাড়া ও বিলের বিবরণ' : 'Rent & Utility Breakdown'}
            </h3>
            {tenantUnpaidBalance > 0 && (
              <button
                type="button"
                onClick={() => setPreviousDue(String(tenantUnpaidBalance))}
                className="text-xs font-medium text-amber-700 hover:text-amber-800 underline cursor-pointer"
              >
                {lang === 'bn'
                  ? `পূর্বের বকেয়া যুক্ত করুন (${formatMoney(tenantUnpaidBalance, currencySymbol)})`
                  : `Add unpaid balance (${formatMoney(tenantUnpaidBalance, currencySymbol)})`}
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.baseRent}
              </label>
              <input
                type="number"
                min="0"
                step="any"
                required
                value={baseRent}
                onChange={(e) => setBaseRent(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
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
                value={waterBill}
                onChange={(e) => setWaterBill(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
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
                value={gasBill}
                onChange={(e) => setGasBill(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.electricityBill}
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={electricityBill}
                onChange={(e) => setElectricityBill(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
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
                value={serviceCharge}
                onChange={(e) => setServiceCharge(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.otherCharges}
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={otherCharges}
                onChange={(e) => setOtherCharges(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.previousDue}
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={previousDue}
                onChange={(e) => setPreviousDue(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.discount}
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
          </div>

          {currentAdvanceBalance > 0 && (
            <div className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-lg space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                <div>
                  <p className="text-xs font-medium text-emerald-800">{t.advanceBalance}</p>
                  <p className="text-base font-bold font-mono-tabular text-emerald-900 mt-0.5">
                    {formatMoney(currentAdvanceBalance, currencySymbol)}
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-emerald-800 mb-1">
                    {t.advanceDeducted}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max={Math.min(currentAdvanceBalance, grossAfterDiscount)}
                    step="any"
                    value={advanceDeducted}
                    onChange={(e) => {
                      setAdvanceTouched(true);
                      setAdvanceDeducted(e.target.value);
                    }}
                    className="w-full px-3 py-1.5 text-sm font-semibold font-mono-tabular bg-white border border-emerald-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700"
                  />
                </div>
                <div className="sm:text-right">
                  <p className="text-xs font-medium text-emerald-800">
                    {t.advanceBalanceAfter}
                  </p>
                  <p className="text-base font-bold font-mono-tabular text-emerald-900 mt-0.5">
                    {formatMoney(advanceBalanceAfter, currencySymbol)}
                  </p>
                </div>
              </div>
              {scheduleResolution.hasMatchedRule && (
                <p className="text-xs text-emerald-700">
                  {lang === 'bn'
                    ? `${formatBillingMonth(billingMonth, lang)}-এর নির্ধারিত ধাপ অনুযায়ী সমন্বয়ের পরিমাণ স্বয়ংক্রিয়ভাবে বসানো হয়েছে (প্রয়োজনে পরিবর্তন করতে পারবেন)।`
                    : `Auto-filled from your stepped advance schedule for ${formatBillingMonth(
                        billingMonth,
                        lang
                      )} (editable above).`}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Payment Details */}
        <div className="border-t border-slate-200 pt-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">
            {lang === 'bn' ? 'জমা ও পরিশোধের তথ্য' : 'Payment Details'}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.amountPaid} *
              </label>
              <input
                type="number"
                min="0"
                step="any"
                required
                value={amountPaid}
                onChange={(e) => {
                  setAmountTouched(true);
                  setAmountPaid(e.target.value);
                }}
                className="w-full px-3 py-2 text-sm font-bold font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.paymentMethod}
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                <option value="cash">{lang === 'bn' ? 'নগদ (Cash)' : 'Cash'}</option>
                <option value="bkash">{lang === 'bn' ? 'বিকাশ (bKash)' : 'bKash'}</option>
                <option value="nagad">{lang === 'bn' ? 'নগদ (Nagad)' : 'Nagad'}</option>
                <option value="bank">{lang === 'bn' ? 'ব্যাংক ট্রান্সফার' : 'Bank Transfer'}</option>
                <option value="other">{lang === 'bn' ? 'অন্যান্য' : 'Other'}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t.transactionRef}
              </label>
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.TX_REF_MAX}
                placeholder="TrxID..."
                value={transactionRef}
                onChange={(e) => setTransactionRef(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.notes}
            </label>
            <input
              type="text"
              maxLength={SCHEMA_LIMITS.NOTES_MAX}
              placeholder={profile?.receiptNote || ''}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
        </div>
      </div>

      {/* Right Summary & Submit Column */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5 lg:sticky lg:top-6">
        <div className="pb-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">
              {lang === 'bn' ? 'রসিদ সারসংক্ষেপ' : 'Receipt Summary'}
            </p>
            <h3 className="text-lg font-bold text-slate-900 mt-0.5">
              {selectedUnits.length > 0
                ? `${selectedUnits.map((u) => u.unitName).join(', ')} · ${
                    recipientName || selectedUnits[0].tenantName
                  }`
                : '—'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {formatBillingMonth(billingMonth, lang)}
              {selectedUnits.length > 1
                ? ` · ${selectedUnits.length} ${lang === 'bn' ? 'ইউনিট' : 'Units'}`
                : ''}
            </p>
          </div>
        </div>

        <div className="space-y-2 text-sm">
          <div className="flex justify-between text-slate-600">
            <span>{t.baseRent}</span>
            <span className="font-mono-tabular text-slate-900">
              {formatMoney(sanitizeNonNeg(baseRent), currencySymbol)}
            </span>
          </div>
          {sanitizeNonNeg(waterBill) > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>{t.waterBill}</span>
              <span className="font-mono-tabular text-slate-900">
                {formatMoney(sanitizeNonNeg(waterBill), currencySymbol)}
              </span>
            </div>
          )}
          {sanitizeNonNeg(gasBill) > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>{t.gasBill}</span>
              <span className="font-mono-tabular text-slate-900">
                {formatMoney(sanitizeNonNeg(gasBill), currencySymbol)}
              </span>
            </div>
          )}
          {sanitizeNonNeg(electricityBill) > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>{t.electricityBill}</span>
              <span className="font-mono-tabular text-slate-900">
                {formatMoney(sanitizeNonNeg(electricityBill), currencySymbol)}
              </span>
            </div>
          )}
          {sanitizeNonNeg(serviceCharge) > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>{t.serviceCharge}</span>
              <span className="font-mono-tabular text-slate-900">
                {formatMoney(sanitizeNonNeg(serviceCharge), currencySymbol)}
              </span>
            </div>
          )}
          {sanitizeNonNeg(otherCharges) > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>{t.otherCharges}</span>
              <span className="font-mono-tabular text-slate-900">
                {formatMoney(sanitizeNonNeg(otherCharges), currencySymbol)}
              </span>
            </div>
          )}
          {sanitizeNonNeg(previousDue) > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>{t.previousDue}</span>
              <span className="font-mono-tabular text-slate-900">
                {formatMoney(sanitizeNonNeg(previousDue), currencySymbol)}
              </span>
            </div>
          )}
          {sanitizeNonNeg(discount) > 0 && (
            <div className="flex justify-between text-slate-600">
              <span>{t.discount}</span>
              <span className="font-mono-tabular text-rose-700">
                -{formatMoney(sanitizeNonNeg(discount), currencySymbol)}
              </span>
            </div>
          )}
          {deductedNum > 0 && (
            <div className="flex justify-between text-emerald-700 font-medium">
              <span>{t.advanceDeducted}</span>
              <span className="font-mono-tabular">
                -{formatMoney(deductedNum, currencySymbol)}
              </span>
            </div>
          )}
        </div>

        <div className="border-t border-slate-200 pt-4 space-y-2">
          <div className="flex justify-between text-sm text-slate-700">
            <span>{t.totalPayable}</span>
            <span className="font-semibold font-mono-tabular text-slate-900">
              {formatMoney(totalPayable, currencySymbol)}
            </span>
          </div>
          <div className="flex justify-between items-center text-base font-bold text-slate-900">
            <span>{t.amountPaid}</span>
            <span className="font-mono-tabular text-emerald-700 text-xl">
              {formatMoney(paidNum, currencySymbol)}
            </span>
          </div>
          {balanceDue > 0 && (
            <div className="flex justify-between text-sm font-semibold text-amber-700">
              <span>{t.balanceDue}</span>
              <span className="font-mono-tabular">
                {formatMoney(balanceDue, currencySymbol)}
              </span>
            </div>
          )}
          {currentAdvanceBalance > 0 && (
            <div className="pt-2 border-t border-slate-100 flex justify-between text-xs text-slate-600">
              <span>{t.advanceBalanceAfter}</span>
              <span className="font-mono-tabular font-semibold text-slate-900">
                {formatMoney(advanceBalanceAfter, currencySymbol)}
              </span>
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting || selectedUnits.length === 0}
          className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-emerald-700 text-white text-sm font-semibold rounded-lg hover:bg-emerald-800 disabled:opacity-60 transition-colors cursor-pointer"
        >
          <FileCheck2 className="w-4 h-4" />
          <span>{submitting ? '...' : t.issueReceipt}</span>
        </button>
      </div>
    </form>
  );
}
