// JewelFlow ERP — Production PM2 Process Configuration (Hostinger VPS)
// Start with: pm2 start deploy/hostinger-vps/ecosystem.config.cjs
// Secrets are loaded ONLY from /var/www/jewelflow/backend/.env — never store them here.

module.exports = {
  apps: [
    {
      name: 'jewelflow-api',
      cwd: '/var/www/jewelflow/backend',
      script: 'server.js',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_restarts: 10,
      restart_delay: 3000,
      max_memory_restart: '512M',
      kill_timeout: 8000,
      time: true,
      env: {
        NODE_ENV: 'production',
        HOST: '127.0.0.1',
        PORT: '5000',
      },
      out_file: '/var/log/jewelflow/api-out.log',
      error_file: '/var/log/jewelflow/api-err.log',
      merge_logs: true,
    },
  ],
};
