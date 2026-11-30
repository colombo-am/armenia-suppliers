/**
 * pm2 processes for armenia-suppliers.
 *
 *   npm install && npm run build
 *   pm2 start ecosystem.config.cjs --only armenia-suppliers-web,armenia-suppliers-build   # site on http://localhost:8766
 *   pm2 start ecosystem.config.cjs --only armenia-suppliers-collect                   # one collection now, then weekly
 *
 * The collector reads ~30,000 products from five sites (~15 min), so it never restarts on exit;
 * `cron_restart` runs it again every Monday at 06:00.
 */
module.exports = {
  apps: [
    {
      name: "armenia-suppliers-web",
      script: "serve",
      env: { PM2_SERVE_PATH: "./web", PM2_SERVE_PORT: 8766 },
    },
    {
      name: "armenia-suppliers-build",
      script: "node_modules/typescript/bin/tsc",
      args: "-p web --watch --preserveWatchOutput",
      interpreter: "node",
    },
    {
      name: "armenia-suppliers-collect",
      script: "scraper/collect.ts",
      interpreter: "node",
      autorestart: false,
      cron_restart: "0 6 * * 1",
      time: true,
    },
  ],
};
