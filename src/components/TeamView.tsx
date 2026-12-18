import React, { useState } from 'react';
import { Award, Check, CheckCircle2, Copy, Lock, Trophy, Users } from 'lucide-react';
import { GLOW_FUNDING_RULES, TEAM_BONUS_MILESTONES, formatUGX } from '../data/glowPlans';
import { glowApi } from '../lib/api';
import type { GlowUserProfile, TeamMember, UserDashboardState } from '../types/glow';

interface TeamViewProps {
  user: GlowUserProfile;
  team: TeamMember[];
  teamInvestment?: number;
  claimedMilestones?: string[];
  onDashboardUpdated?: (state: UserDashboardState, message: string) => void;
}

export const TeamView: React.FC<TeamViewProps> = ({
  user,
  team,
  teamInvestment = 0,
  claimedMilestones = user.claimedMilestones || [],
  onDashboardUpdated,
}) => {
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [claimingMilestoneId, setClaimingMilestoneId] = useState<string | null>(null);
  const [milestoneError, setMilestoneError] = useState<string | null>(null);

  const totalCommission = team.reduce((sum, m) => sum + m.commissionEarned, 0);
  const inviteLink =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?ref=${user.referralCode}`
      : `https://glowbeauty-cosmetic-ugandxyz.online/?ref=${user.referralCode}`;

  const handleCopy = async (text: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2200);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const handleClaimMilestone = async (milestoneId: string, title: string, rewardAmount: number) => {
    setMilestoneError(null);
    setClaimingMilestoneId(milestoneId);
    try {
      const nextState = await glowApi.claimTeamMilestone(milestoneId);
      onDashboardUpdated?.(
        nextState,
        `${title} reward (${formatUGX(rewardAmount)}) added to your Withdrawable Wallet.`
      );
    } catch (err) {
      setMilestoneError(err instanceof Error ? err.message : 'Unable to claim milestone reward.');
    } finally {
      setClaimingMilestoneId(null);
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
        className="relative rounded-3xl overflow-hidden border border-[#D6E4F0] bg-[#093D82] min-h-[188px] sm:min-h-[210px] flex items-center shadow-xs"
      >
        <img
          src="/src/assets/images/glow_body_hamper_1797240585562.jpg"
          alt="GLOW UGANDA Community Collection"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#093D82]/95 via-[#0D53B5]/85 to-[#2589F5]/45" />

        <div className="relative z-10 p-6 sm:p-8 max-w-xl space-y-2">
          <p className="text-[11px] sm:text-xs font-semibold tracking-[0.18em] text-[#BAE6FD] uppercase">
            GLOW COMMUNITY
          </p>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-white leading-tight text-balance">
            Build your Glow community
          </h1>
          <p className="text-xs sm:text-sm text-[#E0F2FE] leading-relaxed">
            Invite friends, grow your team and follow your referral rewards across 20%, 2%, and 1%
            plus Team Milestone Bonuses when your team deposits and buys VIP products.
          </p>
        </div>
      </section>

      {/* 2. Your Invitation Link Card */}
      <section
        aria-label="Your invitation link"
        className="rounded-3xl bg-white border border-[#D6E4F0] p-5 sm:p-6 space-y-4 shadow-xs"
      >
        <div className="flex items-center gap-4">
          <span className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-[#E0EEFF] flex items-center justify-center shrink-0">
            <Users className="w-6 h-6 text-[#1267DC]" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display font-bold text-lg sm:text-xl text-[#0D3B73]">
              Your invitation link
            </h2>
            <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
              Share this link to invite new members
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-[#F0F7FF] border border-[#D6E4F0] p-3.5 sm:p-4 flex items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-[#0F172A] tabular-nums break-all leading-snug min-w-0">
            {inviteLink}
          </p>
          <button
            type="button"
            onClick={() => handleCopy(inviteLink, 'link')}
            className="min-h-[44px] px-4 sm:px-5 rounded-xl glow-green-gradient hover:brightness-105 text-white font-semibold text-xs sm:text-sm inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-all duration-150 cursor-pointer shadow-xs"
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
          <p className="text-[#64748B]">
            Invitation Code:{' '}
            <span className="font-semibold text-[#1267DC] tabular-nums tracking-wider">
              {user.referralCode}
            </span>
          </p>
          <button
            type="button"
            onClick={() => handleCopy(user.referralCode, 'code')}
            className="font-medium text-[#1267DC] hover:underline inline-flex items-center gap-1 cursor-pointer"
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
        className="rounded-3xl bg-white border border-[#D6E4F0] p-4 sm:p-5 shadow-xs"
      >
        <div className="grid grid-cols-2 gap-3.5 sm:gap-4">
          <div className="rounded-2xl glow-rose-surface border border-[#D6E4F0] p-4 sm:p-5">
            <p className="font-display font-bold text-2xl sm:text-3xl text-[#0D3B73] tabular-nums">
              {team.length}
            </p>
            <p className="mt-1.5 text-xs sm:text-sm text-[#64748B]">Total team members</p>
          </div>

          <div className="rounded-2xl glow-rose-surface border border-[#D6E4F0] p-4 sm:p-5">
            <p className="font-display font-bold text-2xl sm:text-3xl text-[#15803D] tabular-nums">
              UGX {Math.round(totalCommission).toLocaleString('en-US')}
            </p>
            <p className="mt-1.5 text-xs sm:text-sm text-[#64748B]">Commission credited</p>
          </div>
        </div>
      </section>

      {/* 4. Team Bonuses / Team Rewards (6 Milestones) */}
      <section
        aria-label="Team Rewards"
        className="rounded-3xl bg-white border border-[#D6E4F0] p-5 sm:p-6 space-y-5 shadow-xs"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display font-bold text-xl sm:text-2xl text-[#0D3B73]">
              Team Rewards
            </h2>
            <p className="text-[11px] sm:text-xs font-semibold tracking-[0.14em] text-[#1267DC] uppercase mt-1">
              EARN MILESTONE PRIZES
            </p>
          </div>
          <span className="w-11 h-11 rounded-2xl bg-[#E0EEFF] border border-[#D6E4F0] flex items-center justify-center shrink-0">
            <Trophy className="w-5 h-5 text-[#1267DC]" />
          </span>
        </div>

        {/* Summary Card: TEAM INVESTMENT | TEAM SIZE */}
        <div className="rounded-2xl glow-rose-surface border border-[#D6E4F0] grid grid-cols-2 divide-x divide-[#D6E4F0] overflow-hidden">
          <div className="p-4 sm:p-5 text-center">
            <p className="text-[11px] font-medium tracking-[0.1em] text-[#64748B] uppercase">
              TEAM INVESTMENT
            </p>
            <p className="mt-1.5 font-display font-bold text-xl sm:text-2xl text-[#1267DC] tabular-nums">
              UGX {Math.round(teamInvestment).toLocaleString('en-US')}
            </p>
          </div>
          <div className="p-4 sm:p-5 text-center">
            <p className="text-[11px] font-medium tracking-[0.1em] text-[#64748B] uppercase">
              TEAM SIZE
            </p>
            <p className="mt-1.5 font-display font-bold text-xl sm:text-2xl text-[#0D3B73] tabular-nums">
              {team.length}{' '}
              <span className="text-sm font-sans font-normal text-[#64748B]">
                {team.length === 1 ? 'User' : 'Users'}
              </span>
            </p>
          </div>
        </div>

        {milestoneError && (
          <div className="rounded-2xl bg-[#FEF2F2] border border-[#FCA5A5] px-4 py-3 text-xs sm:text-sm text-[#B91C1C]">
            {milestoneError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {TEAM_BONUS_MILESTONES.map((milestone) => {
            const isClaimed = claimedMilestones.includes(milestone.id);
            const rawPercent =
              milestone.targetAmount > 0 ? (teamInvestment / milestone.targetAmount) * 100 : 0;
            const progressPercent = Math.min(100, Math.floor(rawPercent));
            const isUnlocked = teamInvestment >= milestone.targetAmount;
            const isClaiming = claimingMilestoneId === milestone.id;

            return (
              <div
                key={milestone.id}
                className="rounded-2xl bg-[#F0F7FF] border border-[#D6E4F0] p-4 sm:p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display font-bold text-base sm:text-lg text-[#0D3B73]">
                      {milestone.title}
                    </h3>
                    <p className="text-xs text-[#64748B] tabular-nums mt-0.5">
                      Target: UGX {milestone.targetAmount.toLocaleString('en-US')}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[10px] font-medium tracking-[0.12em] text-[#64748B] uppercase">
                      REWARD
                    </p>
                    <p className="font-display font-bold text-base sm:text-lg text-[#15803D] tabular-nums mt-0.5">
                      UGX {milestone.rewardAmount.toLocaleString('en-US')}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-[#64748B] tabular-nums">
                    <span>{progressPercent}% Complete</span>
                    <span>
                      {Math.round(Math.min(teamInvestment, milestone.targetAmount)).toLocaleString(
                        'en-US'
                      )}{' '}
                      / {milestone.targetAmount.toLocaleString('en-US')}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#D6E4F0] overflow-hidden">
                    <div
                      className="h-full rounded-full glow-primary-gradient transition-all duration-300"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>

                {isClaimed ? (
                  <div className="w-full min-h-[42px] rounded-xl bg-[#ECFDF3] border border-[#BBF7D0] text-[#15803D] font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Reward Claimed</span>
                  </div>
                ) : isUnlocked ? (
                  <button
                    type="button"
                    disabled={isClaiming}
                    onClick={() =>
                      handleClaimMilestone(milestone.id, milestone.title, milestone.rewardAmount)
                    }
                    className="w-full min-h-[42px] rounded-xl glow-green-gradient hover:brightness-105 text-white font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Trophy className="w-4 h-4" />
                    <span>{isClaiming ? 'Claiming...' : 'Claim Reward'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="w-full min-h-[42px] rounded-xl bg-[#E2ECF7] border border-[#CBD5E1] text-[#64748B] font-medium text-xs tracking-[0.12em] uppercase inline-flex items-center justify-center gap-1.5 cursor-not-allowed"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>LOCKED</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. Referral Levels Card */}
      <section
        aria-label="Referral levels"
        className="rounded-3xl bg-white border border-[#D6E4F0] p-5 sm:p-6 space-y-4 shadow-xs"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display font-bold text-lg sm:text-xl text-[#0D3B73]">
            Referral levels
          </h2>
          <span className="text-xs font-semibold text-[#1267DC]">
            {GLOW_FUNDING_RULES.referralRates.map((r) => `${r.percent}%`).join(' · ')}
          </span>
        </div>

        <div className="divide-y divide-[#E2ECF7]">
          {levelDescriptions.map((lvl) => {
            const tierMembers = team.filter((m) => m.tier === lvl.tier);
            const tierCommission = tierMembers.reduce((sum, m) => sum + m.commissionEarned, 0);
            return (
              <div
                key={lvl.tier}
                className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="w-11 h-11 rounded-2xl bg-[#E0EEFF] flex items-center justify-center shrink-0">
                    <Award className="w-5 h-5 text-[#1267DC]" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm sm:text-base font-semibold text-[#0D3B73]">{lvl.label}</p>
                    <p className="text-xs text-[#64748B] mt-0.5 truncate">{lvl.desc}</p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="font-display font-bold text-base sm:text-lg text-[#1267DC] tabular-nums">
                    {lvl.percent}%
                  </p>
                  <p className="text-xs text-[#64748B] tabular-nums">
                    {tierMembers.length} · UGX {Math.round(tierCommission).toLocaleString('en-US')}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 6. Team Roster */}
      <section className="rounded-3xl bg-white border border-[#D6E4F0] p-5 sm:p-6 shadow-xs">
        <h2 className="font-display font-bold text-lg sm:text-xl text-[#0D3B73] mb-4">
          Team Roster
        </h2>
        {team.length === 0 ? (
          <div className="py-8 text-center space-y-2">
            <Users className="w-7 h-7 text-[#1267DC] mx-auto" />
            <p className="text-sm text-[#64748B]">
              No team members joined yet. Share your invitation link above to earn 20-2-1 rewards.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E2ECF7]">
            {team.map((member) => (
              <div
                key={member.id}
                className="py-3.5 flex items-center justify-between gap-4 text-sm"
              >
                <div>
                  <p className="font-medium text-[#0F172A]">{member.fullName}</p>
                  <p className="text-xs text-[#64748B] tabular-nums mt-0.5">
                    Level {member.tier} · {member.phoneMasked} · {member.activePlansCount} active
                    product{member.activePlansCount === 1 ? '' : 's'}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-[#15803D] tabular-nums">
                    +{formatUGX(member.commissionEarned)}
                  </p>
                  <p className="text-[11px] text-[#64748B]">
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
