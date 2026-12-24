module.exports = {
  apps: [
    {
      name: 'maventra-marketing-hub',
      cwd: './backend',
      script: 'src/server.js',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '750M',
      env: {
        NODE_ENV: 'production',
        PORT: 5080,
      },
    },
  ],
};
