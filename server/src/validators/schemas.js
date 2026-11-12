import { z } from 'zod';
import { getPasswordRequirementErrors } from '../utils/password.js';
import { INVALID_PHONE_MESSAGE, normalizeRwandanPhone } from '../utils/phone.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid identifier.');
const positiveInt = z.number().int('Enter a positive whole number.').positive('Enter a positive whole number.').refine(Number.isSafeInteger, 'Enter a positive whole number.');
const idempotencyKey = z.string().min(8).max(128).optional();

const phoneValue = z
  .string()
  .trim()
  .max(30, INVALID_PHONE_MESSAGE)
  .refine((value) => value === '' || normalizeRwandanPhone(value) !== null, INVALID_PHONE_MESSAGE)
  .transform((value) => (value === '' ? '' : normalizeRwandanPhone(value)));

const requiredPhone = phoneValue.default('');
const optionalPhone = phoneValue.optional();
const email = z.string().trim().max(200).email('Enter a valid email address.');
const personName = z
  .string()
  .trim()
  .min(2, 'Enter a valid name.')
  .max(120, 'Name is too long.')
  .regex(/^[\p{L}\p{M}][\p{L}\p{M}' .-]*$/u, 'Enter a valid name.');
const password = z
  .string()
  .max(128, 'Password is too long.')
  .superRefine((value, context) => {
    for (const message of getPasswordRequirementErrors(value)) {
      context.addIssue({ code: 'custom', message });
    }
  });
const text = (min, max, message) => z.string().trim().min(min, message).max(max, message);

export const registerSchema = z.object({
  name: personName,
  email,
  password,
  phone: requiredPhone
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password.').max(128, 'Password is too long.')
});

export const profileSchema = z.object({
  name: personName.optional(),
  phone: optionalPhone
});

export const passwordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password.').max(128, 'Password is too long.'),
  newPassword: password
});

export const createGroupSchema = z.object({
  name: text(3, 120, 'Group name must be between 3 and 120 characters.'),
  description: z.string().trim().max(1000, 'Description is too long.').optional().default(''),
  contributionAmount: positiveInt,
  contributionFrequency: z.enum(['weekly', 'monthly']).default('monthly'),
  interestRatePct: z.number().min(0).max(100),
  maxLoanMultiplier: z.number().min(0.1).max(10),
  loanTermDays: z.number().int().min(1).max(365),
  includeMemberNamesInReports: z.boolean().optional().default(false)
});

export const joinGroupSchema = z.object({
  invitationCode: z.string().trim().min(4, 'Enter the invitation code.').max(20)
});

export const updateRulesSchema = z.object({
  name: text(3, 120, 'Group name must be between 3 and 120 characters.').optional(),
  description: z.string().trim().max(1000, 'Description is too long.').optional(),
  contributionAmount: positiveInt.optional(),
  contributionFrequency: z.enum(['weekly', 'monthly']).optional(),
  interestRatePct: z.number().min(0).max(100).optional(),
  maxLoanMultiplier: z.number().min(0.1).max(10).optional(),
  loanTermDays: z.number().int().min(1).max(365).optional(),
  includeMemberNamesInReports: z.boolean().optional()
});

export const membershipRoleSchema = z.object({
  role: z.enum(['admin', 'member'])
});

export const amountSchema = z.object({
  amount: positiveInt,
  idempotencyKey
});

export const contributionPaySchema = z.object({
  idempotencyKey
});

export const loanRequestSchema = z.object({
  amount: positiveInt,
  reason: text(5, 1000, 'Explain the purpose of the loan (at least 5 characters).')
});

export const loanDecisionSchema = z
  .object({
    decision: z.enum(['approved', 'rejected']),
    reason: z.string().trim().max(500, 'Reason is too long.').optional().default('')
  })
  .superRefine((value, context) => {
    if (value.decision === 'rejected' && value.reason.length < 3) {
      context.addIssue({ code: 'custom', path: ['reason'], message: 'A rejection reason of at least 3 characters is required.' });
    }
  });

export const repaymentSchema = z.object({
  amount: positiveInt,
  idempotencyKey
});

export const problemReportSchema = z.object({
  groupId: objectId,
  category: z.enum(['contributions', 'loans', 'group_admin', 'ledger', 'account', 'other']),
  description: text(10, 3000, 'Describe the problem in at least 10 characters.')
});

export const problemReportUpdateSchema = z
  .object({
    status: z.enum(['open', 'in_review', 'resolved', 'rejected']),
    resolutionNotes: z.string().trim().max(3000, 'Resolution notes are too long.').optional().default('')
  })
  .superRefine((value, context) => {
    if (['resolved', 'rejected'].includes(value.status) && value.resolutionNotes.length < 3) {
      context.addIssue({ code: 'custom', path: ['resolutionNotes'], message: 'Resolution notes of at least 3 characters are required.' });
    }
  });

const reportingMonth = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use a valid YYYY-MM month.');

export const reportGenerateSchema = z.object({
  reportingMonth,
  language: z.enum(['en', 'rw'])
});

export const reportSaveSchema = z.object({
  reportingMonth,
  language: z.enum(['en', 'rw']),
  title: text(3, 200, 'Title must be between 3 and 200 characters.'),
  report: text(40, 8000, 'Report must be between 40 and 8000 characters.'),
  source: z.enum(['ai', 'manual']).optional()
});

export const reportUpdateSchema = z.object({
  title: text(3, 200, 'Title must be between 3 and 200 characters.'),
  report: text(40, 8000, 'Report must be between 40 and 8000 characters.')
});

export const freezeGroupSchema = z.object({
  frozen: z.boolean(),
  reason: text(3, 500, 'A reason of at least 3 characters is required.')
});

export const blockUserSchema = z.object({
  blocked: z.boolean(),
  reason: text(3, 500, 'A reason of at least 3 characters is required.')
});

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20)
});

const transactionType = z.enum(['wallet_topup', 'wallet_withdrawal', 'contribution', 'loan_payout', 'loan_repayment', 'reversal']);
const dateRange = {
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional()
};
const dateRangeValid = (value) => !value.from || !value.to || value.from <= value.to;

export const transactionQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(20),
    type: transactionType.optional(),
    reference: z.string().trim().max(100, 'Reference filter is too long.').optional(),
    groupId: objectId.optional(),
    ...dateRange
  })
  .refine(dateRangeValid, { path: ['to'], message: 'End date must be on or after the start date.' });

export const groupLedgerQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(20),
    type: transactionType.optional(),
    reference: z.string().trim().max(100, 'Reference filter is too long.').optional(),
    userId: objectId.optional(),
    ...dateRange
  })
  .refine(dateRangeValid, { path: ['to'], message: 'End date must be on or after the start date.' });

export const searchQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  search: z.string().trim().max(120, 'Search term is too long.').optional().default(''),
  status: z.string().trim().max(30).optional()
});

export const problemReportQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  status: z.enum(['open', 'in_review', 'resolved', 'rejected']).optional()
});

export const reversalSchema = z.object({
  reason: text(5, 500, 'Provide a reversal reason (at least 5 characters).')
});
