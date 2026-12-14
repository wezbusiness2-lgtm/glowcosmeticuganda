import React, { useState } from 'react';
import {
  Bell,
  HelpCircle,
  Home,
  Menu,
  Package,
  Receipt,
  ShieldCheck,
  User,
  Users,
  X,
} from 'lucide-react';
import type { NavTab } from '../types/glow';

interface BottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
}

const NAV_ITEMS: {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'plans', label: 'Product', icon: Package },
  { id: 'team', label: 'Team', icon: Users },
  { id: 'help', label: 'Help', icon: HelpCircle },
  { id: 'profile', label: 'Mine', icon: User },
];

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onSelectTab }) => {
  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#F2DADA]"
    >
      <div className="max-w-md mx-auto px-2 py-1.5 grid grid-cols-5 items-center gap-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`min-h-[46px] px-1 py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                isActive ? 'text-[#991B1B]' : 'text-[#6E5656] hover:text-[#1A1111]'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

export const TopHeader: React.FC<{
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenNotifications: () => void;
  onOpenHistory: () => void;
  onOpenAdmin: () => void;
  notificationsCount: number;
}> = ({
  activeTab,
  onSelectTab,
  onOpenNotifications,
  onOpenHistory,
  onOpenAdmin,
  notificationsCount,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#F2DADA]">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-14 flex items-center justify-between gap-4 md:gap-8">
          {/* Left: Menu drawer button (mobile) + Brand Lockup (desktop) */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden w-11 h-11 -ml-2 rounded-xl flex items-center justify-center text-[#5A4747] hover:bg-[#FDF2F2] cursor-pointer"
            >
              <Menu className="w-6 h-6" />
            </button>

            <button
              type="button"
              onClick={() => onSelectTab('home')}
              className="hidden md:flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="w-9 h-9 rounded-xl overflow-hidden bg-[#FCE8E8] border border-[#F2DADA] flex items-center justify-center shrink-0">
                <img
                  src="/src/assets/images/glow_vitamin_c_serum_1797237758880.jpg"
                  alt="GLOW UGANDA Skincare"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </span>
              <span className="font-display text-base tracking-[0.08em] text-[#991B1B]">
                GLOW UGANDA
              </span>
            </button>
          </div>

          {/* Center: Mobile Brand Lockup / Desktop Nav Links */}
          <button
            type="button"
            onClick={() => onSelectTab('home')}
            className="md:hidden flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="w-9 h-9 rounded-xl overflow-hidden bg-[#FCE8E8] border border-[#F2DADA] flex items-center justify-center shrink-0">
              <img
                src="/src/assets/images/glow_vitamin_c_serum_1797237758880.jpg"
                alt="GLOW UGANDA Skincare"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </span>
            <span className="flex flex-col items-start leading-none">
              <span className="font-display text-lg tracking-[0.06em] text-[#991B1B]">
                GLOW
              </span>
              <span className="text-[9px] tracking-[0.26em] text-[#6E5656] mt-0.5">
                UGANDA
              </span>
            </span>
          </button>

          <nav aria-label="Desktop navigation" className="hidden md:flex items-center gap-7">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`text-sm py-1.5 border-b-2 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'text-[#991B1B] border-[#991B1B]'
                      : 'text-[#6E5656] border-transparent hover:text-[#1A1111]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right: Notification Bell */}
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="Open notifications and all account activities"
            className="relative w-11 h-11 -mr-1 rounded-xl flex items-center justify-center text-[#5A4747] hover:bg-[#FDF2F2] transition-colors shrink-0 cursor-pointer"
          >
            <Bell className="w-5 h-5" />
            {notificationsCount > 0 && (
              <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-[#DC2626]" />
            )}
          </button>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="w-72 max-w-[85vw] bg-white h-full border-r border-[#F2DADA] p-5 flex flex-col justify-between shadow-2xl"
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-xl overflow-hidden bg-[#FCE8E8] border border-[#F2DADA] flex items-center justify-center">
                    <img
                      src="/src/assets/images/glow_vitamin_c_serum_1797237758880.jpg"
                      alt="GLOW UGANDA"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </span>
                  <div>
                    <p className="font-display text-sm text-[#991B1B]">GLOW UGANDA</p>
                    <p className="text-[11px] text-[#6E5656]">Premium Beauty &amp; Skincare</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close menu"
                  className="w-9 h-9 rounded-xl bg-[#FDF2F2] flex items-center justify-center text-[#5A4747] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectTab(item.id);
                        setDrawerOpen(false);
                      }}
                      className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#FCE8E8] text-[#991B1B]'
                          : 'text-[#3F2E2E] hover:bg-[#FDF6F6]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenHistory();
                  }}
                  className="w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm text-[#3F2E2E] hover:bg-[#FDF6F6] cursor-pointer"
                >
                  <Receipt className="w-4 h-4 text-[#991B1B] shrink-0" />
                  <span>Transaction History</span>
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                onOpenAdmin();
              }}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#F2DADA] bg-[#FFF8F8] hover:bg-[#FCE8E8] text-xs text-[#991B1B] flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Admin Console</span>
            </button>
          </aside>
        </div>
      )}
    </>
  );
};
