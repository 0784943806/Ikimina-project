import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import { config, validateConfig } from '../config/env.js';
import { User } from '../models/User.js';
import { Wallet } from '../models/Wallet.js';
import { Group } from '../models/Group.js';
import { Membership } from '../models/Membership.js';
import { ContributionPeriod } from '../models/ContributionPeriod.js';
import { Contribution } from '../models/Contribution.js';
import { LedgerTransaction } from '../models/LedgerTransaction.js';
import { Loan } from '../models/Loan.js';
import { LoanApproval } from '../models/LoanApproval.js';
import { MonthlyReport } from '../models/MonthlyReport.js';
import { ProblemReport } from '../models/ProblemReport.js';
import { AuditLog } from '../models/AuditLog.js';
import { IdempotencyRecord } from '../models/IdempotencyRecord.js';

const RESET_ENV_VAR = 'RESET_DEV_ALLOW';
const EXPECTED_DB_ENV_VAR = 'RESET_DEV_EXPECTED_DB';

const MODELS = [
  { model: ProblemReport, label: 'Problem reports' },
  { model: MonthlyReport, label: 'Monthly reports' },
  { model: LoanApproval, label: 'Loan approvals' },
  { model: Loan, label: 'Loans' },
  { model: Contribution, label: 'Contributions' },
  { model: ContributionPeriod, label: 'Contribution periods' },
  { model: LedgerTransaction, label: 'Ledger transactions', options: { allowLedgerMutation: true } },
  { model: IdempotencyRecord, label: 'Idempotency records' },
  { model: AuditLog, label: 'Audit logs' },
  { model: Membership, label: 'Memberships' },
  { model: Wallet, label: 'Wallets' },
  { model: Group, label: 'Groups' },
  { model: User, label: 'Users' }
];

const PROTECTED_COLLECTIONS = new Set(['users']);
const SYSTEM_COLLECTION_PREFIX = 'system.';

function usage() {
  return [
    'Usage:',
    '  npm run reset:dev -- --dry-run   Show what would be deleted without changing data',
    '  npm run reset:dev -- --confirm   Delete the data (requires the development safeguards)',
    '',
    `Destructive reset safeguards: NODE_ENV=development, ${RESET_ENV_VAR}=true, and`,
    `${EXPECTED_DB_ENV_VAR} set to the exact connected database name.`
  ].join('\n');
}

function parseArgs(argv) {
  const dryRun = argv.includes('--dry-run');
  const confirm = argv.includes('--confirm');
  const unknown = argv.filter((arg) => !['--dry-run', '--confirm', '--help', '-h'].includes(arg));
  if (unknown.length > 0) throw new Error(`Unknown argument(s): ${unknown.join(', ')}\n\n${usage()}`);
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(usage());
    process.exit(0);
  }
  if (dryRun === confirm) throw new Error(`Choose exactly one of --dry-run or --confirm.\n\n${usage()}`);
  return { dryRun, confirm };
}

function hashFingerprint(passwordHash) {
  return crypto.createHash('sha256').update(passwordHash || '').digest('hex');
}

function formatCount(value) {
  return Number(value).toLocaleString('en-US');
}

function collectionName(model) {
  return model.collection.collectionName;
}

async function findAdmin() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  if (!email) {
    throw new Error('ADMIN_EMAIL is not configured. Refusing to identify the Platform Admin account.');
  }
  const admin = await User.findOne({ email }).select('+passwordHash').lean();
  if (!admin) {
    throw new Error(`No user was found for ADMIN_EMAIL=${email}. Nothing was changed.`);
  }
  if (admin.platformRole !== 'platform_admin') {
    throw new Error(
      `The user for ADMIN_EMAIL=${email} has platformRole "${admin.platformRole}", not "platform_admin". Nothing was changed.`
    );
  }
  if (!admin.passwordHash) {
    throw new Error(`The Platform Admin account ${email} does not have a readable password hash. Nothing was changed.`);
  }
  return admin;
}

async function findAdminWallet(adminId) {
  return Wallet.findOne({ user: adminId }).lean();
}

function buildTargets(admin, adminWallet) {
  return MODELS.map(({ model, label, options }) => {
    const name = collectionName(model);
    let filter = {};
    if (name === collectionName(User)) {
      filter = { _id: { $ne: admin._id } };
    } else if (name === collectionName(Wallet) && adminWallet) {
      filter = { _id: { $ne: adminWallet._id } };
    }
    return {
      name,
      label,
      model,
      filter,
      options: options || {},
      protected: PROTECTED_COLLECTIONS.has(name)
    };
  });
}

