import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  CalendarClock,
  Users,
  Newspaper,
  Settings,
} from 'lucide-react';
import { useApp } from '../../store/AppContext';

export function BottomNav() {
  const { pendingBookingsCount } = useApp();

  const navItems = [
    { to: '/', label: 'Tổng quan', icon: LayoutDashboard, end: true },
    {
      to: '/bookings',
      label: 'Đặt lịch',
      icon: CalendarClock,
      badge: pendingBookingsCount,
    },
    { to: '/customers', label: 'Khách hàng', icon: Users },
    { to: '/news', label: 'Tin tức', icon: Newspaper },
    { to: '/settings', label: 'Cài đặt', icon: Settings },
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
                `relative flex flex-col items-center justify-center py-2 px-1 text-[11px] font-medium transition-colors ${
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
                    {item.badge && item.badge > 0 ? (
                      <span className="absolute -top-1 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
                        {item.badge > 9 ? '9+' : item.badge}
                      </span>
                    ) : null}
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
