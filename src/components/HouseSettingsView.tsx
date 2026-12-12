import { useEffect, useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { CheckCircle2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  LandlordProfile,
  Language,
  SCHEMA_LIMITS,
  sanitizeStr,
} from '../types';
import { UI_COPY } from '../i18n';

interface HouseSettingsViewProps {
  ownerId: string;
  profile: LandlordProfile | null;
  defaultDisplayName: string;
  lang: Language;
}

export function HouseSettingsView({
  ownerId,
  profile,
  defaultDisplayName,
  lang,
}: HouseSettingsViewProps) {
  const t = UI_COPY[lang];
  const [houseName, setHouseName] = useState(profile?.houseName || '');
  const [landlordName, setLandlordName] = useState(
    profile?.landlordName || defaultDisplayName || ''
  );
  const [phone, setPhone] = useState(profile?.phone || '');
  const [address, setAddress] = useState(profile?.address || '');
  const [currencySymbol, setCurrencySymbol] = useState(profile?.currencySymbol || '৳');
  const [receiptNote, setReceiptNote] = useState(profile?.receiptNote || '');
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    if (profile) {
      setHouseName(profile.houseName);
      setLandlordName(profile.landlordName);
      setPhone(profile.phone);
      setAddress(profile.address);
      setCurrencySymbol(profile.currencySymbol);
      setReceiptNote(profile.receiptNote);
    }
  }, [profile]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const cleanHouse = sanitizeStr(houseName, SCHEMA_LIMITS.HOUSE_NAME_MAX);
    const cleanLandlord = sanitizeStr(landlordName, SCHEMA_LIMITS.LANDLORD_NAME_MAX);
    const cleanCurrency = sanitizeStr(currencySymbol, SCHEMA_LIMITS.CURRENCY_MAX) || '৳';
    if (!cleanHouse || !cleanLandlord) return;

    setSaving(true);
    setSavedBanner(false);
    const ref = doc(db, 'landlordProfiles', ownerId);
    try {
      if (profile) {
        await updateDoc(ref, {
          houseName: cleanHouse,
          landlordName: cleanLandlord,
          phone: sanitizeStr(phone, SCHEMA_LIMITS.PHONE_MAX),
          address: sanitizeStr(address, SCHEMA_LIMITS.ADDRESS_MAX),
          currencySymbol: cleanCurrency,
          receiptNote: sanitizeStr(receiptNote, SCHEMA_LIMITS.RECEIPT_NOTE_MAX),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ownerId,
          houseName: cleanHouse,
          landlordName: cleanLandlord,
          phone: sanitizeStr(phone, SCHEMA_LIMITS.PHONE_MAX),
          address: sanitizeStr(address, SCHEMA_LIMITS.ADDRESS_MAX),
          currencySymbol: cleanCurrency,
          receiptNote: sanitizeStr(receiptNote, SCHEMA_LIMITS.RECEIPT_NOTE_MAX),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 3000);
    } catch (err) {
      handleFirestoreError(
        err,
        profile ? OperationType.UPDATE : OperationType.CREATE,
        `landlordProfiles/${ownerId}`
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-2xl bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">{t.houseSettingsTitle}</h2>
        <p className="text-sm text-slate-500 mt-1">
          {lang === 'bn'
            ? 'এই তথ্যগুলো প্রতিটি প্রিন্ট করা রসিদের উপরের অংশে যুক্ত হবে।'
            : 'These details appear in the header of every issued rent receipt.'}
        </p>
      </div>

      {savedBanner && (
        <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{t.savedSuccess}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.houseName} *
            </label>
            <input
              type="text"
              required
              maxLength={SCHEMA_LIMITS.HOUSE_NAME_MAX}
              placeholder={lang === 'bn' ? 'যেমন: মদিনা ম্যানশন' : 'e.g. Greenview Residence'}
              value={houseName}
              onChange={(e) => setHouseName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.landlordName} *
            </label>
            <input
              type="text"
              required
              maxLength={SCHEMA_LIMITS.LANDLORD_NAME_MAX}
              value={landlordName}
              onChange={(e) => setLandlordName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.phone}
            </label>
            <input
              type="text"
              maxLength={SCHEMA_LIMITS.PHONE_MAX}
              placeholder="017XXXXXXXX"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.currencySymbol}
            </label>
            <input
              type="text"
              required
              maxLength={SCHEMA_LIMITS.CURRENCY_MAX}
              value={currencySymbol}
              onChange={(e) => setCurrencySymbol(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            {t.address}
          </label>
          <input
            type="text"
            maxLength={SCHEMA_LIMITS.ADDRESS_MAX}
            placeholder={
              lang === 'bn' ? 'বাড়ি নং, রোড, এলাকা, শহর' : 'House No, Road, Area, City'
            }
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            {t.receiptNote}
          </label>
          <textarea
            rows={2}
            maxLength={SCHEMA_LIMITS.RECEIPT_NOTE_MAX}
            placeholder={
              lang === 'bn'
                ? 'যেমন: প্রতি মাসের ৫ তারিখের মধ্যে ভাড়া পরিশোধ করার জন্য অনুরোধ করা হলো।'
                : 'e.g. Please pay monthly rent by the 5th of each month.'
            }
            value={receiptNote}
            onChange={(e) => setReceiptNote(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 bg-slate-900 text-white text-sm font-semibold rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {saving ? '...' : t.save}
          </button>
        </div>
      </form>
    </div>
  );
}
