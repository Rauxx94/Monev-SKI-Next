'use client';

import { useLang } from '@/lib/i18n';

export function LanguageSwitch() {
  const { lang, setLang } = useLang();

  return (
    <div
      className="inline-flex items-center rounded-lg border border-teal-600/20 bg-teal-50/70 p-0.5 text-[11px] font-bold"
      role="group"
      aria-label="Pilih bahasa / Select language"
    >
      <button
        type="button"
        onClick={() => setLang('id')}
        className={`rounded-md px-2 py-1 transition ${
          lang === 'id'
            ? 'bg-[#075e57] text-white shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
        aria-pressed={lang === 'id'}
      >
        ID
      </button>
      <button
        type="button"
        onClick={() => setLang('en')}
        className={`rounded-md px-2 py-1 transition ${
          lang === 'en'
            ? 'bg-[#075e57] text-white shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
        aria-pressed={lang === 'en'}
      >
        EN
      </button>
    </div>
  );
}
