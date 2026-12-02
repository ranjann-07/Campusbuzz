const mongoose = require('mongoose');
const mysql = require('mysql2/promise');
const path = require('path');
const fs = require('fs');
const zlib = require('zlib');
const initialData = require('./seedData');
const { Counter } = require('../models');
const { seedDatabaseIfNeeded } = require('../scripts/seedMongo');

let dbMode = 'disconnected'; // 'mysql' | 'mongodb' | 'memory' | 'disconnected'
let mysqlPool = null;
let mysqlVersion = null;
let dbInitPromise = null;

// Persistent local snapshot only used for non-production fallback when MONGODB_URI is unset
const LOCAL_STORAGE_PATH = path.join(__dirname, '../data/local_db.json');
let memoryDb = { ...initialData };

function ensureDir(filePath) {
  const dirname = path.dirname(filePath);
  if (!fs.existsSync(dirname)) {
    fs.mkdirSync(dirname, { recursive: true });
  }
}

function loadLocalDb() {
  ensureDir(LOCAL_STORAGE_PATH);
  try {
    const seedGzPath = path.join(__dirname, '../data/mongo_seed.json.gz');
    if (fs.existsSync(seedGzPath)) {
      const rawBuf = zlib.gunzipSync(fs.readFileSync(seedGzPath));
      const snap = JSON.parse(rawBuf.toString('utf8'));
      memoryDb = {
        ...initialData,
        ...snap
      };
      return;
    }
  } catch (err) {
    console.warn('⚠️ Could not read compressed seed snapshot:', err.message);
  }

  if (fs.existsSync(LOCAL_STORAGE_PATH)) {
    try {
      const content = fs.readFileSync(LOCAL_STORAGE_PATH, 'utf8');
      memoryDb = JSON.parse(content);
    } catch {
      memoryDb = JSON.parse(JSON.stringify(initialData));
    }
  }
}

function saveLocalDb() {
  try {
    ensureDir(LOCAL_STORAGE_PATH);
    fs.writeFileSync(LOCAL_STORAGE_PATH, JSON.stringify(memoryDb, null, 2), 'utf8');
  } catch (err) {
    console.error('Error saving local db snapshot:', err.message);
  }
}

async function getNextId(seqName) {
  if (dbMode === 'mongodb') {
    const doc = await Counter.findByIdAndUpdate(
      seqName,
      { $inc: { seq: 1 } },
      { upsert: true, new: true }
    );
    return doc.seq;
  }
  const list = memoryDb[seqName] || [];
  const max = list.reduce((acc, item) => Math.max(acc, Number(item.id) || 0), 0);
  return max + 1;
}

async function ensureMysqlSchemaUpgrades() {
  if (!mysqlPool) return;
  const dbName = process.env.MYSQL_DATABASE || 'campusbuzz_db';
  const [cols] = await mysqlPool.query(
    "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'students' AND COLUMN_NAME = 'verification_status'",
    [dbName]
  );
  if (cols.length === 0) {
    await mysqlPool.query(
      "ALTER TABLE students ADD COLUMN verification_status ENUM('verified','pending','rejected') NOT NULL DEFAULT 'verified' AFTER account_status"
    );
  }
}

async function initDB() {
  if (dbInitPromise) return dbInitPromise;

  dbInitPromise = (async () => {
    const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;
    const forceMysql = process.env.DB_DRIVER === 'mysql';
    const hasMysqlConfig = Boolean(process.env.MYSQL_HOST || forceMysql);
    const isProd = process.env.NODE_ENV === 'production';

    if (forceMysql || (!mongoUri && hasMysqlConfig)) {
      try {
        const mysqlHost = process.env.MYSQL_HOST === 'localhost' ? '127.0.0.1' : process.env.MYSQL_HOST || '127.0.0.1';
        mysqlPool = mysql.createPool({
          host: mysqlHost,
          port: Number(process.env.MYSQL_PORT || 3306),
          user: process.env.MYSQL_USER || 'root',
          password: process.env.MYSQL_PASSWORD || '',
          database: process.env.MYSQL_DATABASE || 'campusbuzz_db',
          waitForConnections: true,
          connectionLimit: 10,
          dateStrings: true
        });
        const [rows] = await mysqlPool.query('SELECT VERSION() AS version');
        mysqlVersion = rows?.[0]?.version || '8.0';
        await ensureMysqlSchemaUpgrades();
        dbMode = 'mysql';
        console.log(`✅ Connected to MySQL (${mysqlVersion}) database: ${process.env.MYSQL_DATABASE || 'campusbuzz_db'}`);
        return;
      } catch (err) {
        console.error('❌ MySQL connection error:', err.message);
        mysqlPool = null;
        if (isProd && !mongoUri) {
          dbMode = 'disconnected';
          return;
        }
      }
    }

    if (!mongoUri) {
      if (isProd) {
        dbMode = 'disconnected';
        console.error('❌ MONGODB_URI or MYSQL_HOST is required in production environment.');
        return;
      }
      loadLocalDb();
      dbMode = 'memory';
      console.warn('⚠️ MONGODB_URI and MySQL unavailable. Running in local fallback snapshot mode (dev only).');
      return;
    }

    try {
      console.log('🔌 Connecting to MongoDB Atlas...');
      // Tuned for long-running Express server on Render against Atlas M0/Flex limits
      await mongoose.connect(mongoUri, {
        dbName: process.env.MONGODB_DB_NAME || 'campusbuzz_db',
        maxPoolSize: 20, // Safe headroom for concurrent requests within M0 connection caps
        minPoolSize: 2, // Keep minimal warm connections without starving free-tier limits
        maxIdleTimeMS: 300000, // Recycle idle sockets after 5 minutes
        connectTimeoutMS: 10000,
        socketTimeoutMS: 30000,
        serverSelectionTimeoutMS: 5000
      });

      dbMode = 'mongodb';
      console.log('✅ Connected to MongoDB Atlas successfully!');

      mongoose.connection.on('disconnected', () => {
        console.warn('⚠️ MongoDB Atlas connection lost.');
        dbMode = 'disconnected';
      });
      mongoose.connection.on('reconnected', () => {
        console.log('🔄 MongoDB Atlas reconnected.');
        dbMode = 'mongodb';
      });

      // Run seed asynchronously in background so Render health check succeeds rapidly on boot
      seedDatabaseIfNeeded().catch((seedErr) => {
        console.error('⚠️ Background MongoDB seed warning:', seedErr.message);
      });
    } catch (err) {
      console.error('❌ MongoDB Atlas connection error:', err.message);
      if (isProd) {
        dbMode = 'disconnected';
      } else {
        loadLocalDb();
        dbMode = 'memory';
        console.warn('⚠️ Falling back to local snapshot mode in development.');
      }
    }
  })();

  return dbInitPromise;
}

module.exports = {
  initDB,
  getDbMode: () => dbMode,
  getMysqlPool: () => mysqlPool,
  getMysqlVersion: () => mysqlVersion,
  isMysqlConnected: () => dbMode === 'mysql' && Boolean(mysqlPool),
  isMongoConnected: () => dbMode === 'mongodb' && mongoose.connection.readyState === 1,
  getMemoryDb: () => memoryDb,
  saveLocalDb,
  getNextId
};
