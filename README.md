# CacheBuilder

**CacheBuilder** (`cachebuilder.de`) ist eine Webapp, mit der Geocacher interaktive Spiele (vergleichbar mit Wherigo, erweitert um QR-Codes) erstellen und Spieler sie direkt vor Ort im Smartphone-Browser ohne App-Store und ohne Konto spielen können.

## Projektstruktur

```text
CacheBuilder/
├── docs/
│   ├── concept.md        # Abgestimmtes Fach- und Architekturkonzept
│   └── api-contract.md   # Laravel/SQLite-Schema, REST-API & Apache-Setup
├── frontend/             # React + TypeScript + Vite (Editor, Player, Game-Engine)
│   └── src/
│       ├── engine/       # Reine TypeScript-Spiellogik (ohne React/DOM)
│       ├── storage/      # LocalGameRepository (MVP) & ApiGameRepository (Laravel)
│       ├── components/   # Karte (Leaflet), QR-Code-Anzeige, Layout
│       └── pages/        # Dashboard, Editor (inkl. Simulator), Mobiler Player
└── README.md
```

## Lokal starten (Stufe 1)

Voraussetzung: Node.js (getestet mit v26.x) und npm.

```powershell
cd frontend
npm install
npm run dev
```

Danach im Browser öffnen: `http://localhost:5173`

Ein spielbares Demo-Spiel (**„Das Geheimnis der alten Eiche“**) wird beim ersten Start automatisch im Browser-Speicher (`localStorage`) angelegt.

## Tests & Build

```powershell
cd frontend
npm test        # Unit-Tests (Geo-Berechnungen & Spiel-Engine)
npm run typecheck
npm run build   # Erzeugt statische Dateien in frontend/dist/
```

## Ausbaustufen

- **Stufe 1 (aktuell):** Konzept-Dokumentation, erweiterbares Datenmodell v1, reine TypeScript-Game-Engine mit Demo-Spiel & Unit-Tests, Editor (Übersicht, Karte & Zonen, Aufgaben, QR-Codes, Variablen, Wenn-Falls-Dann-Regeln, GPS-Simulator), mobiler Player (GPS + Simulation, QR-Scanner, Auto-Save), Speicher-Abstraktion für spätere Laravel-API.
- **Stufe 2:** Gegenstände & Inventar, Charaktere, Befehle (*Benutze A mit B*), Frage-/Code-Dialoge, Timer, Bild-/Audio-Uploads, Laravel-Backend anbinden.
- **Stufe 3:** Offline-PWA (Service Worker + Medien-Preload), Owner-Registrierung & Login (Laravel Sanctum), Entwurf vs. Veröffentlicht, Play-Anywhere-Modus.
- **Stufe 4:** Kompass-Peilung, Minispiele (z. B. Zahlenschloss, Morsecode), Offline-Kartenkacheln.

## Hinweis zum Backend

Auf dem Entwicklungsrechner waren lokal noch kein PHP und Composer installiert. Die vollständige Spezifikation für das PHP-8.3-/Laravel-/SQLite-Backend und die Apache-Konfiguration für `cachebuilder.de` liegt in [`docs/api-contract.md`](docs/api-contract.md). Der Frontend-Client (`frontend/src/storage/repository.ts`) lässt sich per `VITE_STORAGE_MODE=api` direkt gegen `/api/...` umschalten.
