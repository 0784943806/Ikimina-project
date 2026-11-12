import mongoose from 'mongoose';
import { Loan } from '../models/Loan.js';
import { LoanApproval } from '../models/LoanApproval.js';
import { Membership } from '../models/Membership.js';
import { Group } from '../models/Group.js';
import { Wallet } from '../models/Wallet.js';
import { LedgerTransaction } from '../models/LedgerTransaction.js';
import { ApiError } from '../utils/ApiError.js';
import { calculateFlatInterest, isValidAmount } from '../utils/money.js';
import { addDays } from '../utils/dates.js';
import { netLedgerTotals, runIdempotent, transfer, serializeTransaction, withTransaction } from './ledgerService.js';

export async function getTotalContributed(memberId, groupId, session = null) {
  const { total } = await netLedgerTotals({ user: memberId, group: groupId }, ['contribution'], { session });
  return total;
}

export async function getLoanRepaid(loanId, session = null) {
  const objectId = mongoose.isValidObjectId(loanId) ? new mongoose.Types.ObjectId(String(loanId)) : loanId;
  const pipeline = [
    { $match: { loan: objectId, type: { $in: ['loan_repayment', 'reversal'] } } },
    {
      $group: {
        _id: null,
        total: {
          $sum: {
            $cond: [
              { $eq: ['$type', 'loan_repayment'] },
              '$amount',
              { $cond: [{ $eq: ['$metadata.originalType', 'loan_repayment'] }, { $multiply: ['$amount', -1] }, 0] }
            ]
          }
        }
      }
    }
  ];
  const aggregate = LedgerTransaction.aggregate(pipeline);
  if (session) aggregate.session(session);
  const result = await aggregate;
  return Math.max(0, result[0]?.total || 0);
}

export function deriveStatus(loan, repaidAmount, now = new Date()) {
  if (['pending_approval', 'approved', 'rejected'].includes(loan.status)) return loan.status;
  const outstanding = Math.max(0, loan.totalOwed - repaidAmount);
  if (outstanding === 0) return 'repaid';
  if (loan.dueDate && new Date(loan.dueDate) < now) return 'overdue';
  return repaidAmount > 0 ? 'partially_repaid' : loan.status === 'overdue' ? 'overdue' : 'active';
}

export async function serializeLoan(loan, { includeApprovals = false, session = null } = {}) {
  const repaid = await getLoanRepaid(loan._id, session);
  let approvals;
  if (includeApprovals) {
    const query = LoanApproval.find({ loan: loan._id }).populate('admin', 'name email').sort({ decidedAt: 1 });
    if (session) query.session(session);
    approvals = await query;
  }
  return {
    id: loan._id,
    group: loan.group,
    member: loan.member,
    principal: loan.principal,
    reason: loan.reason,
    interestRatePct: loan.interestRatePct,
    totalOwed: loan.totalOwed,
    amountRepaid: repaid,
    outstandingBalance: Math.max(0, loan.totalOwed - repaid),
    status: deriveStatus(loan, repaid),
    storedStatus: loan.status,
    dueDate: loan.dueDate,
    requestedAt: loan.requestedAt,
    approvedAt: loan.approvedAt,
    rejectedAt: loan.rejectedAt,
    rejectionReason: loan.rejectionReason,
    paidOutAt: loan.paidOutAt,
    payoutTransaction: loan.payoutTransaction,
    ...(includeApprovals ? { approvals: approvals.map((a) => ({ id: a._id, admin: a.admin, decision: a.decision, reason: a.reason, decidedAt: a.decidedAt })) } : {})
  };
}

