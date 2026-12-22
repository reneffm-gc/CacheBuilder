# CacheBuilder – Deployment auf `cachebuilder.de` (Apache + PHP 8.3.6 + SQLite)

## Voraussetzungen auf dem Server
- Apache 2.4 mit aktivierten Modulen: `rewrite`, `headers`, `ssl`
- PHP **8.3.6** mit Erweiterungen: `pdo_sqlite`, `sqlite3`, `mbstring`, `xml`, `curl`, `zip`, `fileinfo`, `openssl`
- Composer 2.x
- Node.js 20+ (nur zum Bauen des Frontends beim Deploy – läuft danach nicht dauerhaft)
- Certbot (Let's Encrypt) für HTTPS (Pflicht für Smartphone-GPS & Kamera-QR-Scanner!)

## Erstinstallation (einmalig per SSH)

1. **Repository klonen:**
   ```bash
   sudo mkdir -p /var/www/cachebuilder
   sudo chown -R $USER:www-data /var/www/cachebuilder
   git clone https://github.com/DEIN-NAME/CacheBuilder.git /var/www/cachebuilder
   cd /var/www/cachebuilder
   ```

2. **Backend konfigurieren:**
   ```bash
   cd backend
   cp .env.example .env
   touch database/database.sqlite
   composer install --no-dev --optimize-autoloader
   php artisan key:generate
   php artisan migrate --force
   php artisan storage:link
   ```

3. **Schreibrechte für Apache setzen:**
   ```bash
   sudo chown -R www-data:www-data storage bootstrap/cache database
   sudo chmod -R 775 storage bootstrap/cache database
   ```

4. **Backend-Tests prüfen (optional, in Dev-Umgebung):**
   ```bash
   composer install
   ./vendor/bin/phpunit
   # oder: php artisan test
   composer install --no-dev --optimize-autoloader
   ```

5. **Apache-VirtualHost aktivieren:**
   ```bash
   sudo a2enmod rewrite headers ssl
   sudo cp /var/www/cachebuilder/deploy/apache-cachebuilder.de.conf /etc/apache2/sites-available/cachebuilder.de.conf
   sudo a2ensite cachebuilder.de.conf
   sudo certbot --apache -d cachebuilder.de -d www.cachebuilder.de
   sudo apache2ctl configtest && sudo systemctl reload apache2
   ```

6. **Frontend bauen & veröffentlichen:**
   ```bash
   chmod +x /var/www/cachebuilder/deploy/deploy.sh
   /var/www/cachebuilder/deploy/deploy.sh
   ```

## Spätere Updates
Nach jedem `git push` genügt auf dem Server:
```bash
/var/www/cachebuilder/deploy/deploy.sh
```

## Cronjob für Cache-Terminkalender (Laravel Scheduler)
Für Erinnerungs-Mails, verzögerte Startcodes, das Freigeben abgelaufener Reservierungen und die DSGVO-Auto-Anonymisierung genügt ein einzelner Crontab-Eintrag (als `www-data`):
```bash
sudo crontab -u www-data -e
```
Folgende Zeile hinzufügen:
```cron
* * * * * cd /var/www/cachebuilder/backend && php artisan schedule:run >> /dev/null 2>&1
```
Manueller Testlauf:
```bash
php /var/www/cachebuilder/backend/artisan bookings:process
```

## SQLite-Backup
Einfach regelmäßig die Datei `/var/www/cachebuilder/backend/database/database.sqlite` und den Ordner `/var/www/cachebuilder/backend/storage/app/public/` sichern.
