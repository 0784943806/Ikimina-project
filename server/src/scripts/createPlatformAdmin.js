import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB } from '../config/db.js';
import { config, validateConfig } from '../config/env.js';
import { User } from '../models/User.js';
import { Wallet } from '../models/Wallet.js';
import { PASSWORD_MAX_LENGTH, getPasswordRequirementErrors } from '../utils/password.js';

async function ask(question, { secret = false } = {}) {
  const rl = readline.createInterface({ input, output });
  try {
    if (secret) {
      const answer = await rl.question(question);
      return answer;
    }
    return await rl.question(question);
  } finally {
    rl.close();
  }
}

async function main() {
  validateConfig();
  await connectDB(config.mongoUri);
  const name = config.adminName || (await ask('Platform admin name: '));
  const email = config.adminEmail || (await ask('Platform admin email: '));
  const password = config.adminPassword || (await ask('Platform admin password: '));
  if (!name || !email || !password) throw new Error('Name, email, and password are required.');
  const passwordErrors = getPasswordRequirementErrors(password);
  if (password.length > PASSWORD_MAX_LENGTH) passwordErrors.push('Password is too long.');
  if (passwordErrors.length > 0) throw new Error(passwordErrors.join(' '));

  let user = await User.findOne({ email: email.toLowerCase() });
  if (user) {
    user.name = name;
    user.platformRole = 'platform_admin';
    user.status = 'active';
    user.passwordHash = await bcrypt.hash(password, 10);
    await user.save();
    if (!(await Wallet.exists({ user: user._id }))) await Wallet.create({ user: user._id, balance: 0 });
    console.log(`Updated existing account as platform admin: ${user.email}`);
  } else {
    user = await User.create({
      name,
      email: email.toLowerCase(),
      passwordHash: await bcrypt.hash(password, 10),
      platformRole: 'platform_admin'
    });
    await Wallet.create({ user: user._id, balance: 0 });
    console.log(`Created platform admin: ${user.email}`);
  }
  console.log('Store the password securely. It is not printed or saved by this script.');
}

main()
  .catch((error) => {
    console.error('Admin seed failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDB();
  });