export async function loanEligibility(userId, group) {
  const [totalContributed, loanCandidates] = await Promise.all([
    getTotalContributed(userId, group._id),
    Loan.find({
      member: userId,
      group: group._id,
      status: { $in: ['pending_approval', 'approved', 'active', 'partially_repaid', 'overdue', 'repaid'] }
    })
  ]);
  const openLoans = [];
  for (const loan of loanCandidates) {
    if (['pending_approval', 'approved'].includes(loan.status)) {
      openLoans.push(loan);
      continue;
    }
    const repaid = await getLoanRepaid(loan._id);
    if (loan.totalOwed - repaid > 0) openLoans.push(loan);
  }
  const maxByPolicy = Math.floor(totalContributed * group.maxLoanMultiplier);
  return {
    totalContributed,
    maxLoanMultiplier: group.maxLoanMultiplier,
    maxLoanByPolicy: maxByPolicy,
    poolBalance: group.poolBalance,
    maxLoan: Math.min(maxByPolicy, group.poolBalance),
    interestRatePct: group.interestRatePct,
    loanTermDays: group.loanTermDays,
    hasOpenLoan: openLoans.length > 0,
    openLoanCount: openLoans.length
  };
}

export async function requestLoan(user, group, { amount, reason }) {
  if (group.status !== 'active') throw new ApiError(409, 'This group is frozen. New loan requests are not allowed.', 'GROUP_FROZEN');
  if (!isValidAmount(amount)) throw ApiError.badRequest('Loan amount must be a positive whole RWF value.', 'INVALID_AMOUNT');
  const eligibility = await loanEligibility(user._id, group);
  if (eligibility.hasOpenLoan) {
    throw new ApiError(409, 'You already have a pending or outstanding loan. Repay it before requesting another.', 'OPEN_LOAN_EXISTS');
  }
  if (amount > eligibility.maxLoanByPolicy) {
    throw new ApiError(409, `Requested amount exceeds your policy limit of ${eligibility.maxLoanByPolicy} RWF (${eligibility.totalContributed} RWF contributed × ${group.maxLoanMultiplier}).`, 'LOAN_LIMIT_EXCEEDED', eligibility);
  }
  if (amount > eligibility.poolBalance) {
    throw new ApiError(409, 'Requested amount exceeds the group pool balance available for lending.', 'POOL_INSUFFICIENT', eligibility);
  }
  const { total } = calculateFlatInterest(amount, group.interestRatePct);
  let loan;
  try {
    loan = await Loan.create({
      group: group._id,
      member: user._id,
      principal: amount,
      reason: reason.trim(),
      status: 'pending_approval',
      interestRatePct: group.interestRatePct,
      totalOwed: total
    });
  } catch (error) {
    if (error?.code === 11000) {
      throw new ApiError(
        409,
        'You already have a pending or outstanding loan. Repay it before requesting another.',
        'OPEN_LOAN_EXISTS'
      );
    }
    throw error;
  }
  return serializeLoan(loan, { includeApprovals: true });
}

export async function listMyLoans(userId, groupId) {
  const loans = await Loan.find({ member: userId, group: groupId }).sort({ requestedAt: -1 });
  return Promise.all(loans.map((loan) => serializeLoan(loan, { includeApprovals: true })));
}

export async function listGroupLoans(groupId) {
  const loans = await Loan.find({ group: groupId })
    .populate('member', 'name email')
    .sort({ requestedAt: -1 });
  const serialized = await Promise.all(loans.map((loan) => serializeLoan(loan, { includeApprovals: true })));
  for (let i = 0; i < loans.length; i += 1) {
    serialized[i].member = loans[i].member;
  }
  return serialized;
}

async function requiredApprovals(groupId) {
  const adminCount = await Membership.countDocuments({ group: groupId, status: 'active', role: 'admin' });
  return { adminCount, required: adminCount >= 2 ? 2 : 1 };
}

