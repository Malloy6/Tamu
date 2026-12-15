import React from 'react';
import { Compass, Heart, Home, ReceiptText, ShoppingBag, User } from 'lucide-react';
import { motion } from 'motion/react';
import { useApp, type AppSection } from '../context/AppContext';
import { formatKES } from '../shared/domain';
import { cn } from '../utils/cn';

const NAV_ITEMS: Array<{ id: AppSection; label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'explore', label: 'Explore', icon: Compass },
  { id: 'orders', label: 'Orders', icon: ReceiptText },
  { id: 'favorites', label: 'Favorites', icon: Heart },
  { id: 'profile', label: 'Profile', icon: User },
];

export function Navbar() {
  const {
    activeSection,
    setActiveSection,
    cartCount,
    cartTotals,
    setCartOpen,
  } = useApp();

  return (
    <>
      {/* Desktop Top Navigation — Strict 3-Zone Contract */}
      <header className="hidden md:block sticky top-0 z-40 bg-[#FAF9F6]/95 backdrop-blur-md border-b border-[#E6E4DF]">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single wordmark */}
          <button
            type="button"
            onClick={() => setActiveSection('home')}
            className="font-display text-2xl font-bold tracking-tight text-[#141413] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D97706]"
          >
            Tamu
          </button>

          {/* Zone 2: 5 clean single-line navigation links */}
          <nav aria-label="Primary navigation" className="flex items-center gap-7">
            {NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={cn(
                    'relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D97706]',
                    isActive
                      ? 'text-[#141413]'
                      : 'text-[#615F59] hover:text-[#141413]',
                  )}
                >
                  {item.label}
                  {isActive && (
                    <motion.span
                      layoutId="desktop-nav-underline"
                      transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                      className="absolute left-0 right-0 bottom-0 h-0.5 bg-[#D97706]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action (Cart Bag) */}
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            aria-label={`Open shopping bag with ${cartCount} items`}
            className="inline-flex items-center gap-2.5 px-4 py-2 rounded-xl bg-[#141413] text-[#FAF9F6] text-sm font-medium hover:bg-[#272725] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D97706]"
          >
            <ShoppingBag className="w-4 h-4 text-[#E5A00D]" strokeWidth={1.9} />
            <span>Bag</span>
            <motion.span
              key={cartCount}
              initial={{ scale: 0.75 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 500, damping: 24 }}
              className="tabular-nums font-mono text-xs px-1.5 py-0.5 rounded-md bg-[#E5A00D] text-[#141413] font-semibold"
            >
              {cartCount}
            </motion.span>
            {cartCount > 0 && (
              <span className="hidden lg:inline tabular-nums font-mono text-xs text-[#D6D3CD]">
                {formatKES(cartTotals.totalKES)}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Mobile Compact Header (<= 52px to stay well under 15% sticky cap) */}
      <header className="md:hidden sticky top-0 z-40 bg-[#FAF9F6]/95 backdrop-blur-md border-b border-[#E6E4DF]">
        <div className="px-4 h-[52px] flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setActiveSection('home')}
            className="font-display text-xl font-bold tracking-tight text-[#141413] whitespace-nowrap shrink-0"
          >
            Tamu
          </button>
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            aria-label={`Open shopping bag with ${cartCount} items`}
            className="inline-flex items-center gap-2 px-3 py-1.5 min-h-[40px] rounded-xl bg-[#141413] text-[#FAF9F6] text-xs font-medium whitespace-nowrap shrink-0"
          >
            <ShoppingBag className="w-4 h-4 text-[#E5A00D]" strokeWidth={1.9} />
            <span>Bag</span>
            <span className="tabular-nums font-mono px-1.5 py-0.5 rounded bg-[#E5A00D] text-[#141413] font-semibold">
              {cartCount}
            </span>
          </button>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#FAF9F6]/95 backdrop-blur-md border-t border-[#E6E4DF]"
      >
        <div className="grid grid-cols-5 h-16 px-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={cn(
                  'relative flex flex-col items-center justify-center min-h-[44px] min-w-[44px] gap-1 transition-colors',
                  isActive ? 'text-[#141413]' : 'text-[#615F59]',
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="mobile-bottom-indicator"
                    transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                    className="absolute top-0 w-8 h-0.5 bg-[#D97706] rounded-full"
                  />
                )}
                <Icon
                  className={cn('w-5 h-5', isActive ? 'text-[#D97706]' : 'text-[#615F59]')}
                  strokeWidth={isActive ? 2.2 : 1.75}
                />
                <span className="text-[11px] font-medium leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
