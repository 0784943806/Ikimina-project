import crypto from 'node:crypto';

const PREFIXES = {
  wallet_topup: 'TOP',
  wallet_withdrawal: 'WDR',
  contribution: 'CON',
  loan_payout: 'LPO',
  loan_repayment: 'LRP',
  reversal: 'REV'
};

export function generateReference(type) {
  const prefix = PREFIXES[type] || 'TXN';
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export function generateInvitationCode() {
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

export function generateIdempotencyKey() {
  return crypto.randomUUID();
}
