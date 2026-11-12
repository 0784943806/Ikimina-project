import { ArrowDownLeft, ArrowUpRight, Banknote, HandCoins, ReceiptText, Undo2 } from 'lucide-react';

const TYPES = {
  wallet_topup: { icon: ArrowDownLeft, tone: 'bg-emerald-50 text-success' },
  wallet_withdrawal: { icon: ArrowUpRight, tone: 'bg-amber-50 text-warning' },
  contribution: { icon: HandCoins, tone: 'bg-brand-soft text-brand' },
  loan_payout: { icon: Banknote, tone: 'bg-emerald-50 text-success' },
  loan_repayment: { icon: ArrowUpRight, tone: 'bg-amber-50 text-warning' },
  reversal: { icon: Undo2, tone: 'bg-red-50 text-danger' }
};

const SIZES = {
  sm: { shell: 'h-8 w-8', icon: 'h-4 w-4' },
  md: { shell: 'h-10 w-10', icon: 'h-5 w-5' }
};

export default function TransactionIcon({ type, size = 'md', className = '' }) {
  const meta = TYPES[type] || { icon: ReceiptText, tone: 'bg-canvas text-muted' };
  const Icon = meta.icon;
  const dimensions = SIZES[size] || SIZES.md;
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full ${dimensions.shell} ${meta.tone} ${className}`} aria-hidden="true">
      <Icon className={dimensions.icon} />
    </span>
  );
}
