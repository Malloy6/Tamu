import React from 'react';
import { ArrowLeft, CheckCircle2, Lock, ShieldCheck, Store, Truck } from 'lucide-react';
import { useApp, type PortalTab } from '../context/AppContext';
import { cn } from '../utils/cn';
import { AdminDashboard } from './AdminDashboard';
import { PortalAuthGate } from './PortalAuthGate';
import { RestaurantPortal } from './RestaurantPortal';
import { RiderPortal } from './RiderPortal';

export function PortalsView() {
  const { activePortal, setActivePortal, setActiveSection, portalSessions } = useApp();

  const portals: Array<{
    id: PortalTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'restaurant', label: 'Restaurant Kitchen', icon: Store },
    { id: 'rider', label: 'Rider Courier', icon: Truck },
    { id: 'admin', label: 'Admin Operations', icon: ShieldCheck },
  ];

  const activeSession = portalSessions[activePortal];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 pb-24 md:pb-14">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setActiveSection('home')}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl bg-white border border-[#E6E4DF] text-xs font-semibold text-[#141413] hover:border-[#141413] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Customer App</span>
          </button>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#EFECE6] rounded-xl overflow-x-auto">
          {portals.map((p) => {
            const Icon = p.icon;
            const active = activePortal === p.id;
            const signedIn = Boolean(portalSessions[p.id]);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setActivePortal(p.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer',
                  active ? 'bg-[#141413] text-[#FAF9F6]' : 'text-[#5C5A55] hover:text-[#141413]',
                )}
              >
                <Icon className={cn('w-3.5 h-3.5', active ? 'text-[#E5A00D]' : '')} />
                <span>{p.label}</span>
                {signedIn ? (
                  <CheckCircle2
                    aria-label="Signed in"
                    className={cn(
                      'w-3 h-3',
                      active ? 'text-[#4ADE80]' : 'text-[#15803D]',
                    )}
                  />
                ) : (
                  <Lock
                    aria-label="Sign in required"
                    className={cn(
                      'w-3 h-3 opacity-60',
                      active ? 'text-[#A8A49C]' : 'text-[#615F59]',
                    )}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {!activeSession ? (
        <PortalAuthGate portal={activePortal} />
      ) : (
        <>
          {activePortal === 'restaurant' && <RestaurantPortal />}
          {activePortal === 'rider' && <RiderPortal />}
          {activePortal === 'admin' && <AdminDashboard />}
        </>
      )}
    </div>
  );
}
