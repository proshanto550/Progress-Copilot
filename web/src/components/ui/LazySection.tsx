import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';

/**
 * CardSkeleton — shimmer placeholder matching Deep Forest & Sage Mint surfaces.
 */
export function CardSkeleton({
  heightClass = 'h-44',
  className = '',
}: {
  heightClass?: string;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-[#6B7F67]/30 dark:border-[#6B7F67]/15 bg-white/80 dark:bg-[#1E3A2E]/55 p-5 overflow-hidden ${heightClass} ${className}`}
    >
      <div className="h-4 w-1/3 rounded-lg skeleton-shimmer mb-3" />
      <div className="h-3 w-2/3 rounded-lg skeleton-shimmer mb-4" />
      <div className="h-20 w-full rounded-xl skeleton-shimmer" />
    </div>
  );
}

/**
 * PageSkeleton — full-page Suspense fallback when lazy-loading route chunks.
 */
export function PageSkeleton() {
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#6B7F67]/30 dark:border-[#6B7F67]/15 bg-white/80 dark:bg-[#1E3A2E]/55 p-6">
        <div className="h-6 w-52 rounded-lg skeleton-shimmer mb-2" />
        <div className="h-3.5 w-80 max-w-full rounded-lg skeleton-shimmer" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <CardSkeleton heightClass="h-56" />
        <CardSkeleton heightClass="h-56" />
      </div>
      <CardSkeleton heightClass="h-64" />
    </div>
  );
}

/**
 * LazyBox — smooth scroll-triggered animated loader for cards, charts, and sections.
 * Shows a subtle Forest/Mint shimmer skeleton until the element enters the viewport,
 * then smoothly reveals with opacity, vertical lift, and subtle scale animation.
 */
export function LazyBox({
  children,
  skeletonHeight = 'h-44',
  className = '',
  delay = 0,
}: {
  children: ReactNode;
  skeletonHeight?: string;
  className?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '80px 0px', threshold: 0.05 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={className}>
      {visible ? (
        <motion.div
          initial={{ opacity: 0, y: 22, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
        >
          {children}
        </motion.div>
      ) : (
        <CardSkeleton heightClass={skeletonHeight} />
      )}
    </div>
  );
}
