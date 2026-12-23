import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { checkDbHealth } from './db/pool.js';
import { socketHub } from './shared/ws/socketServer.js';

async function bootstrap() {
  const dbOk = await checkDbHealth();
  if (!dbOk) {
    console.error('❌ Cannot connect to MySQL database. Verify DB_HOST/DB_PORT/DB_NAME.');
    process.exit(1);
  }

  const app = createApp();
  const server = http.createServer(app);
  socketHub.attach(server);

  server.listen(env.PORT, () => {
    console.log(`🌸 Sakura Japanese Backend API running on http://localhost:${env.PORT}`);
    console.log(`🔌 WebSocket endpoint ready at ws://localhost:${env.PORT}/ws`);
  });
}

bootstrap();