async function buildPlan(admin, adminWallet) {
  const db = mongoose.connection.db;
  const targets = buildTargets(admin, adminWallet);

  for (const target of targets) {
    target.count = await db.collection(target.name).countDocuments(target.filter);
  }

  const actualCollections = (await db.listCollections().toArray())
    .map((collection) => collection.name)
    .filter((name) => !name.startsWith(SYSTEM_COLLECTION_PREFIX))
    .sort();
  const knownCollections = new Set(targets.map((target) => target.name));
  const unknownCollections = actualCollections.filter((name) => !knownCollections.has(name));

  return { targets, actualCollections, unknownCollections };
}

function groupCount(targets, names) {
  return targets
    .filter((target) => names.includes(target.name))
    .reduce((total, target) => total + target.count, 0);
}

async function printPlan({ admin, adminWallet, plan }) {
  const db = mongoose.connection.db;
  const usersTarget = plan.targets.find((target) => target.name === collectionName(User));
  const groupsTarget = plan.targets.find((target) => target.name === collectionName(Group));
  const membershipTarget = plan.targets.find((target) => target.name === collectionName(Membership));
  const walletTarget = plan.targets.find((target) => target.name === collectionName(Wallet));
  const financialNames = [
    collectionName(ContributionPeriod),
    collectionName(Contribution),
    collectionName(LedgerTransaction),
    collectionName(Loan),
    collectionName(LoanApproval)
  ];
  const reportNames = [collectionName(MonthlyReport), collectionName(ProblemReport)];
  const housekeepingNames = [collectionName(AuditLog), collectionName(IdempotencyRecord)];

  console.log('');
  console.log('Ibimina development data reset');
  console.log('=============================');
  console.log(`Environment: ${config.nodeEnv}`);
  console.log(`Connected database: ${db.databaseName}`);
  console.log(`MongoDB host: ${db.client.options.hosts?.map((host) => `${host.host}:${host.port}`).join(', ') || mongoose.connection.host}`);
  console.log(`Database safeguard (${EXPECTED_DB_ENV_VAR}): ${process.env[EXPECTED_DB_ENV_VAR] || '(not set)'}`);
  console.log(`Environment safeguard (${RESET_ENV_VAR}): ${process.env[RESET_ENV_VAR] || '(not set)'}`);
  console.log('');
  console.log('Platform Admin account to preserve');
  console.log('----------------------------------');
  console.log(`  ID:       ${admin._id}`);
  console.log(`  Email:    ${admin.email}`);
  console.log(`  Name:     ${admin.name}`);
  console.log(`  Role:     ${admin.platformRole}`);
  console.log(`  Status:   ${admin.status}`);
  console.log(`  Password: existing bcrypt hash will be preserved (${admin.passwordHash.length} chars)`);
  if (adminWallet) {
    console.log(`  Wallet:   preserved (${adminWallet._id}, balance ${formatCount(adminWallet.balance)} ${adminWallet.currency})`);
  } else {
    console.log('  Wallet:   none found');
  }
  console.log('');
  console.log('Collections affected');
  console.log('--------------------');
  for (const target of [...plan.targets].sort((a, b) => a.name.localeCompare(b.name))) {
    const action = target.protected ? 'keep protected account; delete the rest' : 'delete all matching documents';
    console.log(`  ${target.name}: ${formatCount(target.count)} document(s) to delete (${action})`);
  }
  if (plan.unknownCollections.length > 0) {
    console.log('');
    console.log('Unmanaged collections (not recognized as Ibimina collections)');
    console.log('-------------------------------------------------------------');
    for (const name of plan.unknownCollections) {
      const count = await mongoose.connection.db.collection(name).countDocuments();
      console.log(`  ${name}: ${formatCount(count)} document(s) - will NOT be touched`);
    }
  }
  console.log('');
  console.log('Deletion summary');
  console.log('----------------');
  console.log(`  Users to delete:                 ${formatCount(usersTarget.count)}`);
  console.log(`  Groups to delete:                ${formatCount(groupsTarget.count)}`);
  console.log(`  Memberships to delete:           ${formatCount(membershipTarget.count)}`);
  console.log(`  Wallet records to delete:        ${formatCount(walletTarget.count)}`);
  console.log(`  Financial records to delete:     ${formatCount(groupCount(plan.targets, financialNames))}`);
  console.log(`    contribution periods:          ${formatCount(plan.targets.find((target) => target.name === collectionName(ContributionPeriod)).count)}`);
  console.log(`    contributions:                 ${formatCount(plan.targets.find((target) => target.name === collectionName(Contribution)).count)}`);
  console.log(`    ledger transactions:           ${formatCount(plan.targets.find((target) => target.name === collectionName(LedgerTransaction)).count)}`);
  console.log(`    loans:                         ${formatCount(plan.targets.find((target) => target.name === collectionName(Loan)).count)}`);
  console.log(`    loan approvals:                ${formatCount(plan.targets.find((target) => target.name === collectionName(LoanApproval)).count)}`);
  console.log(`  Monthly/problem reports:         ${formatCount(groupCount(plan.targets, reportNames))}`);
  console.log(`  Audit/idempotency records:       ${formatCount(groupCount(plan.targets, housekeepingNames))}`);
  console.log(`  Expected users remaining:        1 (${admin.email})`);
  console.log('');
}

