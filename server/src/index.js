import { createApp } from './app.js';
import { connectDb, disconnectDb } from './db.js';
import { config } from './config.js';

const app = createApp();
await connectDb();
const server = app.listen(config.port, () => {
  console.log(`[api] listening on http://localhost:${config.port} (${config.nodeEnv})`);
});

let closing = false;
async function shutdown(signal) {
  if (closing) return;
  closing = true;
  console.log(`[api] ${signal} received, shutting down`);
  server.close();
  try {
    await disconnectDb();
  } finally {
    process.exit(0);
  }
}
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => shutdown(sig));
