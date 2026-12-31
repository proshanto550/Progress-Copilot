import type { ReactNode } from 'react';

/**
 * DashboardCard — the shared glass card used everywhere on the
 * Dashboard and My Progress pages. Theme-aware with soft gradients,
 * distinct borders, and glowing shadows.
 */
export function DashboardCard({
  title,
  subtitle,
  action,
  children,
  className = '',
  bodyClassName = '',
}: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section
      className={
        'rounded-2xl border border-[#6B7F67]/35 dark:border-[#C7CBB8]/20 ' +
        'bg-white/80 dark:bg-[#1E3A2E]/40 dark:bg-gradient-to-br dark:from-[#1E3A2E]/50 dark:via-[#142920]/40 dark:to-[#0C1913]/50 backdrop-blur-xl ' +
        'shadow-[0_10px_28px_-10px_rgba(15,31,23,0.12)] dark:shadow-[0_16px_40px_-12px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(241,243,235,0.10)] ' +
        'p-5 sm:p-6 transition-all duration-300 hover:border-[#3E5A3F]/60 dark:hover:border-[#C7CBB8]/40 dark:hover:from-[#1E3A2E]/60 ' +
        className
      }
    >
      {(title || action) && (
        <header className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            {title && (
              <h2 className="text-base sm:text-lg font-bold text-[#0F1F17] dark:text-[#F1F3EB] tracking-tight truncate">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="text-xs text-[#3D4337] dark:text-[#C7CBB8] mt-0.5">{subtitle}</p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      <div className={'min-w-0 ' + bodyClassName}>{children}</div>
    </section>
  );
}