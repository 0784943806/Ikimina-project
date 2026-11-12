import { connectDB, disconnectDB } from '../config/db.js';
import { config, validateConfig } from '../config/env.js';
import { Wallet } from '../models/Wallet.js';
import { Group } from '../models/Group.js';
import { walletBalanceFromLedger, poolBalanceFromLedger } from '../services/ledgerService.js';
import mongoose from 'mongoose';

async function main() {
  validateConfig();
  await connectDB(config.mongoUri);
  let mismatches = 0;
  const wallets = await Wallet.find();
  for (const wallet of wallets) {
    const derived = await walletBalanceFromLedger(wallet._id);
    if (derived !== wallet.balance) {
      mismatches += 1;
      console.log(`WALLET MISMATCH ${wallet._id}: cached=${wallet.balance} ledger=${derived}`);
    }
  }
  const groups = await Group.find();
  for (const group of groups) {
    const derived = await poolBalanceFromLedger(group._id);
    if (derived !== group.poolBalance) {
      mismatches += 1;
      console.log(`POOL MISMATCH ${group._id} (${group.name}): cached=${group.poolBalance} ledger=${derived}`);
    }
  }
  console.log(`Checked ${wallets.length} wallets and ${groups.length} groups. Mismatches: ${mismatches}`);
  if (mismatches > 0) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState === 1) await disconnectDB();
  });
