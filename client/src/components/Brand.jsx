import { HandCoins } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function Brand({ to = '/', compact = false, light = false }) {
  return (
    <Link to={to} className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-white shadow-sm">
        <HandCoins className="h-5 w-5" />
      </span>
      {!compact ? (
        <span className={`text-lg font-bold tracking-tight ${light ? 'text-white' : 'text-navy'}`}>
          Ibimina<span className="text-brand">.</span>
        </span>
      ) : null}
    </Link>
  );
}
