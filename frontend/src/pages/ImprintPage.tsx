import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, Compass, Scale } from 'lucide-react';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { ThemeToggle } from '../components/ThemeToggle';
import { ProtectedContact } from '../components/ProtectedContact';
import { usePageSeo } from '../hooks/usePageSeo';
import { useI18n } from '../i18n/I18nContext';

export function ImprintPage() {
  const { locale, setLocale, t } = useI18n();
  const location = useLocation();
  const isEn = locale === 'en';

  useEffect(() => {
    if (location.pathname === '/legal-notice' && locale !== 'en') {
      setLocale('en');
    } else if (location.pathname === '/impressum' && locale !== 'de') {
      setLocale('de');
    }
  }, [location.pathname, locale, setLocale]);

  usePageSeo({
    title: isEn ? 'Legal Notice – CacheBuilder' : 'Impressum – CacheBuilder',
    description: isEn
      ? 'Legal notice and contact information for CacheBuilder (cachebuilder.de).'
      : 'Impressum und Anbieterkennzeichnung für CacheBuilder (cachebuilder.de).',
    canonicalPath: isEn ? '/legal-notice' : '/impressum',
    robots: 'noindex, nofollow',
    ogLocale: isEn ? 'en_US' : 'de_DE',
  });

  const homePath = isEn ? '/en' : '/';
  const privacyPath = isEn ? '/privacy' : '/datenschutz';

  return (
    <div className="min-h-full flex flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3">
          <Link to={homePath} className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
              <Compass className="h-5 w-5" />
            </span>
            <div className="leading-tight">
              <span className="block text-base font-bold tracking-tight text-slate-900">
                CacheBuilder
              </span>
              <span className="hidden sm:block text-[11px] text-slate-500">cachebuilder.de</span>
            </div>
          </Link>
          <div className="flex items-center gap-2 sm:gap-3">
            <LanguageSwitcher />
            <ThemeToggle />
            <Link
              to={homePath}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {isEn ? 'Back to home' : 'Zur Startseite'}
              </span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10">
        <article className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-10 shadow-sm space-y-8">
          <div className="space-y-2 border-b border-slate-100 pb-6">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700">
              <Scale className="h-3.5 w-3.5" />
              {isEn ? 'Legal Information' : 'Anbieterkennzeichnung'}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              {isEn ? 'Legal Notice' : 'Impressum'}
            </h1>
            <p className="text-xs text-slate-500">
              {isEn
                ? 'Contact details are rendered as a protected graphic to prevent automated spam scraping.'
                : 'Die Kontaktdaten werden zum Schutz vor automatisierten Spam-Bots als Grafik dargestellt.'}
            </p>
          </div>

          {isEn ? (
            <div className="space-y-7 text-sm leading-relaxed text-slate-700">
              <section className="space-y-3">
                <h2 className="text-lg font-bold text-slate-900">
                  Information pursuant to § 5 DDG (Germany)
                </h2>
                <ProtectedContact mode="full" />
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-bold text-slate-900">
                  Responsible for content pursuant to § 18 Abs. 2 MStV
                </h2>
                <p>The operator named above.</p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-bold text-slate-900">
                  Project Notice &amp; Liability for Content / Links
                </h2>
                <p>
                  CacheBuilder (<strong>cachebuilder.de</strong>) is a private, non-commercial
                  community project for geocachers. We take great care with our own content, but
                  cannot guarantee the accuracy, completeness, or availability of user-created
                  adventures or external websites linked from games. Responsibility for external
                  links always lies with the respective operator.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-bold text-slate-900">Copyright &amp; Trademarks</h2>
                <p>
                  The software, design, and original texts on cachebuilder.de are protected by
                  copyright. CacheBuilder is an independent project and is not affiliated with,
                  endorsed by, or sponsored by any third-party geocaching platform.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-bold text-slate-900">
                  Objection to Promotional Emails
                </h2>
                <p>
                  The use of the contact details published within this legal notice for sending
                  unsolicited advertising or spam is strictly prohibited.
                </p>
              </section>
            </div>
          ) : (
            <div className="space-y-7 text-sm leading-relaxed text-slate-700">
              <section className="space-y-3">
                <h2 className="text-lg font-bold text-slate-900">Angaben gemäß § 5 DDG</h2>
                <ProtectedContact mode="full" />
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-bold text-slate-900">
                  Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV
                </h2>
                <p>Verantwortlich ist der oben genannte Betreiber.</p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-bold text-slate-900">
                  Hinweis zum Projekt &amp; Haftung für Inhalte / Links
                </h2>
                <p>
                  CacheBuilder (<strong>cachebuilder.de</strong>) ist ein privates,
                  nicht-kommerzielles Community-Projekt für Geocacher. Für eigene Inhalte sind wir
                  nach den allgemeinen Gesetzen verantwortlich. Für nutzergenerierte Spielinhalte
                  sowie externe Webseiten, auf die innerhalb von Spielen oder Links verwiesen wird,
                  übernehmen wir keine Gewähr; hierfür ist stets der jeweilige Anbieter bzw.
                  Ersteller verantwortlich.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-bold text-slate-900">Urheberrecht &amp; Markenhinweis</h2>
                <p>
                  Die selbst erstellten Inhalte, Grafiken und der Quellcode auf cachebuilder.de
                  unterliegen dem deutschen Urheberrecht. CacheBuilder ist ein eigenständiges
                  Projekt und steht in keiner Verbindung zu Drittanbietern oder Marken der
                  Geocaching-Branche.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-bold text-slate-900">
                  Widerspruch gegen Werbe-E-Mails
                </h2>
                <p>
                  Der Nutzung der im Rahmen der Impressumspflicht veröffentlichten Kontaktdaten
                  zur Übersendung von nicht ausdrücklich angeforderter Werbung und
                  Informationsmaterialien wird hiermit ausdrücklich widersprochen.
                </p>
              </section>
            </div>
          )}
        </article>
      </main>

      <footer className="mt-auto border-t border-slate-200 bg-slate-50 py-6 text-center text-xs text-slate-500">
        {t('landing.footer')}
        <br />
        <Link to={isEn ? '/legal-notice' : '/impressum'} className="hover:underline">
          {t('landing.imprint')}
        </Link>{' '}
        |{' '}
        <Link to={privacyPath} className="hover:underline">
          {t('landing.privacy')}
        </Link>
      </footer>
    </div>
  );
}
