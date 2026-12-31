import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Sidebar } from './Sidebar';
import { TopNavbar } from './TopNavbar';
import { ReminderAlertModal } from './ReminderAlertModal';

export function PrivateLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();
  const isFixedViewport = location.pathname.startsWith('/dashboard/ai-assistant');

  return (
    /* Route Page Canvas (#F4F5EF light / #09130E deep dark) — distinct from Sidebar (#C7CBB8 light / #060D09 dark) */
    <div
      className={
        (isFixedViewport ? 'h-screen overflow-hidden ' : 'min-h-screen ') +
        'bg-[#F4F5EF] text-[#0F1F17] dark:bg-[#09130E] dark:text-[#F1F3EB] transition-colors duration-300'
      }
    >
      <Sidebar
        collapsed={collapsed}
        onCollapsedChange={setCollapsed}
      />

      <div
        className={
          'md:transition-[padding] md:duration-300 md:ease-[cubic-bezier(0.22,1,0.36,1)] ' +
          (isFixedViewport ? 'h-screen overflow-hidden ' : 'min-h-screen ') +
          'flex flex-col ' +
          (collapsed ? 'md:pl-[78px]' : 'md:pl-64')
        }
      >
        <TopNavbar />

        <main
          className={
            'flex-1 min-h-0 ' +
            (isFixedViewport ? 'p-4 overflow-hidden flex flex-col ' : 'px-4 sm:px-6 py-6 ') +
            'bg-[#F4F5EF] dark:bg-[#09130E] dark:bg-[radial-gradient(ellipse_at_top,rgba(62,90,63,0.18),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(30,58,46,0.22),transparent_50%)] transition-colors duration-300'
          }
        >
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className={isFixedViewport ? 'flex-1 min-h-0 flex flex-col overflow-hidden' : undefined}
          >
            <Outlet />
          </motion.div>
        </main>
        <ReminderAlertModal />
      </div>
    </div>
  );
}
