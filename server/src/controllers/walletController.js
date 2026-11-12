import { getWalletSummary, topUp, withdraw } from '../services/walletService.js';
import { asyncHandler } from '../middleware/validate.js';

function keyFrom(req) {
  return req.headers['idempotency-key'] || req.body.idempotencyKey;
}

export const getWallet = asyncHandler(async (req, res) => {
  const summary = await getWalletSummary(req.user._id);
  res.json({ success: true, data: summary });
});

export const topup = asyncHandler(async (req, res) => {
  const result = await topUp(req.user, req.body.amount, keyFrom(req));
  res.status(201).json({ success: true, data: { ...result, simulated: true } });
});

export const withdrawFunds = asyncHandler(async (req, res) => {
  const result = await withdraw(req.user, req.body.amount, keyFrom(req));
  res.status(201).json({ success: true, data: { ...result, simulated: true } });
});
