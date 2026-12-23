# Hostinger VPS Deployment Guide (Ubuntu 24.04 + MySQL 8.4 LTS + Nginx + PM2)

## 1. Prerequisites
- Ubuntu 24.04 LTS VPS
- Node.js 20+ LTS (`nvm` or NodeSource)
- MySQL Server 8.4 LTS (`127.0.0.1:3306` only — do not expose port 3306 publicly)
- Nginx + Certbot (`python3-certbot-nginx`)
- PM2 (`npm install -g pm2`)

## 2. Extract & Configure
```bash
sudo mkdir -p /var/www/jewelflow /var/log/jewelflow /var/backups/jewelflow
sudo chown -R $USER:$USER /var/www/jewelflow /var/log/jewelflow /var/backups/jewelflow

# Extract JewelFlow_ERP_Final_Complete.zip into /var/www/jewelflow
unzip JewelFlow_ERP_Final_Complete.zip -d /var/www/jewelflow
cd /var/www/jewelflow

# Configure backend production environment
cp deploy/hostinger-vps/env.production.template backend/.env
chmod 600 backend/.env
nano backend/.env
# Set strong DB_PASSWORD, 64-byte hex JWT_SECRET (`openssl rand -hex 64`), APP_URL, and CORS_ORIGINS
```

## 3. Install, Migrate & Build
```bash
cd /var/www/jewelflow/backend
npm ci --omit=dev
npm run migrate
# Run `npm run seed` ONLY for a brand-new empty database (never on an existing live DB)

cd /var/www/jewelflow/frontend
npm ci
npm run build
```

## 4. Verify Live MySQL Connectivity
```bash
cd /var/www/jewelflow
node deploy/hostinger-vps/verify_mysql_live.mjs
```

## 5. Start API with PM2
```bash
pm2 start deploy/hostinger-vps/ecosystem.config.cjs
pm2 save
pm2 startup
```

## 6. Configure Nginx & HTTPS
```bash
sudo cp deploy/hostinger-vps/nginx-jewelflow.conf.example /etc/nginx/sites-available/jewelflow
# Replace erp.yourdomain.com with your real domain
sudo nano /etc/nginx/sites-available/jewelflow
sudo ln -s /etc/nginx/sites-available/jewelflow /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d erp.yourdomain.com
```

## 7. Daily MySQL Backups
```bash
chmod +x /var/www/jewelflow/deploy/hostinger-vps/backup_mysql.sh
# Add to crontab (`crontab -e`):
# 30 2 * * * /var/www/jewelflow/deploy/hostinger-vps/backup_mysql.sh >> /var/log/jewelflow/backup.log 2>&1
```

## 8. Smoke Check
```bash
curl -fsS https://erp.yourdomain.com/api/health
```
Confirm HTTP 200 with `"db":"connected"` and `"databaseEngine":"mysql2/promise"`.
