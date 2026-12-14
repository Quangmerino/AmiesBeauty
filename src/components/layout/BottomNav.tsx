import { useMemo } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  CalendarClock,
  Users,
  Wallet,
  Settings,
} from 'lucide-react';
import { useApp } from '../../store/AppContext';
import { diffDaysFromToday, todayISO } from '../../utils/format';

export function BottomNav() {
  const { appointments, customers, packages } = useApp();
  const today = todayISO();

  const todayAppointmentsCount = useMemo(
    () =>
      appointments.filter((a) => a.date === today && a.status === 'planned').length,
    [appointments, today]
  );

  const dueRemindersCount = useMemo(() => {
    const custIds = new Set(customers.map((c) => c.id));
    return packages.filter(
      (p) =>
        custIds.has(p.customerId) &&
        p.status === 'active' &&
        p.nextDueDate &&
        p.totalSessions > p.usedSessions &&
        p.lastRemindedAt !== today &&
        diffDaysFromToday(p.nextDueDate) <= 0
    ).length;
  }, [customers, packages, today]);

  const navItems = [
    { to: '/', label: 'Tổng quan', icon: LayoutDashboard, end: true, badge: dueRemindersCount },
    { to: '/bookings', label: 'Lịch hẹn', icon: CalendarClock, badge: todayAppointmentsCount },
    { to: '/customers', label: 'Khách hàng', icon: Users, badge: 0 },
    { to: '/finance', label: 'Doanh thu', icon: Wallet, badge: 0 },
    { to: '/settings', label: 'Cài đặt', icon: Settings, badge: 0 },
  ];

  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-spa-border safe-bottom">
      <div className="max-w-lg mx-auto grid grid-cols-5">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center py-2 px-0.5 text-[10px] font-medium transition-colors ${
                  isActive
                    ? 'text-spa-rose-deep'
                    : 'text-spa-muted hover:text-spa-plum'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <div
                    className={`relative p-1.5 rounded-xl transition-colors ${
                      isActive ? 'bg-spa-rose-soft' : ''
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    {item.badge > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-spa-rose-deep text-white text-[9px] font-bold flex items-center justify-center shadow-sm">
                        {item.badge > 9 ? '9+' : item.badge}
                      </span>
                    )}
                  </div>
                  <span className="mt-0.5 truncate max-w-full">{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
