#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
echo "==> Deploying CacheBuilder from ${ROOT_DIR}"

cd "${ROOT_DIR}"
git pull --ff-only

echo "==> Installing PHP dependencies & migrating SQLite"
cd "${ROOT_DIR}/backend"
composer install --no-dev --optimize-autoloader --no-interaction
php artisan migrate --force
php artisan storage:link || true
php artisan config:cache
php artisan route:cache

echo "==> Building React/TypeScript frontend (API mode)"
cd "${ROOT_DIR}/frontend"
npm ci
VITE_STORAGE_MODE=api VITE_API_BASE_URL=/api npm run build

echo "==> Publishing frontend assets into backend/public"
rm -rf "${ROOT_DIR}/backend/public/assets"
cp -r "${ROOT_DIR}/frontend/dist/assets" "${ROOT_DIR}/backend/public/assets"
cp "${ROOT_DIR}/frontend/dist/index.html" "${ROOT_DIR}/backend/public/app.html"
for asset in favicon.svg manifest.webmanifest sw.js og-image.png og-image-en.png robots.txt sitemap.xml; do
  if [ -f "${ROOT_DIR}/frontend/dist/${asset}" ]; then
    cp "${ROOT_DIR}/frontend/dist/${asset}" "${ROOT_DIR}/backend/public/${asset}"
  fi
done

if [ "$(id -u)" -eq 0 ] && id -u www-data >/dev/null 2>&1; then
  echo "==> Setting www-data permissions on writable Laravel directories"
  chown -R www-data:www-data \
    "${ROOT_DIR}/backend/storage" \
    "${ROOT_DIR}/backend/bootstrap/cache" \
    "${ROOT_DIR}/backend/database"
fi

echo "==> Deployment complete!"
