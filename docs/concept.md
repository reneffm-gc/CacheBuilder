# CacheBuilder – Fach- und Architekturkonzept

- **Offizieller Name:** CacheBuilder
- **Domain:** `cachebuilder.de`
- **Zielgruppe:** Geocaching-Owner (Erstellung) und Geocacher (Spielen vor Ort)

## Abgestimmte Rahmenbedingungen

1. **Kein Login für Spieler:** Ein Spiel wird über Link (`/play/{slug}`) oder Start-QR-Code geöffnet und direkt im Smartphone-Browser gespielt. Spielstände werden lokal im Browser gesichert.
2. **Selbstregistrierung für Cache-Owner:** Jeder Geocacher kann sich ein eigenes Konto anlegen, um Spiele zu erstellen, zu verwalten und zu veröffentlichen.
3. **Hosting:** Eigener Apache-Server mit **PHP 8.3.6**, **SQLite** und **HTTPS** (Let's Encrypt). HTTPS ist für GPS, Kamera (QR-Scanner), Kompass und Offline-PWA zwingend erforderlich.
4. **Erweiterbarkeit:** Alle Spiele basieren auf einem versionierten JSON-Dokument (`schemaVersion: 1`). Neue Mechaniken werden als neue Trigger-, Bedingungs-, Aktions- oder Erweiterungsbausteine ergänzt, ohne bestehende Spiele zu brechen.

## Architektur (drei Schichten)

1. **Game-Engine (`frontend/src/engine/`):** Reines TypeScript ohne React-/DOM-Abhängigkeiten. Läuft identisch im Editor-Simulator, im mobilen Player und in automatisierten Unit-Tests.
2. **Frontend (`frontend/`):** React + TypeScript + Vite + Tailwind CSS + Leaflet (OpenStreetMap). Wird zu rein statischen Dateien (`frontend/dist/`) gebaut und direkt von Apache ausgeliefert.
3. **Backend (`backend/`, geplant auf Laravel + SQLite):** Stellt unter `/api/...` eine schlanke JSON-API für Authentifizierung (Laravel Sanctum), Spiel-Speicherung und Medien-Uploads (`/storage/...`) bereit.

## Wherigo-Funktionsumfang + QR-Codes

### Entitäten im Datenmodell (`schemaVersion: 1`)
- **Zonen (GPS):** Kreise (Mittelpunkt + Radius) oder Polygone auf der Karte; Status `aktiv/inaktiv`, `sichtbar/unsichtbar`, optional `playAnywhere`.
- **Aufgaben (Tasks):** Missionsziele mit Status `inactive`, `active`, `completed`, `failed` und optionaler Ziel-Zone.
- **QR-Codes:** Systemgenerierte oder eigene Codes mit Label & Druckansicht.
- **Variablen:** `boolean`, `number`, `string` inkl. Anfangswert.
- **Vorbereitet für Stufe 2:** Gegenstände (`GameItem`) mit Inventar/Standort, Charaktere (`GameCharacter`), Befehle (`CommandDef`, inkl. *Benutze A mit B*), Timer (`TimerDef`), Medien (`MediaAsset`).

### Visuelle Wenn-Falls-Dann-Logik
Statt Lua-Code kombinieren Owner modulare Regeln:
- **Auslöser (Trigger):** Spielstart, Zone betreten, Zone verlassen, QR-Code gescannt (vorbereitet: Befehl ausgeführt, Timer abgelaufen).
- **Bedingungen (optional, `all` / `any`):** Variablen-Vergleich, Spieler in Zone, Aufgabenstatus, Gegenstand im Inventar.
- **Aktionen:** Nachricht anzeigen, Zonen-Status ändern, Aufgabenstatus setzen, Variable setzen/zählen, Spiel beenden (inkl. Final-Koordinaten).

## Oberflächen

### Editor (`/editor/:id`)
- Übersicht (Metadaten, Startkoordinaten, Play-Anywhere, Final-Koordinaten)
- Karte & Zonen (Kreise und Polygone direkt auf der OpenStreetMap-Karte zeichnen)
- Aufgaben, QR-Codes (inkl. PNG-Download & Druckbogen), Variablen
- Regeln-Editor (Wenn-Falls-Dann)
- Integrierter GPS-Simulator auf Basis derselben `runtime.ts`-Engine

### Mobiler Player (`/play/:id`)
- Mobile-first Layout mit unterer Tab-Leiste: **Karte & Radar**, **Hier**, **Aufgaben**, **QR-Scanner**
- Echtes Browser-GPS (`watchPosition`) und umschaltbarer Simulationsmodus
- Kamera-QR-Scanner (`html5-qrcode`) + manuelle Code-Eingabe als Fallback
- Nachrichten-Queue, Ziel-/Abschlussbildschirm mit Final-Koordinaten (kopierbar)
- Automatisches lokales Speichern nach jedem Schritt

## Ausbaustufen

1. **Stufe 1 – Kern-MVP:** Dokumentierte Architektur, Game-Engine + Demo-Spiel + Unit-Tests, Editor + Simulator, Player mit GPS/Simulation & QR-Scanner, lokales Repository + fertiges API-Interface.
2. **Stufe 2 – Voller Wherigo-Umfang & Backend:** Items & Inventar, Charaktere, Befehle, Eingabe-/Frage-Dialoge, Timer, Medien-Upload, Laravel-API + SQLite anbinden.
3. **Stufe 3 – Gelände- & Community-Reife:** Offline-PWA (Service Worker + Spiel-Preload), Owner-Registrierung & Login, Entwurf/Veröffentlicht, Play-Anywhere.
4. **Stufe 4 – Erweiterungen:** Kompass-Peilung, Minispiele, Offline-Kartenkacheln.
