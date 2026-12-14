import React, { useState } from 'react';
import { Award, Check, Copy, Users } from 'lucide-react';
import { GLOW_FUNDING_RULES, formatUGX } from '../data/glowPlans';
import type { GlowUserProfile, TeamMember } from '../types/glow';

interface TeamViewProps {
  user: GlowUserProfile;
  team: TeamMember[];
}

export const TeamView: React.FC<TeamViewProps> = ({ user, team }) => {
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  const totalCommission = team.reduce((sum, m) => sum + m.commissionEarned, 0);
  const inviteLink =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?ref=${user.referralCode}`
      : `https://glow-uganda.app/?ref=${user.referralCode}`;

  const handleCopy = async (text: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2200);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const levelDescriptions = [
    { tier: 1, label: 'Level 1', desc: 'Direct invitations on your link', percent: 20 },
    { tier: 2, label: 'Level 2', desc: 'Members invited by your Level 1 team', percent: 2 },
    { tier: 3, label: 'Level 3', desc: 'Members invited by your Level 2 team', percent: 1 },
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* 1. Hero Community Banner (GLOW UGANDA Skincare Beauty Edition) */}
      <section
        aria-label="GLOW UGANDA Community Referral Banner"
        className="relative rounded-3xl overflow-hidden border border-[#F2DADA] bg-[#450A0A] min-h-[188px] sm:min-h-[210px] flex items-center shadow-xs"
      >
        <img
          src="/src/assets/images/glow_body_hamper_1797240585562.jpg"
          alt="GLOW UGANDA Community Collection"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#3B0808]/95 via-[#580E0E]/85 to-[#7F1D1D]/45" />

        <div className="relative z-10 p-6 sm:p-8 max-w-xl space-y-2">
          <p className="text-[11px] sm:text-xs tracking-[0.2em] text-[#FECACA] uppercase">
            GLOW COMMUNITY
          </p>
          <h1 className="font-display text-2xl sm:text-3xl text-white leading-tight text-balance">
            Build your Glow community
          </h1>
          <p className="text-xs sm:text-sm text-[#FEE2E2] leading-relaxed">
            Invite friends, grow your team and follow your referral rewards across 20%, 2%, and 1%
            when your team deposits and buys VIP products.
          </p>
        </div>
      </section>

      {/* 2. Your Invitation Link Card */}
      <section
        aria-label="Your invitation link"
        className="rounded-3xl bg-white border border-[#F2DADA] p-5 sm:p-6 space-y-4 shadow-xs"
      >
        <div className="flex items-center gap-4">
          <span className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-[#FCE8E8] flex items-center justify-center shrink-0">
            <Users className="w-6 h-6 text-[#991B1B]" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-lg sm:text-xl text-[#1A1111]">
              Your invitation link
            </h2>
            <p className="text-xs sm:text-sm text-[#6E5656] mt-0.5">
              Share this link to invite new members
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-[#FFF8F8] border border-[#F2DADA] p-3.5 sm:p-4 flex items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-[#1A1111] tabular-nums break-all leading-snug min-w-0">
            {inviteLink}
          </p>
          <button
            type="button"
            onClick={() => handleCopy(inviteLink, 'link')}
            className="min-h-[44px] px-4 sm:px-5 rounded-xl glow-primary-gradient hover:brightness-110 text-white text-xs sm:text-sm inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-all duration-150 cursor-pointer"
          >
            {copiedType === 'link' ? (
              <>
                <Check className="w-4 h-4" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
          <p className="text-[#6E5656]">
            Invitation Code:{' '}
            <span className="text-[#991B1B] tabular-nums tracking-wider">{user.referralCode}</span>
          </p>
          <button
            type="button"
            onClick={() => handleCopy(user.referralCode, 'code')}
            className="text-[#991B1B] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            {copiedType === 'code' ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#15803D]" />
                <span className="text-[#15803D]">Code copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy code</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* 3. Team & Commission Summary Card */}
      <section
        aria-label="Team and commission totals"
        className="rounded-3xl bg-white border border-[#F2DADA] p-4 sm:p-5 shadow-xs"
      >
        <div className="grid grid-cols-2 gap-3.5 sm:gap-4">
          <div className="rounded-2xl glow-rose-surface border border-[#F2DADA] p-4 sm:p-5">
            <p className="font-display text-2xl sm:text-3xl text-[#991B1B] tabular-nums">
              {team.length}
            </p>
            <p className="mt-1.5 text-xs sm:text-sm text-[#6E5656]">Total team members</p>
          </div>

          <div className="rounded-2xl glow-rose-surface border border-[#F2DADA] p-4 sm:p-5">
            <p className="font-display text-2xl sm:text-3xl text-[#991B1B] tabular-nums">
              UGX {Math.round(totalCommission).toLocaleString('en-US')}
            </p>
            <p className="mt-1.5 text-xs sm:text-sm text-[#6E5656]">Commission credited</p>
          </div>
        </div>
      </section>

      {/* 4. Referral Levels Card */}
      <section
        aria-label="Referral levels"
        className="rounded-3xl bg-white border border-[#F2DADA] p-5 sm:p-6 space-y-4 shadow-xs"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg sm:text-xl text-[#1A1111]">Referral levels</h2>
          <span className="text-xs text-[#991B1B]">
            {GLOW_FUNDING_RULES.referralRates.map((r) => `${r.percent}%`).join(' · ')}
          </span>
        </div>

        <div className="divide-y divide-[#F5E5E5]">
          {levelDescriptions.map((lvl) => {
            const tierMembers = team.filter((m) => m.tier === lvl.tier);
            const tierCommission = tierMembers.reduce((sum, m) => sum + m.commissionEarned, 0);
            return (
              <div
                key={lvl.tier}
                className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="w-11 h-11 rounded-2xl bg-[#FCE8E8] flex items-center justify-center shrink-0">
                    <Award className="w-5 h-5 text-[#991B1B]" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm sm:text-base text-[#1A1111]">{lvl.label}</p>
                    <p className="text-xs text-[#6E5656] mt-0.5 truncate">{lvl.desc}</p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="font-display text-base sm:text-lg text-[#991B1B] tabular-nums">
                    {lvl.percent}%
                  </p>
                  <p className="text-xs text-[#6E5656] tabular-nums">
                    {tierMembers.length} · UGX {Math.round(tierCommission).toLocaleString('en-US')}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. Team Roster */}
      <section className="rounded-3xl bg-white border border-[#F2DADA] p-5 sm:p-6 shadow-xs">
        <h2 className="font-display text-lg sm:text-xl text-[#1A1111] mb-4">Team Roster</h2>
        {team.length === 0 ? (
          <div className="py-8 text-center space-y-2">
            <Users className="w-7 h-7 text-[#991B1B] mx-auto" />
            <p className="text-sm text-[#6E5656]">
              No team members joined yet. Share your invitation link above to earn 20-2-1 rewards.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#F5E5E5]">
            {team.map((member) => (
              <div
                key={member.id}
                className="py-3.5 flex items-center justify-between gap-4 text-sm"
              >
                <div>
                  <p className="text-[#1A1111]">{member.fullName}</p>
                  <p className="text-xs text-[#6E5656] tabular-nums mt-0.5">
                    Level {member.tier} · {member.phoneMasked} · {member.activePlansCount} active
                    product{member.activePlansCount === 1 ? '' : 's'}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[#15803D] tabular-nums">
                    +{formatUGX(member.commissionEarned)}
                  </p>
                  <p className="text-[11px] text-[#6E5656]">
                    Joined {new Date(member.joinedAt).toLocaleDateString()}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