function checkSafeguards(plan) {
  const failures = [];

  if (config.nodeEnv !== 'development') {
    failures.push(`NODE_ENV must be "development" (currently "${config.nodeEnv}").`);
  }

  if (process.env[RESET_ENV_VAR] !== 'true') {
    failures.push(`${RESET_ENV_VAR}=true must be set in the environment or server/.env.`);
  }

  const expectedDb = (process.env[EXPECTED_DB_ENV_VAR] || '').trim();
  if (!expectedDb) {
    failures.push(`${EXPECTED_DB_ENV_VAR} must be set to the exact development database name.`);
  } else if (expectedDb !== mongoose.connection.db.databaseName) {
    failures.push(
      `${EXPECTED_DB_ENV_VAR} is "${expectedDb}" but the connected database is "${mongoose.connection.db.databaseName}".`
    );
  }

  if (plan.unknownCollections.length > 0) {
    failures.push(
      `Unmanaged collection(s) detected: ${plan.unknownCollections.join(', ')}. Refusing to run because they may contain references to deleted demo data.`
    );
  }

  if (failures.length > 0) {
    throw new Error(`Destructive reset refused:\n- ${failures.join('\n- ')}`);
  }
}

async function performReset(plan, admin, adminWallet, beforeHash) {
  const session = await mongoose.startSession();
  try {
    let deleted = 0;
    await session.withTransaction(async () => {
      deleted = 0;
      for (const target of plan.targets) {
        const result = await target.model.deleteMany(target.filter, {
          ...target.options,
          session
        });
        target.deleted = result.deletedCount || 0;
        deleted += target.deleted;
      }

      await verifyReset(admin, adminWallet, beforeHash, { session });
    });

    return { deleted };
  } finally {
    await session.endSession();
  }
}

