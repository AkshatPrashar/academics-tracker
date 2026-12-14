import mongoose from 'mongoose';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';

let memoryServer = null;

/** Fixed port for the embedded MongoDB so a second process (the seeder, mongosh) can reuse it. */
export const EMBEDDED_PORT = 27117;
const EMBEDDED_URI = `mongodb://127.0.0.1:${EMBEDDED_PORT}/pathway`;

async function canConnect(uri) {
  try {
    const client = new mongoose.mongo.MongoClient(uri, { serverSelectionTimeoutMS: 800 });
    await client.connect();
    await client.close();
    return true;
  } catch {
    return false;
  }
}

/**
 * Connect to MongoDB. With MONGO_URI set (Atlas, local mongod) we use it directly.
 * Without it we use an embedded MongoDB (mongodb-memory-server) on a fixed port whose data
 * lives in server/.data/mongo so it survives restarts. If one is already running (say the dev
 * server's, while you run the seeder) we simply connect to it.
 */
export async function connectDb({ uri = config.mongoUri, persist = true } = {}) {
  if (mongoose.connection.readyState === 1) return mongoose.connection;

  let target = uri;
  if (!target) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    if (persist && (await canConnect(EMBEDDED_URI))) {
      console.log(`[db] MONGO_URI not set, using the embedded MongoDB already running on :${EMBEDDED_PORT}`);
      target = EMBEDDED_URI;
    } else {
      const opts = { instance: { storageEngine: 'wiredTiger' } };
      if (persist) {
        const dbPath = fileURLToPath(new URL('../.data/mongo', import.meta.url));
        fs.mkdirSync(dbPath, { recursive: true });
        opts.instance.dbPath = dbPath;
        opts.instance.port = EMBEDDED_PORT;
        console.log(`[db] MONGO_URI not set, starting embedded MongoDB on :${EMBEDDED_PORT} (data in ${dbPath})`);
      }
      memoryServer = await MongoMemoryServer.create(opts);
      target = persist ? EMBEDDED_URI : memoryServer.getUri('pathway');
    }
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(target, { autoIndex: true });
  return mongoose.connection;
}

export async function disconnectDb() {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop({ doCleanup: false });
    memoryServer = null;
  }
}

/** Drop every collection: used by tests and the seeder. */
export async function dropAll() {
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((c) => c.drop().catch(() => {})));
}
