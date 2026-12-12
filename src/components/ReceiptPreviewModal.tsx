import { useState } from 'react';
import { doc, runTransaction, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Ban, Check, Copy, Printer, Wallet, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  Language,
  PaymentMethod,
  Receipt,
  SCHEMA_LIMITS,
  getTodayStr,
  sanitizeNonNeg,
  sanitizeStr,
} from '../types';
import { UI_COPY, buildShareableReceiptText, formatMoney } from '../i18n';
import { PrintableReceipt } from './PrintableReceipt';

interface ReceiptPreviewModalProps {
  receipt: Receipt;
  currencySymbol: string;
  uiLang: Language;
  onClose: () => void;
}

export function ReceiptPreviewModal({
  receipt,
  currencySymbol,
  uiLang,
  onClose,
}: ReceiptPreviewModalProps) {
  const t = UI_COPY[uiLang];
  const [receiptLang, setReceiptLang] = useState<Language>(uiLang);
  const [dualCopy, setDualCopy] = useState(false);
  const [copied, setCopied] = useState(false);

  // Settle due inline state
  const [settling, setSettling] = useState(false);
  const [extraAmount, setExtraAmount] = useState<string>(String(receipt.balanceDue));
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>(receipt.paymentMethod);
  const [settleRef, setSettleRef] = useState<string>(receipt.transactionRef);
  const [savingSettle, setSavingSettle] = useState(false);

  // Void confirmation inline state
  const [confirmVoid, setConfirmVoid] = useState(false);
  const [savingVoid, setSavingVoid] = useState(false);

  const rt = UI_COPY[receiptLang];

  async function handleCopyText() {
    const text = buildShareableReceiptText(receipt, currencySymbol, receiptLang);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback ignored
    }
  }

  function handlePrint() {
    window.print();
  }

  async function handleSettleBalance(e: React.FormEvent) {
    e.preventDefault();
    const added = sanitizeNonNeg(extraAmount);
    if (added <= 0) return;
    setSavingSettle(true);
    try {
      const newPaid = Math.min(receipt.totalPayable, sanitizeNonNeg(receipt.amountPaid + added));
      const newBalance = Math.max(0, sanitizeNonNeg(receipt.totalPayable - newPaid));
      const newStatus = newBalance <= 0 ? 'paid' : 'partial';
      const ref = doc(db, 'receipts', receipt.id);
      await updateDoc(ref, {
        amountPaid: newPaid,
        balanceDue: newBalance,
        paymentMethod: settleMethod,
        transactionRef: sanitizeStr(settleRef, SCHEMA_LIMITS.TX_REF_MAX),
        paymentDate: getTodayStr(),
        notes: sanitizeStr(receipt.notes, SCHEMA_LIMITS.NOTES_MAX),
        status: newStatus,
        updatedAt: serverTimestamp(),
      });
      setSettling(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `receipts/${receipt.id}`);
    } finally {
      setSavingSettle(false);
    }
  }

  async function handleVoidReceipt() {
    setSavingVoid(true);
    try {
      const receiptRef = doc(db, 'receipts', receipt.id);
      const unitRefunds =
        receipt.unitBreakdown && receipt.unitBreakdown.length > 0
          ? receipt.unitBreakdown
              .map((u) => ({
                tenantId: u.tenantId,
                amount: sanitizeNonNeg(u.advanceDeducted),
              }))
              .filter((u) => u.amount > 0)
          : sanitizeNonNeg(receipt.advanceDeducted ?? 0) > 0
          ? [
              {
                tenantId: receipt.tenantId,
                amount: sanitizeNonNeg(receipt.advanceDeducted ?? 0),
              },
            ]
          : [];

      if (unitRefunds.length > 0) {
        await runTransaction(db, async (tx) => {
          const tenantSnaps = await Promise.all(
            unitRefunds.map((item) => tx.get(doc(db, 'tenants', item.tenantId)))
          );
          tx.update(receiptRef, {
            status: 'void',
            notes: sanitizeStr(
              receipt.notes ? `${receipt.notes} (Voided)` : 'Voided by landlord',
              SCHEMA_LIMITS.NOTES_MAX
            ),
            updatedAt: serverTimestamp(),
          });
          unitRefunds.forEach((item, idx) => {
            const snap = tenantSnaps[idx];
            if (snap && snap.exists()) {
              const currentAdv = sanitizeNonNeg(snap.data().advanceBalance ?? 0);
              tx.update(doc(db, 'tenants', item.tenantId), {
                advanceBalance: sanitizeNonNeg(currentAdv + item.amount),
                updatedAt: serverTimestamp(),
              });
            }
          });
        });
      } else {
        await updateDoc(receiptRef, {
          status: 'void',
          notes: sanitizeStr(
            receipt.notes ? `${receipt.notes} (Voided)` : 'Voided by landlord',
            SCHEMA_LIMITS.NOTES_MAX
          ),
          updatedAt: serverTimestamp(),
        });
      }
      setConfirmVoid(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `receipts/${receipt.id}`);
    } finally {
      setSavingVoid(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:p-6 print:static print:bg-white print:p-0">
      <div className="w-full max-w-3xl bg-white border border-slate-200 rounded-xl overflow-hidden my-4 print:border-none print:rounded-none print:my-0 print:max-w-none print-only-container">
        {/* Toolbar (Hidden in print) */}
        <div className="no-print px-5 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => setReceiptLang('bn')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  receiptLang === 'bn' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                বাংলা
              </button>
              <button
                type="button"
                onClick={() => setReceiptLang('en')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  receiptLang === 'en' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                English
              </button>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => setDualCopy(false)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  !dualCopy ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {t.singleCopy}
              </button>
              <button
                type="button"
                onClick={() => setDualCopy(true)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  dualCopy ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {t.dualCopy}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyText}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? t.copiedText : t.copyText}</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t.printReceipt}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer"
              aria-label={t.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Receipt Body */}
        <div className="p-5 sm:p-6 space-y-6 print:p-0 print:space-y-5">
          {dualCopy ? (
            <>
              <PrintableReceipt
                receipt={receipt}
                currencySymbol={currencySymbol}
                receiptLang={receiptLang}
                copyLabel={rt.tenantCopyBadge}
              />
              <div className="border-t border-dashed border-slate-400 my-2" />
              <PrintableReceipt
                receipt={receipt}
                currencySymbol={currencySymbol}
                receiptLang={receiptLang}
                copyLabel={rt.landlordCopyBadge}
              />
            </>
          ) : (
            <PrintableReceipt
              receipt={receipt}
              currencySymbol={currencySymbol}
              receiptLang={receiptLang}
            />
          )}
        </div>

        {/* Footer Actions for Partial Settlement / Void (Hidden in print) */}
        {receipt.status !== 'void' && (
          <div className="no-print px-5 py-4 bg-slate-50 border-t border-slate-200 space-y-3">
            {settling && receipt.status === 'partial' && (
              <form
                onSubmit={handleSettleBalance}
                className="p-4 bg-white border border-slate-200 rounded-lg grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
              >
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {t.amountPaid} ({formatMoney(receipt.balanceDue, currencySymbol)} {t.balanceDue})
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={receipt.balanceDue}
                    step="any"
                    required
                    value={extraAmount}
                    onChange={(e) => setExtraAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {t.paymentMethod}
                  </label>
                  <select
                    value={settleMethod}
                    onChange={(e) => setSettleMethod(e.target.value as PaymentMethod)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                  >
                    <option value="cash">Cash / নগদ</option>
                    <option value="bkash">bKash</option>
                    <option value="nagad">Nagad</option>
                    <option value="bank">Bank Transfer</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {t.transactionRef}
                  </label>
                  <input
                    type="text"
                    maxLength={SCHEMA_LIMITS.TX_REF_MAX}
                    value={settleRef}
                    onChange={(e) => setSettleRef(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingSettle}
                    className="flex-1 px-3 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    {t.save}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettling(false)}
                    className="px-3 py-2 text-xs font-medium border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
                  >
                    {t.cancel}
                  </button>
                </div>
              </form>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {receipt.status === 'partial' && !settling && (
                  <button
                    type="button"
                    onClick={() => {
                      setExtraAmount(String(receipt.balanceDue));
                      setSettling(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 transition-colors cursor-pointer"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    <span>{t.settleDue}</span>
                  </button>
                )}
              </div>

              <div>
                {confirmVoid ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={savingVoid}
                      onClick={handleVoidReceipt}
                      className="px-3 py-1.5 text-xs font-semibold bg-rose-600 text-white rounded-lg hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
                    >
                      {t.confirmVoid}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmVoid(false)}
                      className="px-3 py-1.5 text-xs font-medium border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
                    >
                      {t.cancel}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmVoid(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>{t.voidReceipt}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
