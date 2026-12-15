import React, { useEffect, useState } from 'react';
import {
  KeyRound,
  Lock,
  LogIn,
  ShieldCheck,
  Store,
  Truck,
  UserPlus,
} from 'lucide-react';
import { useApp, type PortalTab } from '../context/AppContext';
import { cn } from '../utils/cn';

interface DirectoryData {
  restaurants: Array<{ id: string; name: string; estate: string }>;
  riders: Array<{ id: string; name: string; plateNumber: string; zone: string }>;
  counts: {
    restaurantAccounts: number;
    riderAccounts: number;
    adminConfigured: boolean;
  };
}

export function PortalAuthGate({ portal }: { portal: PortalTab }) {
  const { restaurants, setPortalSession, showToast } = useApp();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [directory, setDirectory] = useState<DirectoryData | null>(null);
  const [loadingDir, setLoadingDir] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Login fields (Restaurant / Rider)
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Registration fields (Restaurant / Rider)
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('+254 7');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regRestaurantId, setRegRestaurantId] = useState(
    restaurants[0]?.id || 'rest-nyama-ember',
  );
  const [regRiderChoice, setRegRiderChoice] = useState<string>('new');
  const [regVehicleType, setRegVehicleType] = useState<'Motorbike' | 'Electric Bike'>('Motorbike');
  const [regPlateNumber, setRegPlateNumber] = useState('');
  const [regZone, setRegZone] = useState('Kilimani · Westlands');

  // Admin Passcode
  const [adminPasscode, setAdminPasscode] = useState('');

  useEffect(() => {
    let active = true;
    setErrorMsg(null);
    setLoadingDir(true);
    fetch('/api/auth/portal-directory')
      .then((r) => r.json())
      .then((data: DirectoryData) => {
        if (!active) return;
        setDirectory(data);
        if (data.restaurants?.length) {
          setRegRestaurantId((prev) => prev || data.restaurants[0].id);
        }
        // Default to Register tab if no operator account exists yet for this role
        if (
          (portal === 'restaurant' && data.counts.restaurantAccounts === 0) ||
          (portal === 'rider' && data.counts.riderAccounts === 0)
        ) {
          setMode('register');
        } else {
          setMode('login');
        }
      })
      .catch(() => {
        if (!active) return;
      })
      .finally(() => {
        if (active) setLoadingDir(false);
      });
    return () => {
      active = false;
    };
  }, [portal]);

  const handleOperatorLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
          expectedRole: portal,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Sign in failed.');
      }
      setPortalSession(portal, { user: body.user, token: body.token });
      setPassword('');
      showToast(`Signed in as ${body.user.name}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOperatorRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const payload: Record<string, string | undefined> = {
        role: portal,
        name: regName.trim(),
        email: regEmail.trim(),
        phone: regPhone.trim(),
        password: regPassword,
      };
      if (portal === 'restaurant') {
        payload.restaurantId = regRestaurantId;
      } else if (portal === 'rider') {
        if (regRiderChoice !== 'new') {
          payload.riderId = regRiderChoice;
        } else {
          payload.vehicleType = regVehicleType;
          payload.plateNumber = regPlateNumber.trim();
          payload.zone = regZone.trim();
        }
      }

      const res = await fetch('/api/auth/register-portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Registration failed.');
      }
      setPortalSession(portal, { user: body.user, token: body.token });
      setRegPassword('');
      showToast(`Welcome, ${body.user.name}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to register.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    const configured = directory?.counts.adminConfigured ?? false;
    const endpoint = configured ? '/api/auth/admin-login' : '/api/auth/admin-claim';
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: adminPasscode }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Authentication failed.');
      setPortalSession('admin', { user: body.user, token: body.token });
      setAdminPasscode('');
      showToast('Admin Operations Console unlocked');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to unlock.');
    } finally {
      setSubmitting(false);
    }
  };

  const portalMeta = {
    restaurant: {
      icon: Store,
      eyebrow: 'Kitchen Partner Access',
      title: 'Restaurant Portal Sign In',
      description:
        'Sign in with your partner kitchen credentials to accept orders, update prep times, and manage dishes.',
    },
    rider: {
      icon: Truck,
      eyebrow: 'Courier Fleet Access',
      title: 'Rider Portal Sign In',
      description:
        'Sign in to toggle dispatch status, claim ready pickups, share live GPS, and complete deliveries.',
    },
    admin: {
      icon: ShieldCheck,
      eyebrow: 'Operations Control',
      title: directory?.counts.adminConfigured
        ? 'Admin Operations Sign In'
        : 'Claim Admin Operations Console',
      description: directory?.counts.adminConfigured
        ? 'Enter your Admin passcode to manage catalog products, partner kitchens, fleet riders, and M-Pesa ledgers.'
        : 'First-run setup: set an Admin passcode (6+ characters) to secure the Operations Console.',
    },
  }[portal];

  const PortalIcon = portalMeta.icon;
  const kitchenOptions = directory?.restaurants || restaurants;
  const riderOptions = directory?.riders || [];

  return (
    <div className="max-w-lg mx-auto bg-white border border-[#E6E4DF] rounded-2xl p-6 sm:p-8 space-y-5 shadow-xs">
      <div className="flex items-start gap-4">
        <div className="w-12 h-12 rounded-xl bg-[#141413] text-[#E5A00D] flex items-center justify-center shrink-0">
          <PortalIcon className="w-6 h-6" />
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#B45309]">
            {portalMeta.eyebrow}
          </p>
          <h2 className="font-display text-xl font-bold text-[#141413] mt-0.5">
            {portalMeta.title}
          </h2>
          <p className="text-xs text-[#615F59] mt-1 leading-relaxed">
            {portalMeta.description}
          </p>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]"
        >
          {errorMsg}
        </div>
      )}

      {portal === 'admin' ? (
        <form onSubmit={handleAdminAuth} className="space-y-4">
          <div>
            <label
              htmlFor="admin-passcode"
              className="block text-xs font-semibold text-[#141413] mb-1.5"
            >
              Admin Passcode
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#8C8881] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="admin-passcode"
                type="password"
                required
                minLength={6}
                value={adminPasscode}
                onChange={(e) => setAdminPasscode(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full rounded-xl border border-[#E6E4DF] pl-10 pr-3.5 py-2.5 min-h-[44px] text-sm text-[#141413]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || loadingDir}
            className="w-full h-11 rounded-xl bg-[#141413] text-[#FAF9F6] text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <KeyRound className="w-4 h-4 text-[#E5A00D]" />
            <span>
              {directory?.counts.adminConfigured
                ? 'Unlock Admin Dashboard'
                : 'Set Passcode & Unlock'}
            </span>
          </button>
        </form>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F2EFE9] rounded-xl">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
              }}
              className={cn(
                'py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
                mode === 'login'
                  ? 'bg-white text-[#141413] shadow-xs'
                  : 'text-[#615F59] hover:text-[#141413]',
              )}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg(null);
              }}
              className={cn(
                'py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
                mode === 'register'
                  ? 'bg-white text-[#141413] shadow-xs'
                  : 'text-[#615F59] hover:text-[#141413]',
              )}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Create Account</span>
            </button>
          </div>

          {mode === 'login' ? (
            <form onSubmit={handleOperatorLogin} className="space-y-3.5">
              <div>
                <label
                  htmlFor="portal-login-email"
                  className="block text-xs font-semibold text-[#141413] mb-1"
                >
                  Work Email
                </label>
                <input
                  id="portal-login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={
                    portal === 'restaurant'
                      ? 'manager@nyama-and-ember.co.ke'
                      : 'courier@riders.tamu.co.ke'
                  }
                  className="w-full rounded-xl border border-[#E6E4DF] px-3.5 py-2.5 min-h-[44px] text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="portal-login-password"
                  className="block text-xs font-semibold text-[#141413] mb-1"
                >
                  Password
                </label>
                <input
                  id="portal-login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-[#E6E4DF] px-3.5 py-2.5 min-h-[44px] text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-xl bg-[#141413] text-[#FAF9F6] text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <LogIn className="w-4 h-4 text-[#E5A00D]" />
                <span>
                  {submitting
                    ? 'Signing in...'
                    : portal === 'restaurant'
                      ? 'Sign In to Restaurant Portal'
                      : 'Sign In to Rider Portal'}
                </span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleOperatorRegister} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="portal-reg-name"
                    className="block text-xs font-semibold text-[#141413] mb-1"
                  >
                    {portal === 'restaurant' ? 'Staff / Manager Name' : 'Courier Full Name'}
                  </label>
                  <input
                    id="portal-reg-name"
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder={portal === 'restaurant' ? 'Chef Wanjiru' : 'Samuel Kamau'}
                    className="w-full rounded-xl border border-[#E6E4DF] px-3 py-2.5 min-h-[42px] text-xs"
                  />
                </div>

                <div>
                  <label
                    htmlFor="portal-reg-phone"
                    className="block text-xs font-semibold text-[#141413] mb-1"
                  >
                    Kenyan Mobile (+254)
                  </label>
                  <input
                    id="portal-reg-phone"
                    type="tel"
                    required
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    placeholder="+254 712 345 678"
                    className="w-full rounded-xl border border-[#E6E4DF] px-3 py-2.5 min-h-[42px] text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="portal-reg-email"
                    className="block text-xs font-semibold text-[#141413] mb-1"
                  >
                    Work Email
                  </label>
                  <input
                    id="portal-reg-email"
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder={
                      portal === 'restaurant'
                        ? 'kitchen@tamu.co.ke'
                        : 'rider@tamu.co.ke'
                    }
                    className="w-full rounded-xl border border-[#E6E4DF] px-3 py-2.5 min-h-[42px] text-xs"
                  />
                </div>

                <div>
                  <label
                    htmlFor="portal-reg-password"
                    className="block text-xs font-semibold text-[#141413] mb-1"
                  >
                    Password (6+ chars)
                  </label>
                  <input
                    id="portal-reg-password"
                    type="password"
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full rounded-xl border border-[#E6E4DF] px-3 py-2.5 min-h-[42px] text-xs"
                  />
                </div>
              </div>

              {portal === 'restaurant' ? (
                <div>
                  <label
                    htmlFor="portal-reg-kitchen"
                    className="block text-xs font-semibold text-[#141413] mb-1"
                  >
                    Assigned Partner Kitchen
                  </label>
                  <select
                    id="portal-reg-kitchen"
                    value={regRestaurantId}
                    onChange={(e) => setRegRestaurantId(e.target.value)}
                    className="w-full rounded-xl border border-[#E6E4DF] px-3 py-2.5 min-h-[42px] text-xs bg-white"
                  >
                    {kitchenOptions.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.estate})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label
                      htmlFor="portal-reg-rider-profile"
                      className="block text-xs font-semibold text-[#141413] mb-1"
                    >
                      Courier Fleet Assignment
                    </label>
                    <select
                      id="portal-reg-rider-profile"
                      value={regRiderChoice}
                      onChange={(e) => setRegRiderChoice(e.target.value)}
                      className="w-full rounded-xl border border-[#E6E4DF] px-3 py-2.5 min-h-[42px] text-xs bg-white"
                    >
                      <option value="new">Register a new courier bike & profile</option>
                      {riderOptions.map((r) => (
                        <option key={r.id} value={r.id}>
                          Link to {r.name} ({r.plateNumber} · {r.zone})
                        </option>
                      ))}
                    </select>
                  </div>

                  {regRiderChoice === 'new' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label
                          htmlFor="portal-reg-vehicle"
                          className="block text-[11px] font-semibold text-[#141413] mb-1"
                        >
                          Vehicle
                        </label>
                        <select
                          id="portal-reg-vehicle"
                          value={regVehicleType}
                          onChange={(e) =>
                            setRegVehicleType(e.target.value as 'Motorbike' | 'Electric Bike')
                          }
                          className="w-full rounded-xl border border-[#E6E4DF] px-2.5 py-2 text-xs bg-white"
                        >
                          <option value="Motorbike">Motorbike</option>
                          <option value="Electric Bike">Electric Bike</option>
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="portal-reg-plate"
                          className="block text-[11px] font-semibold text-[#141413] mb-1"
                        >
                          Number Plate
                        </label>
                        <input
                          id="portal-reg-plate"
                          type="text"
                          required
                          value={regPlateNumber}
                          onChange={(e) => setRegPlateNumber(e.target.value)}
                          placeholder="KMFJ 309P"
                          className="w-full rounded-xl border border-[#E6E4DF] px-2.5 py-2 text-xs font-mono uppercase"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="portal-reg-zone"
                          className="block text-[11px] font-semibold text-[#141413] mb-1"
                        >
                          Primary Zone
                        </label>
                        <input
                          id="portal-reg-zone"
                          type="text"
                          value={regZone}
                          onChange={(e) => setRegZone(e.target.value)}
                          placeholder="Kilimani · Westlands"
                          className="w-full rounded-xl border border-[#E6E4DF] px-2.5 py-2 text-xs"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-xl bg-[#141413] text-[#FAF9F6] text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <UserPlus className="w-4 h-4 text-[#E5A00D]" />
                <span>
                  {submitting ? 'Creating account...' : 'Create Account & Enter Portal'}
                </span>
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
}