async function verifyReset(admin, adminWallet, beforeHash, { session } = {}) {
  const failures = [];
  const options = session ? { session } : {};
  const adminAfter = await User.findById(admin._id).select('+passwordHash').session(session || null).lean();

  if (!adminAfter) {
    failures.push('The Platform Admin account no longer exists.');
  } else {
    if (String(adminAfter._id) !== String(admin._id)) failures.push('The remaining Platform Admin ID changed.');
    if (adminAfter.email !== admin.email) failures.push('The Platform Admin email changed.');
    if (adminAfter.platformRole !== 'platform_admin') failures.push('The Platform Admin role was lost.');
    if (adminAfter.status !== admin.status) failures.push('The Platform Admin status changed.');
    if (hashFingerprint(adminAfter.passwordHash) !== beforeHash) failures.push('The Platform Admin password hash changed.');
  }

  const remainingUsers = await User.countDocuments({}, options);
  if (remainingUsers !== 1) failures.push(`Expected exactly 1 user to remain, found ${remainingUsers}.`);

  const expectedZeroCollections = [
    Group,
    Membership,
    Contribution,
    ContributionPeriod,
    LedgerTransaction,
    Loan,
    LoanApproval,
    MonthlyReport,
    ProblemReport,
    AuditLog,
    IdempotencyRecord
  ];
  for (const model of expectedZeroCollections) {
    const name = collectionName(model);
    const count = await model.countDocuments({}, options);
    if (count !== 0) failures.push(`${name} still contains ${count} document(s).`);
  }

  const walletCount = await Wallet.countDocuments({}, options);
  if (adminWallet) {
    const walletAfter = await Wallet.findById(adminWallet._id).session(session || null).lean();
    if (!walletAfter) failures.push('The Platform Admin wallet was deleted.');
    if (walletCount !== 1) failures.push(`Expected only the Platform Admin wallet to remain, found ${walletCount} wallet(s).`);
  } else if (walletCount !== 0) {
    failures.push(`Expected 0 wallets, found ${walletCount}.`);
  }

  const orphanChecks = [
    { model: Wallet, fields: ['user'] },
    { model: Group, fields: ['createdBy'] }
  ];
  for (const { model, fields } of orphanChecks) {
    const name = collectionName(model);
    const documents = await model.find({}, null, options).lean();
    for (const document of documents) {
      for (const field of fields) {
        const value = document[field];
        if (value && !(await User.exists({ _id: value }).session(session || null))) {
          failures.push(`${name} document ${document._id} references missing user ${value} via ${field}.`);
        }
      }
    }
  }

  if (failures.length > 0) {
    throw new Error(`Reset verification failed:\n- ${failures.join('\n- ')}`);
  }

  return {
    remainingUsers,
    remainingWallets: walletCount,
    adminEmail: adminAfter.email,
    adminRole: adminAfter.platformRole,
    adminStatus: adminAfter.status,
    passwordHashUnchanged: hashFingerprint(adminAfter.passwordHash) === beforeHash
  };
}

function printVerification(result) {
  console.log('');
  console.log('Verification');
  console.log('------------');
  console.log(`  [PASS] Exactly one user remains: ${result.remainingUsers === 1 ? 'yes' : 'no'}`);
  console.log(`  [PASS] Remaining user is the Platform Admin: ${result.adminEmail}`);
  console.log(`  [PASS] Platform Admin role: ${result.adminRole}`);
  console.log(`  [PASS] Platform Admin status: ${result.adminStatus}`);
  console.log(`  [PASS] Password hash unchanged: ${result.passwordHashUnchanged ? 'yes' : 'no'}`);
  console.log(`  [PASS] Groups, memberships, financial records, loans, approvals, reports, and housekeeping data cleared`);
  console.log(`  [PASS] Wallets remaining: ${formatCount(result.remainingWallets)} (Platform Admin wallet only)`);
  console.log(`  [PASS] No orphaned demo references found`);
}

async function main() {
  const { dryRun, confirm } = parseArgs(process.argv.slice(2));

  validateConfig();

  if (config.nodeEnv !== 'development') {
    throw new Error(`This reset is development-only. NODE_ENV is "${config.nodeEnv}". Nothing was changed.`);
  }

  await connectDB(config.mongoUri);
  const admin = await findAdmin();
  const adminWallet = await findAdminWallet(admin._id);

  if (adminWallet && adminWallet.balance !== 0) {
    throw new Error(
      `The Platform Admin wallet has a non-zero balance (${adminWallet.balance} ${adminWallet.currency}). ` +
        'Refusing to delete ledger data while a preserved wallet balance would become inconsistent. Nothing was changed.'
    );
  }

  const beforeHash = hashFingerprint(admin.passwordHash);
  const plan = await buildPlan(admin, adminWallet);
  await printPlan({ admin, adminWallet, plan });

  if (dryRun) {
    console.log('DRY RUN: no database changes were made.');
    console.log(`To perform the reset after reviewing this report, set ${RESET_ENV_VAR}=true and ${EXPECTED_DB_ENV_VAR}=${mongoose.connection.db.databaseName} in server/.env, then run:`);
    console.log('  npm run reset:dev -- --confirm');
    return;
  }

  checkSafeguards(plan);

  console.log('All safeguards passed. Starting destructive reset...');
  const { deleted } = await performReset(plan, admin, adminWallet, beforeHash);

  console.log('');
  console.log(`Deleted ${formatCount(deleted)} document(s).`);

  const verification = await verifyReset(admin, adminWallet, beforeHash);
  printVerification(verification);
  console.log('');
  console.log(`Reset complete. Only ${verification.adminEmail} remains.`);
}

main()
  .catch((error) => {
    console.error('');
    console.error('Reset failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState === 1) await disconnectDB();
  });
