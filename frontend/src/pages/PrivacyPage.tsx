import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, Compass, ShieldCheck } from 'lucide-react';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { ThemeToggle } from '../components/ThemeToggle';
import { ProtectedContact } from '../components/ProtectedContact';
import { usePageSeo } from '../hooks/usePageSeo';
import { useI18n } from '../i18n/I18nContext';

export function PrivacyPage() {
  const { locale, setLocale, t } = useI18n();
  const location = useLocation();
  const isEn = locale === 'en';

  useEffect(() => {
    if (location.pathname === '/privacy' && locale !== 'en') {
      setLocale('en');
    } else if (location.pathname === '/datenschutz' && locale !== 'de') {
      setLocale('de');
    }
  }, [location.pathname, locale, setLocale]);

  usePageSeo({
    title: isEn ? 'Privacy Policy – CacheBuilder' : 'Datenschutzerklärung – CacheBuilder',
    description: isEn
      ? 'Privacy Policy for CacheBuilder (cachebuilder.de): transparent details on GPS, camera, sensors, OpenStreetMap, owner accounts, self-hosted captcha, and your GDPR rights.'
      : 'Datenschutzerklärung für CacheBuilder (cachebuilder.de): transparente Infos zu GPS, Kamera, Sensoren, OpenStreetMap, Owner-Konten, Self-Hosted-Captcha und Ihren DSGVO-Rechten.',
    canonicalPath: isEn ? '/privacy' : '/datenschutz',
    robots: 'index, follow',
    ogLocale: isEn ? 'en_US' : 'de_DE',
  });

  const homePath = isEn ? '/en' : '/';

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
              <ShieldCheck className="h-3.5 w-3.5" />
              {isEn ? 'GDPR / Privacy Information' : 'Datenschutz nach DSGVO'}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              {isEn ? 'Privacy Policy' : 'Datenschutzerklärung'}
            </h1>
            <p className="text-xs text-slate-500">
              {isEn ? 'Last updated: December 2026' : 'Stand: Dezember 2026'}
            </p>
          </div>

          {isEn ? <EnglishPrivacyContent /> : <GermanPrivacyContent />}
        </article>
      </main>

      <footer className="mt-auto border-t border-slate-200 bg-slate-50 py-6 text-center text-xs text-slate-500">
        {t('landing.footer')}
        <br />
        <Link to={isEn ? '/legal-notice' : '/impressum'} className="hover:underline">
          {t('landing.imprint')}
        </Link>{' '}
        |{' '}
        <Link to={isEn ? '/privacy' : '/datenschutz'} className="hover:underline">
          {t('landing.privacy')}
        </Link>
      </footer>
    </div>
  );
}

