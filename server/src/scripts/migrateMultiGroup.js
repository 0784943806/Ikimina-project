import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import { config, validateConfig } from '../config/env.js';
import { Membership } from '../models/Membership.js';

const LEGACY_INDEX = 'one_active_group_per_user';

async function main() {
  validateConfig();
  await connectDB(config.mongoUri);

  const indexes = await Membership.collection.indexes();
  const legacy = indexes.find((index) => index.name === LEGACY_INDEX);
  if (legacy) {
    await Membership.collection.dropIndex(LEGACY_INDEX);
    console.log(`Dropped index ${LEGACY_INDEX}.`);
  } else {
    console.log(`Index ${LEGACY_INDEX} is not present; nothing to drop.`);
  }

  await Membership.syncIndexes();
  console.log('Membership indexes are in sync with the current schema.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState === 1) await disconnectDB();
  });
