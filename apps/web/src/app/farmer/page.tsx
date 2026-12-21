'use client';

import { useState } from 'react';
import { RoleGuard } from '@/components/RoleGuard';
import { SystemHealthBadge } from '@/components/SystemHealthBadge';

type Language = 'en' | 'te' | 'hi';

const COPY: Record<
  Language,
  {
    badge: string;
    title: string;
    subtitle: string;
    cards: { title: string; desc: string }[];
  }
> = {
  en: {
    badge: 'Farmer Portal',
    title: 'Welcome, Smart Dairy Farmer',
    subtitle:
      'Simple, clear tools to manage your daily milk and farm supply, track orders, and check your earnings.',
    cards: [
      { title: 'My Products & Stock', desc: 'Update daily milk, vegetable, or coconut stock.' },
      { title: 'Incoming Orders', desc: 'See quantities requested for morning delivery.' },
      { title: 'Earnings & Payouts', desc: 'Track your sales and payment history.' },
    ],
  },
  te: {
    badge: 'రైతు పోర్టల్',
    title: 'స్మార్ట్ డెయిరీ రైతుకు స్వాగతం',
    subtitle:
      'మీ రోజువారీ పాలు మరియు వ్యవసాయ ఉత్పత్తుల స్టాక్, ఆర్డర్లు మరియు ఆదాయాన్ని సులభంగా నిర్వహించండి.',
    cards: [
      { title: 'నా ఉత్పత్తులు & స్టాక్', desc: 'రోజువారీ పాలు, కూరగాయలు లేదా కొబ్బరి స్టాక్‌ను అప్‌డేట్ చేయండి.' },
      { title: 'వచ్చిన ఆర్డర్లు', desc: 'ఉదయం డెలివరీ కోసం అవసరమైన పరిమాణాన్ని చూడండి.' },
      { title: 'ఆదాయం & చెల్లింపులు', desc: 'మీ అమ్మకాలు మరియు చెల్లింపుల వివరాలను చూడండి.' },
    ],
  },
  hi: {
    badge: 'किसान पोर्टल',
    title: 'स्मार्ट डेयरी किसान पोर्टल में स्वागत है',
    subtitle:
      'अपने दैनिक दूध और कृषि उत्पादों के स्टॉक, ऑर्डर और कमाई को आसानी से प्रबंधित करें।',
    cards: [
      { title: 'मेरे उत्पाद और स्टॉक', desc: 'दैनिक दूध, सब्ज़ी या नारियल का स्टॉक अपडेट करें।' },
      { title: 'आने वाले ऑर्डर', desc: 'सुबह की डिलीवरी के लिए आवश्यक मात्रा देखें।' },
      { title: 'कमाई और भुगतान', desc: 'अपनी बिक्री और भुगतान का इतिहास देखें।' },
    ],
  },
};

export default function FarmerPortalPage() {
  const [lang, setLang] = useState<Language>('en');
  const t = COPY[lang];

  return (
    <RoleGuard allowedRoles={['FARMER']} portalName="Farmer Portal">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="rounded-2xl border border-[var(--sd-border)] bg-white p-6 shadow-xs sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <SystemHealthBadge />

          <div className="flex items-center gap-1.5 rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-1">
            {(
              [
                { code: 'en', label: 'English' },
                { code: 'te', label: 'తెలుగు' },
                { code: 'hi', label: 'हिन्दी' },
              ] as const
            ).map((item) => (
              <button
                key={item.code}
                type="button"
                onClick={() => setLang(item.code)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  lang === item.code
                    ? 'bg-[var(--sd-forest)] text-white'
                    : 'text-[var(--sd-muted)] hover:text-[var(--sd-forest)]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--sd-leaf)]">
            {t.badge}
          </span>
          <h1 className="mt-1 text-2xl font-bold text-[var(--sd-forest)] sm:text-3xl">{t.title}</h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--sd-muted)]">{t.subtitle}</p>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {t.cards.map((card) => (
            <div
              key={card.title}
              className="rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-5"
            >
              <h2 className="text-base font-semibold text-[var(--sd-forest)]">{card.title}</h2>
              <p className="mt-1.5 text-sm text-[var(--sd-muted)]">{card.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
    </RoleGuard>
  );
}
