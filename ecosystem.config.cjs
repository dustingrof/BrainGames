/**
 * PM2 ecosystem config – run both backend and frontend.
 * Local: pm2 start ecosystem.config.cjs
 * Cloudways: use only the "backend" app (serve frontend as static files).
 */
module.exports = {
  apps: [
    {
      name: "backend",
      cwd: "./backend",
      script: "node",
      args: "src/server.js",
      env: { NODE_ENV: "development" },
      env_production: { NODE_ENV: "production" },
    },
    {
      name: "frontend",
      cwd: "./frontend",
      script: "npm",
      args: "run dev",
      env: { NODE_ENV: "development" },
      interpreter: "none",
    },
  ],
};
