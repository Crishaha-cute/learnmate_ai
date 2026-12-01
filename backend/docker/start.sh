#!/usr/bin/env bash
set -euo pipefail

PORT="${PORT:-80}"

# Configure Apache to listen on Render's assigned PORT
sed -i "s/Listen 80/Listen ${PORT}/g" /etc/apache2/ports.conf
sed -i "s/:80>/:${PORT}>/g" /etc/apache2/sites-available/000-default.conf

# Ensure writable directories for www-data
chown -R www-data:www-data /var/www/html/storage /var/www/html/bootstrap/cache

# Clear any stale cached config from build time, then cache runtime config
php artisan config:clear
php artisan config:cache
php artisan route:cache
php artisan view:cache

# Create storage symlink if not present and run database migrations
php artisan storage:link || true
php artisan migrate --force

exec apache2-foreground