export async function decideLoan(adminUser, loanId, { decision, reason }) {
  const loan = await Loan.findById(loanId);
  if (!loan) throw ApiError.notFound('Loan not found.');
  const membership = await Membership.findOne({ user: adminUser._id, group: loan.group, status: 'active', role: 'admin' });
  if (!membership) throw ApiError.forbidden('Only a group administrator can review loan requests.', 'GROUP_ADMIN_REQUIRED');
  if (String(loan.member) === String(adminUser._id)) {
    throw new ApiError(403, 'You cannot review or approve your own loan request.', 'SELF_APPROVAL_FORBIDDEN');
  }
  if (loan.status !== 'pending_approval') {
    throw new ApiError(409, `This loan is no longer pending approval (current status: ${loan.status}).`, 'LOAN_NOT_PENDING');
  }
  if (decision === 'rejected' && (!reason || reason.trim().length < 3)) {
    throw ApiError.badRequest('A rejection reason of at least 3 characters is required.', 'REJECTION_REASON_REQUIRED');
  }

  return withTransaction(async (session) => {
    const current = await Loan.findById(loanId).session(session);
    if (!current || current.status !== 'pending_approval') {
      throw new ApiError(409, 'This loan has already been processed.', 'LOAN_NOT_PENDING');
    }
    const currentMembership = await Membership.findOne({
      user: adminUser._id,
      group: current.group,
      status: 'active',
      role: 'admin'
    }).session(session);
    if (!currentMembership) throw ApiError.forbidden('Only a group administrator can review loan requests.', 'GROUP_ADMIN_REQUIRED');
    try {
      await LoanApproval.create(
        [{ loan: loanId, admin: adminUser._id, decision, reason: reason?.trim() || '' }],
        { session }
      );
    } catch (error) {
      if (error?.code === 11000) throw new ApiError(409, 'You have already reviewed this loan request.', 'DUPLICATE_APPROVAL');
      throw error;
    }
    const locked = await Loan.updateOne(
      { _id: loanId, status: 'pending_approval' },
      { $set: { updatedAt: new Date() } },
      { session }
    );
    if (!locked.matchedCount) {
      throw new ApiError(409, 'This loan has already been processed.', 'LOAN_NOT_PENDING');
    }

    if (decision === 'rejected') {
      current.status = 'rejected';
      current.rejectedAt = new Date();
      current.rejectionReason = reason.trim();
      await current.save({ session });
      return { loan: await serializeLoan(current, { includeApprovals: true, session }), disbursed: false };
    }

    const grouped = await requiredApprovals(current.group);
    const activeAdminIds = await Membership.distinct('user', {
      group: current.group,
      status: 'active',
      role: 'admin'
    }).session(session);
    const approvals = await LoanApproval.countDocuments({
      loan: loanId,
      decision: 'approved',
      admin: { $in: activeAdminIds }
    }).session(session);
    if (approvals < grouped.required) {
      return {
        loan: await serializeLoan(current, { includeApprovals: true, session }),
        disbursed: false,
        message: `Approval recorded. ${grouped.required - approvals} more independent approval(s) required.`
      };
    }

    const group = await Group.findById(current.group).session(session);
    if (!group || group.status !== 'active') throw new ApiError(409, 'The group is frozen. Payout is not allowed.', 'GROUP_FROZEN');
    const borrowerMembership = await Membership.findOne({
      user: current.member,
      group: current.group,
      status: 'active'
    }).session(session);
    if (!borrowerMembership) {
      throw new ApiError(409, 'The borrower is no longer an active member of this group. Payout is not allowed.', 'BORROWER_NOT_ACTIVE_MEMBER');
    }
    if (group.poolBalance < current.principal) {
      throw new ApiError(409, 'Approval not recorded: the group pool no longer has enough funds to pay out this loan.', 'POOL_INSUFFICIENT');
    }
    const wallet = await Wallet.findOne({ user: current.member }).session(session);
    if (!wallet) throw new ApiError(404, 'Borrower wallet not found.', 'WALLET_NOT_FOUND');

    const totalOwed = calculateFlatInterest(current.principal, current.interestRatePct).total;
    const updated = await Loan.findOneAndUpdate(
      { _id: loanId, status: 'pending_approval' },
      {
        $set: {
          status: 'active',
          totalOwed,
          approvedAt: new Date(),
          paidOutAt: new Date(),
          dueDate: addDays(new Date(), group.loanTermDays)
        }
      },
      { new: true, session }
    );
    if (!updated) throw new ApiError(409, 'This loan has already been paid out.', 'DUPLICATE_PAYOUT');

    const transaction = await transfer({
      type: 'loan_payout',
      amount: current.principal,
      source: { type: 'pool', id: group._id },
      destination: { type: 'wallet', id: wallet._id },
      group: group._id,
      user: current.member,
      initiatedBy: adminUser._id,
      loan: current._id,
      description: `Loan payout for loan ${current._id}`,
      session
    });
    updated.payoutTransaction = transaction._id;
    await updated.save({ session });
    return { loan: await serializeLoan(updated, { includeApprovals: true, session }), disbursed: true };
  });
}

