# CacheBuilder – Backend-API-Vertrag (Laravel + SQLite auf Apache)

Zielumgebung: **PHP 8.3.6**, **Laravel 11/12**, **SQLite**, **Apache 2.4** mit HTTPS für `cachebuilder.de`.

---

## 1. SQLite-Datenbankschema

```sql
-- Standard-Tabelle von Laravel (Cache-Owner, Selbstregistrierung)
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    email_verified_at TEXT NULL,
    remember_token TEXT NULL,
    created_at TEXT NULL,
    updated_at TEXT NULL
);

-- Spiele (JSON-Dokument als Single Source of Truth)
CREATE TABLE games (
    id TEXT PRIMARY KEY,                  -- UUID/ID aus dem Frontend oder Backend
    owner_id INTEGER NOT NULL,            -- FK -> users.id
    slug TEXT NOT NULL UNIQUE,            -- Öffentlicher Link: /play/{slug}
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft', -- 'draft' | 'published'
    schema_version INTEGER NOT NULL DEFAULT 1,
    definition_json TEXT NOT NULL,        -- Vollständiges GameDefinition-JSON
    created_at TEXT NULL,
    updated_at TEXT NULL,
    FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Hochgeladene Medien je Spiel (Stufe 2)
CREATE TABLE media_files (
    id TEXT PRIMARY KEY,
    game_id TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    original_name TEXT NOT NULL,
    storage_path TEXT NOT NULL,           -- Relativ zu storage/app/public/
    size_bytes INTEGER NOT NULL,
    created_at TEXT NULL,
    FOREIGN KEY (game_id) REFERENCES games(id) ON DELETE CASCADE
);
```

---

## 2. REST-Endpunkte (`/api/...`)

Authentifizierung für Owner-Endpunkte über **Laravel Sanctum** (Cookie-basiert für gleiche Domain oder Bearer-Token).

### Auth (Owner)
| Methode | Pfad | Schutz | Beschreibung |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | öffentlich | Selbstregistrierung (`name`, `email`, `password`, `password_confirmation`) |
| `POST` | `/api/auth/login` | öffentlich | Anmeldung (`email`, `password`) |
| `POST` | `/api/auth/logout` | Auth | Abmeldung |
| `GET` | `/api/auth/me` | Auth | Aktuell eingeloggter Owner |

### Spiele (Owner)
| Methode | Pfad | Schutz | Beschreibung |
| --- | --- | --- | --- |
| `GET` | `/api/games` | Auth | Liste aller Spiele des angemeldeten Owners (`GameDefinition[]`) |
| `GET` | `/api/games/{id}` | Auth (Owner) | Einzelnes Spiel laden (`GameDefinition`) |
| `POST` | `/api/games` | Auth | Neues Spiel anlegen (Body: `GameDefinition`) |
| `PUT` | `/api/games/{id}` | Auth (Owner) | Bestehendes Spiel aktualisieren (Body: `GameDefinition`) |
| `DELETE` | `/api/games/{id}` | Auth (Owner) | Spiel inkl. Medien löschen |

### Medien (Stufe 2)
| Methode | Pfad | Schutz | Beschreibung |
| --- | --- | --- | --- |
| `POST` | `/api/games/{id}/media` | Auth (Owner) | Bild/Audio hochladen (`multipart/form-data`, Feld `file`) |
| `DELETE` | `/api/games/{id}/media/{mediaId}` | Auth (Owner) | Mediendatei löschen |

### Öffentlicher Player (kein Login nötig)
| Methode | Pfad | Schutz | Beschreibung |
| --- | --- | --- | --- |
| `GET` | `/api/play/{slug}` | öffentlich | Liefert die veröffentlichte `GameDefinition` (404 wenn unbekannt oder noch `draft`) |

### Fehlerformat
```json
{
  "message": "Spiel nicht gefunden.",
  "errors": {}
}
```
HTTP-Statuscodes: `200`, `201`, `204`, `401`, `403`, `404`, `422`.

---

## 3. Umschalten im Frontend

In `frontend/.env.production` (oder `.env.local`):
```ini
VITE_STORAGE_MODE=api
VITE_API_BASE_URL=/api
```
Ohne diese Variablen nutzt das Frontend automatisch das lokale `LocalGameRepository` (`localStorage`).

---

## 4. Apache-Deployment (`cachebuilder.de`)

Das gebaute Frontend (`frontend/dist/*`) wird in `backend/public/` bereitgestellt (bzw. per Deployment-Skript dorthin kopiert).

### VirtualHost-Beispiel (`/etc/apache2/sites-available/cachebuilder.de.conf`)

```apache
<VirtualHost *:443>
    ServerName cachebuilder.de
    ServerAlias www.cachebuilder.de

    DocumentRoot /var/www/cachebuilder/backend/public

    <Directory /var/www/cachebuilder/backend/public>
        AllowOverride All
        Require all granted
    </Directory>

    SSLEngine on
    SSLCertificateFile /etc/letsencrypt/live/cachebuilder.de/fullchain.pem
    SSLCertificateKeyFile /etc/letsencrypt/live/cachebuilder.de/privkey.pem

    ErrorLog ${APACHE_LOG_DIR}/cachebuilder_error.log
    CustomLog ${APACHE_LOG_DIR}/cachebuilder_access.log combined
</VirtualHost>
```

### Routing-Konzept in `backend/public/.htaccess`
- `/api/...` → Laravel `index.php`
- `/storage/...` → hochgeladene Mediendateien (Symlink via `php artisan storage:link`)
- Vorhandene Dateien unter `/assets/...` → direkt durch Apache ausliefern
- Alle übrigen Routen (`/`, `/editor/...`, `/play/...`) → SPA-Fallback auf `index.html` (vom React Router verarbeitet)

```apache
<IfModule mod_rewrite.c>
    RewriteEngine On

    # Laravel-API
    RewriteRule ^api(/.*)?$ index.php [L,QSA]

    # Statische Dateien (Assets, Storage-Symlink, Manifest) direkt ausliefern
    RewriteCond %{REQUEST_FILENAME} -f [OR]
    RewriteCond %{REQUEST_FILENAME} -d
    RewriteRule ^ - [L]

    # Alle übrigen Routen an die React-SPA
    RewriteRule ^ app.html [L]
</IfModule>
```
*(Tipp: `frontend/dist/index.html` beim Build/Deploy als `app.html` ablegen oder in Laravel über eine Catch-All-Route in `routes/web.php` ausliefern.)*