function GermanPrivacyContent() {
  return (
    <div className="space-y-7 text-sm leading-relaxed text-slate-700">
      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">1. Verantwortlicher</h2>
        <p>
          Verantwortlich für die Datenverarbeitung auf <strong>cachebuilder.de</strong> ist der im{' '}
          <Link to="/impressum" className="font-medium text-emerald-700 underline">
            Impressum
          </Link>{' '}
          genannte Betreiber. Bei Fragen zum Datenschutz erreichen Sie uns jederzeit per E-Mail unter{' '}
          <ProtectedContact mode="emailOnly" />.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">
          2. Grundsatz, Verschlüsselung &amp; Server-Logfiles
        </h2>
        <p>
          Wir verarbeiten personenbezogene Daten ausschließlich nach dem Grundsatz der
          Datensparsamkeit und gemäß der Datenschutz-Grundverordnung (DSGVO). Die gesamte
          Kommunikation zwischen Ihrem Browser und unserem Server erfolgt verschlüsselt über
          HTTPS (TLS).
        </p>
        <p>
          Beim Aufruf unserer Website erhebt der Webserver (Apache) technisch notwendige
          Verbindungsdaten in sogenannten Server-Logfiles:
        </p>
        <ul className="list-disc pl-5 space-y-1">
          <li>IP-Adresse des anfragenden Endgeräts</li>
          <li>Datum und Uhrzeit des Zugriffs</li>
          <li>Aufgerufene URL und HTTP-Statuscode</li>
          <li>Übertragene Datenmenge sowie Browser- und Betriebssystemkennung (User-Agent)</li>
        </ul>
        <p>
          Rechtsgrundlage ist unser berechtigtes Interesse an einem sicheren, stabilen Betrieb
          sowie an der Abwehr von Missbrauch und Angriffen (Art. 6 Abs. 1 lit. f DSGVO). Es findet
          keine Zusammenführung mit anderen Datenquellen und kein Tracking oder Profiling statt.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">
          3. Nutzung durch Spieler (ohne Konto &amp; ohne Login)
        </h2>
        <p>
          Geocacher können veröffentlichte Abenteuer direkt im Smartphone-Browser spielen –
          <strong> ohne Registrierung, ohne App-Installation und ohne Werbe- oder Tracking-Cookies</strong>.
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>GPS-Standortdaten (Geolocation API):</strong> Zur Berechnung von Zonen,
            Entfernungen und Richtungen verarbeitet Ihr Browser die GPS-Position ausschließlich{' '}
            <strong>lokal auf Ihrem Endgerät</strong>. Ihre Positionsdaten werden nicht an unseren
            Server übertragen oder gespeichert.
          </li>
          <li>
            <strong>Kamera &amp; Smartphone-Sensoren:</strong> Der QR-Code-Scanner (Kamera), der
            Kompass (<code>DeviceOrientation</code>), der Bewegungssensor (
            <code>DeviceMotion</code>) und das Vibrationsfeedback arbeiten ausschließlich lokal im
            Browser. Es werden keine Kamerabilder oder Sensordaten hochgeladen.
          </li>
          <li>
            <strong>Lokale Speicherung (<code>localStorage</code>):</strong> Aktueller Spielstand,
            eigene Notizbuch-Einträge, ein optionaler Play-Anywhere-Startanker, optionale
            Offline-Spieldaten (inkl. zwischengespeicherter Abschluss-Ereignisse), die gewählte
            Sprache (DE/EN) sowie das gewählte Farbschema (Hell/Dunkel) werden ausschließlich lokal
            in Ihrem Browser gespeichert. Sie können
            diese Daten jederzeit im Browser löschen oder ein Spiel neu starten.
          </li>
          <li>
            <strong>Anonyme Spielstatistiken:</strong> Beim Start und Abschluss eines
            veröffentlichten Spiels sendet der Player ein anonymes Ereignis (Spiel-ID, Ereignistyp
            Start/Abschluss, ggf. Spieldauer in Sekunden und ein zufällig erzeugter Abschluss-Code)
            ohne Personenbezug, damit Cache-Owner sehen können, wie oft ein Abenteuer gespielt
            wurde (Art. 6 Abs. 1 lit. f DSGVO).
          </li>
          <li>
            <strong>Anonyme Reichweitenmessung (ohne Cookies):</strong> Zur Verbesserung des
            Angebots erfassen wir beim Seitenaufruf anonymisierte Tagesstatistiken (aufgerufener
            Pfad, Gerätetyp PC/Smartphone/Tablet, Browser, Betriebssystem sowie das
            Herkunftsland/Region anhand von GeoIP-Headern oder Browser-Spracheinstellung). Zur
            tagesbezogenen Besucherzählung wird kurzfristig ein nicht umkehrbarer Hash-Wert gebildet
            und nach 2 Tagen gelöscht – es werden keine Cookies gesetzt, keine IP-Adressen
            dauerhaft gespeichert und keine Drittanbieter-Tracker eingesetzt (Art. 6 Abs. 1 lit. f
            DSGVO).
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">
          4. Kartenmaterial (OpenStreetMap)
        </h2>
        <p>
          Zur Darstellung der Karten im Editor, Simulator und Player binden wir Kartenkacheln der{' '}
          <strong>OpenStreetMap Foundation (OSMF)</strong>, St John’s Innovation Centre, Cowley
          Road, Cambridge, CB4 0WS, Vereinigtes Königreich, ein.
        </p>
        <p>
          Beim Laden der Kartenkacheln wird technisch bedingt Ihre IP-Adresse an Server der OSMF
          übermittelt. Rechtsgrundlage ist unser berechtigtes Interesse an einer ansprechenden und
          funktionalen Kartendarstellung für standortbasierte Spiele (Art. 6 Abs. 1 lit. f DSGVO).
          Weitere Informationen finden Sie in der{' '}
          <a
            href="https://osmfoundation.org/wiki/Privacy_Policy"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-emerald-700 underline"
          >
            Datenschutzerklärung der OpenStreetMap Foundation
          </a>
          .
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">
          5. Konto für Cache-Owner (Registrierung, Login &amp; Spiele)
        </h2>
        <p>
          Wenn Sie ein Owner-Konto anlegen, um eigene Spiele zu erstellen und zu verwalten,
          verarbeiten wir zur Vertragserfüllung bzw. Bereitstellung der Plattform (Art. 6 Abs. 1
          lit. b DSGVO) folgende Daten:
        </p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Benutzername (Owner-Name)</li>
          <li>E-Mail-Adresse</li>
          <li>Kryptografisch gehashtes Passwort (niemals im Klartext gespeichert)</li>
          <li>Zeitpunkt der E-Mail-Verifizierung, Rolle (Owner/Admin) und Kontostatus</li>
          <li>
            Von Ihnen erstellte Spielinhalte (Zonen, Texte, Regeln, QR-Codes) sowie hochgeladene
            Bilder und Audiodateien
          </li>
        </ul>
        <p>
          Die Anmeldung erfolgt über einen technischen Bearer-Token (Laravel Sanctum), der lokal im{' '}
          <code>localStorage</code> Ihres Browsers (<code>cachebuilder:auth:token</code>) abgelegt
          und beim Abmelden widerrufen wird. Veröffentlichte Spiele sind über ihren Spiel-Link
          öffentlich für Spieler abrufbar.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">
          6. Missbrauchsschutz, Captcha &amp; E-Mail-Benachrichtigungen
        </h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Self-Hosted Captcha &amp; Honeypot:</strong> Auf der Registrierungsseite
            verwenden wir eine eigene, auf unserem Server betriebene Proof-of-Work-Sicherheitsprüfung
            (SHA-256) sowie ein unsichtbares Honeypot-Feld.{' '}
            <strong>Es werden keine Daten an externe Captcha-Dienste weitergegeben.</strong>
          </li>
          <li>
            <strong>Rate-Limiting &amp; Login-Schutz:</strong> Zur Abwehr von automatisierten
            Anmeldeversuchen speichern wir vorübergehend die Anzahl fehlgeschlagener Logins sowie
            deren Zeitpunkt. Bei <strong>5 fehlgeschlagenen Anmeldeversuchen in Folge</strong>{' '}
            versenden wir eine Sicherheitswarnung per E-Mail an die hinterlegte Adresse (inkl.
            Zeitpunkt und IP-Adresse), damit Sie Ihr Konto schützen können (Art. 6 Abs. 1 lit. f
            DSGVO).
          </li>
          <li>
            <strong>Transaktionale E-Mails (SMTP):</strong> Wir versenden ausschließlich technisch
            erforderliche E-Mails (E-Mail-Bestätigung, Passwort-Zurücksetzen,
            Sicherheitswarnungen) – keinen Newsletter und keine Werbung.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">
          7. Speicherdauer &amp; Kontolöschung
        </h2>
        <p>
          Ihre Kontodaten und Spiele bleiben gespeichert, solange Ihr Konto besteht. Sie können
          Ihren Benutzernamen, Ihre E-Mail-Adresse und Ihr Passwort jederzeit unter{' '}
          <strong>„Mein Konto“</strong> ändern.
        </p>
        <p>
          Dort können Sie Ihr Konto außerdem jederzeit selbstständig löschen. Dabei werden Ihr
          Benutzerkonto, alle aktiven Sitzungs-Tokens sowie{' '}
          <strong>sämtliche von Ihnen erstellten Spiele, hochgeladenen Mediendateien und Spielstatistiken unwiderruflich gelöscht</strong>.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">8. Ihre Rechte nach der DSGVO</h2>
        <p>Sie haben bezüglich Ihrer personenbezogenen Daten jederzeit das Recht auf:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Auskunft über Ihre gespeicherten Daten (Art. 15 DSGVO)</li>
          <li>Berichtigung unrichtiger Daten (Art. 16 DSGVO)</li>
          <li>Löschung Ihrer Daten (Art. 17 DSGVO)</li>
          <li>Einschränkung der Verarbeitung (Art. 18 DSGVO)</li>
          <li>Datenübertragbarkeit (Art. 20 DSGVO)</li>
          <li>Widerspruch gegen die Verarbeitung (Art. 21 DSGVO)</li>
          <li>
            Beschwerde bei einer zuständigen Datenschutz-Aufsichtsbehörde (Art. 77 DSGVO)
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">9. Cache-Terminkalender &amp; Buchungen</h2>
        <p>
          Wenn Sie über einen öffentlichen Terminkalender (<code>/book/…</code>) einen Zeitslot
          für einen Geocache reservieren, verarbeiten wir die von Ihnen angegebenen Daten
          (GC-Nickname/Name, E-Mail-Adresse, Teamgröße, optionale Notiz sowie den gebuchten
          Zeitpunkt und ggf. einen Startcode) ausschließlich zur Durchführung und Verwaltung des
          Termins (Art. 6 Abs. 1 lit. b bzw. lit. a DSGVO).
        </p>
        <p>
          Dazu zählen der Versand von Bestätigungs- (Double-Opt-In), Erinnerungs-, Startcode-,
          Stornierungs- und ggf. Wartungs-E-Mails inkl. <code>.ics</code>-Kalenderdatei.
          Unbestätigte Reservierungen verfallen nach Ablauf der eingestellten Frist automatisch.
          Personenbezogene Buchungsdaten (E-Mail-Adresse, Notiz, Bestätigungstoken) werden nach
          Ablauf der vom Cache-Owner festgelegten Aufbewahrungsfrist (Standard: 30 Tage nach
          Terminende) automatisch anonymisiert.
        </p>
      </section>
    </div>
  );
}

