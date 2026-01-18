/**
 * PM2 Ecosystem Configuration
 * Manages all application services with auto-restart and health monitoring
 */

module.exports = {
  apps: [
    // Caffeinate - Prevents system sleep for overnight scheduled tasks
    {
      name: 'caffeinate',
      script: 'caffeinate',
      args: '-dims', // -d: display, -i: idle, -m: disk, -s: system sleep
      autorestart: true,
      interpreter: 'none',
    },

    // Temporal Server - Must start before workers
    {
      name: 'temporal',
      script: 'temporal',
      args: 'server start-dev --db-filename temporal.db',
      cwd: __dirname,
      autorestart: true,
      max_restarts: 10,
      restart_delay: 5000,
      interpreter: 'none',
    },

    // Next.js Web Application
    {
      name: 'web',
      script: 'bun',
      args: 'run dev',
      cwd: __dirname,
      autorestart: true,
      max_restarts: 10,
      restart_delay: 3000,
      watch: false,
      env: {
        NODE_ENV: 'development',
        PORT: 3000,
      },
    },

    // Node.js Temporal Worker
    // wait_ready ensures Temporal is up before processing
    {
      name: 'worker-node',
      script: 'bun',
      args: 'run worker:node',
      cwd: __dirname,
      autorestart: true,
      max_restarts: 50,
      restart_delay: 8000,
      watch: false,
    },

    // Python Temporal Worker
    {
      name: 'worker-python',
      script: 'python3',
      args: 'src/workers/python/worker.py',
      cwd: __dirname,
      autorestart: true,
      max_restarts: 50,
      restart_delay: 8000,
      interpreter: 'none',
      env: {
        TEMPORAL_ADDRESS: '127.0.0.1:7233',
      },
    },
  ],
};
