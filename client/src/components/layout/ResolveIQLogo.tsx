import { cn } from '@/lib/utils';

export function ResolveIQLogo({
  collapsed = false,
  size = 'md',
  className,
}: {
  collapsed?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const iconDim = size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-10 w-10' : 'h-8 w-8';

  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <div
        className={cn(
          'relative flex items-center justify-center rounded-lg border border-cyan-400/25 bg-gradient-to-br from-blue-600/25 via-cyan-500/15 to-violet-600/25 shadow-glow-cyan',
          iconDim
        )}
      >
        <svg viewBox="0 0 24 24" className="h-4/6 w-4/6" fill="none">
          <path
            d="M12 3L20 7.5V16.5L12 21L4 16.5V7.5L12 3Z"
            stroke="url(#riqGrad)"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="2.6" fill="#22D3EE" />
          <path
            d="M12 6.5V9.4M12 14.6V17.5M7.2 9.2L9.7 10.7M14.3 13.3L16.8 14.8M16.8 9.2L14.3 10.7M9.7 13.3L7.2 14.8"
            stroke="#60A5FA"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <defs>
            <linearGradient id="riqGrad" x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">
              <stop stopColor="#22D3EE" />
              <stop offset="0.5" stopColor="#3B82F6" />
              <stop offset="1" stopColor="#8B5CF6" />
            </linearGradient>
          </defs>
        </svg>
      </div>
      {!collapsed && (
        <div className="flex flex-col leading-none">
          <span className="text-[15px] font-semibold tracking-tight text-white">
            Resolve<span className="text-cyan-400">IQ</span>
          </span>
          <span className="mt-0.5 text-[10px] font-medium uppercase tracking-widest text-slate-400">
            Incident Memory
          </span>
        </div>
      )}
    </div>
  );
}