function EnglishPrivacyContent() {
  return (
    <div className="space-y-7 text-sm leading-relaxed text-slate-700">
      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">1. Data Controller</h2>
        <p>
          The controller responsible for data processing on <strong>cachebuilder.de</strong> is the
          operator listed in our{' '}
          <Link to="/legal-notice" className="font-medium text-emerald-700 underline">
            Legal Notice
          </Link>
          . For any privacy inquiries, please contact us at <ProtectedContact mode="emailOnly" />.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">
          2. Core Principle, Encryption &amp; Server Log Files
        </h2>
        <p>
          We process personal data strictly in accordance with data minimization principles and the
          EU General Data Protection Regulation (GDPR). All traffic between your browser and our
          server is encrypted via HTTPS (TLS).
        </p>
        <p>
          When accessing our website, the web server (Apache) automatically stores technically
          necessary connection data in server log files:
        </p>
        <ul className="list-disc pl-5 space-y-1">
          <li>IP address of the requesting device</li>
          <li>Date and time of access</li>
          <li>Requested URL and HTTP status code</li>
          <li>Data volume transferred and browser/OS identifier (User-Agent)</li>
        </ul>
        <p>
          The legal basis is our legitimate interest in ensuring reliable, secure operation and
          preventing abuse (Art. 6(1)(f) GDPR). We do not use tracking, analytics, or advertising
          cookies.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">
          3. Players (No Account &amp; No Login Required)
        </h2>
        <p>
          Geocachers can play published adventures directly in their smartphone browser —{' '}
          <strong>no registration, no app store, and no tracking or advertising cookies</strong>.
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>GPS location data (Geolocation API):</strong> Used exclusively{' '}
            <strong>locally on your device</strong> to calculate zones, distances, and bearings.
            Your location coordinates are never transmitted to or stored on our server.
          </li>
          <li>
            <strong>Camera &amp; smartphone sensors:</strong> The QR code scanner (camera), compass
            (<code>DeviceOrientation</code>), motion sensor (<code>DeviceMotion</code>), and
            vibration feedback run strictly locally in your browser. No camera images or sensor
            readings are uploaded.
          </li>
          <li>
            <strong>Local browser storage (<code>localStorage</code>):</strong> Game progress,
            notebook entries, optional Play-Anywhere anchor coordinates, optional offline game data
            (including queued completion events), your chosen language
            (DE/EN), and your chosen color theme (light/dark) remain solely in your browser and can
            be cleared at any time.
          </li>
          <li>
            <strong>Anonymous play statistics:</strong> When starting and finishing a published
            game, the player sends an anonymous event (game ID, event type start/complete, optional
            duration in seconds, and a random completion code) with no personal data, so cache
            owners can see how often an adventure is played (Art. 6(1)(f) GDPR).
          </li>
          <li>
            <strong>Anonymous reach measurement (cookie-free):</strong> To improve the platform, we
            record anonymized daily statistics on page views (visited path, device type
            desktop/mobile/tablet, browser, operating system, and country/region derived from GeoIP
            headers or browser language settings). Daily unique visitors are counted using a
            short-lived, non-reversible hash deleted after 2 days — no cookies, no persistent IP
            storage, and no third-party tracking tools are used (Art. 6(1)(f) GDPR).
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">4. Maps (OpenStreetMap)</h2>
        <p>
          To display maps in the editor, simulator, and player, we load map tiles from the{' '}
          <strong>OpenStreetMap Foundation (OSMF)</strong>, St John’s Innovation Centre, Cowley
          Road, Cambridge, CB4 0WS, United Kingdom.
        </p>
        <p>
          Loading map tiles technically requires transmitting your IP address to OSMF servers. The
          legal basis is our legitimate interest in providing interactive maps for location-based
          games (Art. 6(1)(f) GDPR). See the{' '}
          <a
            href="https://osmfoundation.org/wiki/Privacy_Policy"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-emerald-700 underline"
          >
            OpenStreetMap Foundation Privacy Policy
          </a>{' '}
          for details.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">
          5. Cache Owner Accounts (Sign-Up, Login &amp; Games)
        </h2>
        <p>
          If you create an owner account to build and manage games, we process the following data to
          provide the service (Art. 6(1)(b) GDPR):
        </p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Username (owner name)</li>
          <li>Email address</li>
          <li>Cryptographically hashed password (never stored in plain text)</li>
          <li>Email verification timestamp, role (Owner/Admin), and account status</li>
          <li>
            Your game definitions (zones, texts, rules, QR codes) and uploaded images/audio files
          </li>
        </ul>
        <p>
          Authentication uses a technical Bearer token (Laravel Sanctum) stored locally in your
          browser’s <code>localStorage</code> (<code>cachebuilder:auth:token</code>) and revoked
          when you sign out. Published games are publicly accessible via their game link.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">
          6. Abuse Protection, Captcha &amp; Email Notifications
        </h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Self-hosted captcha &amp; honeypot:</strong> Our registration page uses a
            self-hosted Proof-of-Work challenge (SHA-256) and a hidden honeypot field.{' '}
            <strong>No data is sent to any third-party captcha provider.</strong>
          </li>
          <li>
            <strong>Rate limiting &amp; login protection:</strong> We temporarily store the number
            and timestamp of consecutive failed sign-in attempts. After{' '}
            <strong>5 consecutive failed attempts</strong>, we send a security alert email to the
            account address (including timestamp and IP address) so you can protect your account
            (Art. 6(1)(f) GDPR).
          </li>
          <li>
            <strong>Transactional emails (SMTP):</strong> We only send necessary service emails
            (email verification, password resets, security alerts) — never newsletters or ads.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">
          7. Data Retention &amp; Account Deletion
        </h2>
        <p>
          Your account data and games remain stored while your account is active. You may update
          your username, email address, and password at any time under{' '}
          <strong>“My Account”</strong>.
        </p>
        <p>
          You may also permanently delete your account yourself there. Doing so{' '}
          <strong>
            irrevocably removes your profile, all active session tokens, and ALL games, uploaded
            media files, and statistics you created
          </strong>
          .
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">8. Your GDPR Rights</h2>
        <p>Under the GDPR, you have the right to:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Access your personal data (Art. 15 GDPR)</li>
          <li>Rectification of inaccurate data (Art. 16 GDPR)</li>
          <li>Erasure of your data (Art. 17 GDPR)</li>
          <li>Restriction of processing (Art. 18 GDPR)</li>
          <li>Data portability (Art. 20 GDPR)</li>
          <li>Object to processing (Art. 21 GDPR)</li>
          <li>Lodge a complaint with a supervisory authority (Art. 77 GDPR)</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-slate-900">9. Cache Scheduling Calendar &amp; Bookings</h2>
        <p>
          When you reserve a slot through a public cache calendar (<code>/book/…</code>), we
          process the information you provide (GC nickname/name, email address, team size,
          optional note, booked time slot, and optional start code) solely to manage your booking
          (Art. 6(1)(b) / (a) GDPR).
        </p>
        <p>
          This includes sending double-opt-in confirmation, reminder, start-code, cancellation,
          and maintenance emails including an <code>.ics</code> calendar file. Unconfirmed
          reservations expire automatically. Personal booking details (email address, note,
          confirmation token) are automatically anonymized after the retention period configured
          by the cache owner (default: 30 days after the slot ends).
        </p>
      </section>
    </div>
  );
}
