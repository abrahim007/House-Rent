import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { Building2, CheckCircle2, FileText, Printer, Users } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { Language } from '../types';
import { UI_COPY } from '../i18n';

interface AuthGateProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
}

export function AuthGate({ lang, onChangeLang }: AuthGateProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const t = UI_COPY[lang];

  async function handleSignIn() {
    setSigningIn(true);
    setErrorMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed';
      setErrorMsg(msg);
    } finally {
      setSigningIn(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Clean 3-zone top bar */}
      <header className="flex items-center justify-between gap-8 px-6 lg:px-10 py-4 bg-white border-b border-slate-200">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <Building2 className="w-5 h-5 text-emerald-700" />
          <span className="text-lg font-bold tracking-tight text-slate-900">{t.brand}</span>
        </div>

        <div className="hidden md:flex items-center gap-6 text-sm text-slate-500">
          <span className="whitespace-nowrap shrink-0">
            {lang === 'bn' ? 'বাড়িভাড়া ও রসিদ ব্যবস্থাপনা' : 'Rent & Receipt Ledger'}
          </span>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => onChangeLang('bn')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              lang === 'bn'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            বাংলা
          </button>
          <button
            type="button"
            onClick={() => onChangeLang('en')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              lang === 'en'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            English
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12 lg:py-16">
        <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          {/* Left Sign-In Column */}
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-medium text-emerald-700 tracking-wide">
                {lang === 'bn' ? 'বাড়ির মালিকের সহজ হিসাবখাতা' : 'LANDLORD RENT LEDGER'}
              </p>
              <h1 className="text-3xl lg:text-4xl font-bold text-slate-900 tracking-tight leading-tight text-balance">
                {t.signInTitle}
              </h1>
              <p className="text-base text-slate-600 leading-relaxed">
                {t.signInDesc}
              </p>
            </div>

            <div className="space-y-3 pt-1">
              <div className="flex items-start gap-3 text-sm text-slate-700">
                <Users className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                <span>
                  {lang === 'bn'
                    ? 'প্রতিটি ফ্ল্যাট ও ভাড়াটিয়ার স্থায়ী ভাড়া, পানি, গ্যাস ও সার্ভিস চার্জ সংরক্ষণ'
                    : 'Save monthly base rent, water, gas, and service charges per flat'}
                </span>
              </div>
              <div className="flex items-start gap-3 text-sm text-slate-700">
                <FileText className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                <span>
                  {lang === 'bn'
                    ? 'বিদ্যুৎ বিল, পূর্বের বকেয়া বা ছাড় যোগ করে তাৎক্ষণিক রসিদ তৈরি'
                    : 'Add electricity bills, previous dues, or adjustments to issue instant receipts'}
                </span>
              </div>
              <div className="flex items-start gap-3 text-sm text-slate-700">
                <Printer className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                <span>
                  {lang === 'bn'
                    ? 'এক ক্লিকে A4 প্রিন্ট, PDF সেভ এবং WhatsApp/SMS টেক্সট শেয়ার'
                    : 'One-click A4 print, PDF export, and copyable WhatsApp/SMS summary'}
                </span>
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-sm text-rose-700">
                {errorMsg}
              </div>
            )}

            <div className="pt-2">
              <button
                type="button"
                onClick={handleSignIn}
                disabled={signingIn}
                className="inline-flex items-center justify-center gap-3 px-6 py-3 bg-slate-900 text-white text-sm font-semibold rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
                <span>{signingIn ? (lang === 'bn' ? 'প্রবেশ করা হচ্ছে...' : 'Signing in...') : t.signInBtn}</span>
              </button>
            </div>
          </div>

          {/* Right Sample Receipt Preview */}
          <div className="lg:col-span-6 flex items-stretch">
            <div className="w-full bg-white border border-slate-200 rounded-xl p-6 lg:p-8 flex flex-col justify-between">
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
                  <div>
                    <p className="text-xs text-slate-500">
                      {lang === 'bn' ? 'নমুনা রসিদ' : 'Sample Receipt'}
                    </p>
                    <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                      {lang === 'bn' ? 'সবুজ ছায়া নিবাস' : 'Greenview Residence'}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {lang === 'bn' ? 'বাড়ি ১২, রোড ৪, ধানমন্ডি, ঢাকা' : 'House 12, Road 4, Dhanmondi, Dhaka'}
                    </p>
                  </div>
                  <div className="text-right font-mono-tabular">
                    <p className="text-xs text-slate-500">RCP-202612-104</p>
                    <p className="text-xs font-medium text-emerald-700 inline-flex items-center gap-1 mt-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'পরিশোধিত' : 'Paid'}</span>
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-xs text-slate-500">{t.tenantName}</p>
                    <p className="font-semibold text-slate-900 mt-0.5">
                      {lang === 'bn' ? 'মোঃ কামরুল হাসান' : 'Kamrul Hasan'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">{t.unitName}</p>
                    <p className="font-semibold text-slate-900 mt-0.5">
                      {lang === 'bn' ? 'ফ্ল্যাট ৩বি (৩য় তলা)' : 'Flat 3B (3rd Floor)'}
                    </p>
                  </div>
                </div>

                <div className="border-t border-b border-slate-200 py-3 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600">{t.baseRent}</span>
                    <span className="font-mono-tabular text-slate-900">৳18,000</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">{t.waterBill}</span>
                    <span className="font-mono-tabular text-slate-900">৳600</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">{t.gasBill}</span>
                    <span className="font-mono-tabular text-slate-900">৳1,080</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">{t.electricityBill}</span>
                    <span className="font-mono-tabular text-slate-900">৳1,420</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">{t.serviceCharge}</span>
                    <span className="font-mono-tabular text-slate-900">৳1,000</span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-sm font-semibold text-slate-900">{t.amountPaid}</span>
                  <span className="text-xl font-bold font-mono-tabular text-emerald-700">৳22,100</span>
                </div>
              </div>

              <div className="pt-6 mt-6 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
                <span>{lang === 'bn' ? 'ডিসেম্বর ২০২৬ · নগদ' : 'December 2026 · Cash'}</span>
                <span>{lang === 'bn' ? 'মালিকের স্বাক্ষরিত' : 'Authorized Receipt'}</span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
