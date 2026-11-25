/**
 * pm2 processes for price-search.
 *
 *   npm install && npm run build
 *   pm2 start ecosystem.config.cjs --only price-search-web,price-search-build   # site on http://localhost:8766
 *   pm2 start ecosystem.config.cjs --only price-search-collect                   # one collection now, then weekly
 *
 * The collector reads ~30,000 products from five sites (~15 min), so it never restarts on exit;
 * `cron_restart` runs it again every Monday at 06:00.
 */
module.exports = {
  apps: [
    {
      name: "price-search-web",
      script: "serve",
      env: { PM2_SERVE_PATH: "./web", PM2_SERVE_PORT: 8766 },
    },
    {
      name: "price-search-build",
      script: "node_modules/typescript/bin/tsc",
      args: "-p web --watch --preserveWatchOutput",
      interpreter: "node",
    },
    {
      name: "price-search-collect",
      script: "scraper/collect.ts",
      interpreter: "node",
      autorestart: false,
      cron_restart: "0 6 * * 1",
      time: true,
    },
  ],
};
