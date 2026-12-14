import React, { useState } from 'react';
import { LogOut, ShieldCheck } from 'lucide-react';
import { glowApi } from '../lib/api';
import type { GlowUserProfile, UserDashboardState } from '../types/glow';
import { UgandaFlag } from './UgandaFlag';

interface ProfileViewProps {
  user: GlowUserProfile;
  onUpdated: (state: UserDashboardState, message: string) => void;
  onLoggedOut: () => void;
  onOpenAdmin: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  onUpdated,
  onLoggedOut,
  onOpenAdmin,
}) => {
  const [fullName, setFullName] = useState(user.fullName);
  const [email, setEmail] = useState(user.email || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const nextState = await glowApi.updateProfile({ fullName, email });
      onUpdated(nextState, 'Profile details updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    await glowApi.logout();
    onLoggedOut();
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs tracking-[0.18em] text-[#991B1B] uppercase">Mine &amp; Security</p>
        <h1 className="font-display text-2xl sm:text-3xl text-[#1A1111] tracking-tight mt-1">
          Account &amp; Recovery Settings
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-3xl bg-white border border-[#F2DADA] p-6 shadow-xs">
          <h2 className="font-display text-lg text-[#1A1111] mb-4">Personal Details</h2>

          {error && (
            <div className="mb-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#B91C1C]">
              {error}
            </div>
          )}

          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label htmlFor="prof-name" className="block text-xs text-[#5A4747] mb-1.5">
                Full name
              </label>
              <input
                id="prof-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full h-12 px-4 rounded-xl bg-[#FFF8F8] border border-[#F2DADA] text-sm text-[#1A1111] focus:outline-none focus:border-[#991B1B]"
              />
            </div>

            <div>
              <label htmlFor="prof-email" className="block text-xs text-[#5A4747] mb-1.5">
                Recovery email address
              </label>
              <input
                id="prof-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full h-12 px-4 rounded-xl bg-[#FFF8F8] border border-[#F2DADA] text-sm text-[#1A1111] placeholder:text-[#9A8181] focus:outline-none focus:border-[#991B1B]"
              />
            </div>

            <div>
              <span className="block text-xs text-[#5A4747] mb-1.5">
                Registered Phone Number
              </span>
              <div className="w-full h-12 px-4 rounded-xl bg-[#FDF2F2] border border-[#F2DADA] text-sm text-[#1A1111] flex items-center gap-2.5 tabular-nums">
                <UgandaFlag className="w-6 h-4" />
                <span>
                  {user.countryCode} {user.phone}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="min-h-[48px] px-6 rounded-xl glow-primary-gradient hover:brightness-110 text-white text-sm transition-all duration-150 cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </form>
        </section>

        <section className="lg:col-span-5 rounded-3xl bg-white border border-[#F2DADA] p-6 flex flex-col justify-between gap-6 shadow-xs">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FCE8E8] flex items-center justify-center">
                <ShieldCheck className="w-5 h-5 text-[#991B1B]" />
              </div>
              <div>
                <h2 className="font-display text-lg text-[#1A1111]">Account Security</h2>
                <p className="text-xs text-[#6E5656]">GLOW UGANDA encrypted session active</p>
              </div>
            </div>

            <dl className="pt-4 border-t border-[#F2DADA] space-y-3 text-xs">
              <div className="flex justify-between">
                <dt className="text-[#6E5656]">Referral Code</dt>
                <dd className="tabular-nums text-[#991B1B]">{user.referralCode}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#6E5656]">Member Since</dt>
                <dd className="text-[#1A1111] tabular-nums">
                  {new Date(user.createdAt).toLocaleDateString()}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#6E5656]">Withdrawal Status</dt>
                <dd
                  className={
                    user.withdrawRestricted
                      ? 'text-[#DC2626]'
                      : user.hasVipPlan
                        ? 'text-[#15803D]'
                        : 'text-[#B45309]'
                  }
                >
                  {user.withdrawRestricted
                    ? 'Restricted'
                    : user.hasVipPlan
                      ? 'Active (VIP Holder)'
                      : 'Inactive (VIP Plan Required)'}
                </dd>
              </div>
            </dl>
          </div>

          <div className="space-y-2.5">
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                onOpenAdmin();
              }}
              className="w-full min-h-[44px] px-4 rounded-xl border border-[#F2DADA] bg-[#FFF8F8] hover:bg-[#FCE8E8] text-[#991B1B] text-xs flex items-center justify-center gap-2 transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Admin Console</span>
            </a>

            <button
              type="button"
              onClick={handleSignOut}
              className="w-full min-h-[48px] px-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign out</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
