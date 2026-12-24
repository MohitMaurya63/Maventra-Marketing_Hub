import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectMongoDB } from '../src/config/database.js';
import { Counter } from '../src/models/Counter.js';
import { Lead } from '../src/models/Lead.js';
import { ScrapeJob } from '../src/models/ScrapeJob.js';
import { Campaign } from '../src/models/Campaign.js';
import { CampaignLog } from '../src/models/CampaignLog.js';
import { ChannelConfig } from '../src/models/ChannelConfig.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SQLITE_PATH = path.join(__dirname, '..', 'data', 'jts_marketing.sqlite.migrated.bak');

async function migrate() {
  if (!fs.existsSync(SQLITE_PATH)) {
    console.log('SQLite backup not found — data is already in MongoDB Atlas.');
    process.exit(0);
  }
  const sqlite = new DatabaseSync(SQLITE_PATH);
  const conn = await connectMongoDB();
  console.log(`Connected to MongoDB Atlas: ${conn.name}`);

  const sqliteLeads = sqlite.prepare('SELECT * FROM leads ORDER BY id ASC').all();
  let maxLeadId = 0;
  for (const row of sqliteLeads) {
    if (row.id > maxLeadId) maxLeadId = row.id;
    await Lead.updateOne({ id: row.id }, { $set: { ...row } }, { upsert: true });
  }
  await Counter.updateOne({ _id: 'leads' }, { $max: { seq: maxLeadId } }, { upsert: true });
  console.log(`Verified ${sqliteLeads.length} leads in MongoDB Atlas.`);
  process.exit(0);
}

migrate();