export async function repayLoan(user, loanId, amount, idempotencyKey) {
  if (!isValidAmount(amount)) throw ApiError.badRequest('Repayment amount must be a positive whole RWF value.', 'INVALID_AMOUNT');
  const loan = await Loan.findById(loanId);
  if (!loan) throw ApiError.notFound('Loan not found.');
  if (String(loan.member) !== String(user._id)) throw ApiError.forbidden('You can only repay your own loans.');
  if (!['active', 'partially_repaid', 'overdue'].includes(loan.status)) {
    throw new ApiError(409, `This loan cannot be repaid in its current state (${loan.status}).`, 'LOAN_NOT_REPAYABLE');
  }
  const group = await Group.findById(loan.group);
  if (!group || group.status !== 'active') throw new ApiError(409, 'This group is frozen. Repayments are not allowed.', 'GROUP_FROZEN');
  const wallet = await Wallet.findOne({ user: user._id });
  if (!wallet) throw ApiError.notFound('Wallet not found.');

  return runIdempotent({
    userId: user._id,
    key: idempotencyKey,
    operation: 'loan_repayment',
    work: async (session) => {
      const fresh = await Loan.findById(loanId).session(session);
      if (!fresh || !['active', 'partially_repaid', 'overdue'].includes(fresh.status)) {
        throw new ApiError(409, 'This loan can no longer be repaid.', 'LOAN_NOT_REPAYABLE');
      }
      const repaid = await getLoanRepaid(loanId, session);
      const outstanding = Math.max(0, fresh.totalOwed - repaid);
      if (outstanding === 0) throw new ApiError(409, 'This loan is already fully repaid.', 'LOAN_ALREADY_REPAID');
      if (amount > outstanding) {
        throw new ApiError(409, `Repayment exceeds the outstanding balance of ${outstanding} RWF.`, 'REPAYMENT_EXCEEDS_OUTSTANDING');
      }
      const transaction = await transfer({
        type: 'loan_repayment',
        amount,
        source: { type: 'wallet', id: wallet._id },
        destination: { type: 'pool', id: group._id },
        group: group._id,
        user: user._id,
        initiatedBy: user._id,
        loan: fresh._id,
        description: `Loan repayment for loan ${fresh._id}`,
        session
      });
      const repaidAfter = repaid + amount;
      const outstandingAfter = Math.max(0, fresh.totalOwed - repaidAfter);
      fresh.status = outstandingAfter === 0 ? 'repaid' : 'partially_repaid';
      if (outstandingAfter === 0 && fresh.dueDate && new Date(fresh.dueDate) < new Date()) fresh.status = 'repaid';
      await fresh.save({ session });
      const freshWallet = await Wallet.findById(wallet._id).session(session);
      return {
        loan: await serializeLoan(fresh, { includeApprovals: true, session }),
        transaction: serializeTransaction(transaction),
        outstandingBalance: outstandingAfter,
        walletBalance: freshWallet.balance
      };
    }
  });
}

export async function reconcileLoanState(loanId, session = null) {
  const query = Loan.findById(loanId);
  if (session) query.session(session);
  const loan = await query;
  if (!loan || !loan.paidOutAt || ['pending_approval', 'approved', 'rejected'].includes(loan.status)) return loan;
  const repaid = await getLoanRepaid(loan._id, session);
  loan.status = deriveStatus({ ...loan.toObject(), status: 'active' }, repaid);
  await loan.save({ session });
  return loan;
}

export async function refreshOverdueStatuses(groupId) {
  const now = new Date();
  const loans = await Loan.find({ group: groupId, status: { $in: ['active', 'partially_repaid'] }, dueDate: { $lt: now } });
  await Promise.all(
    loans.map(async (loan) => {
      const repaid = await getLoanRepaid(loan._id);
      if (loan.totalOwed - repaid > 0) {
        loan.status = 'overdue';
        await loan.save();
      }
    })
  );
}
