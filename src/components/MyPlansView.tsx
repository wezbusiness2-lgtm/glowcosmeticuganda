import React, { useState } from 'react';
import { ArrowUpRight, Clock, LayoutGrid, ShieldCheck, Table2 } from 'lucide-react';
import { GLOW_PRODUCT_PLANS, formatUGX } from '../data/glowPlans';
import type {
  ActiveProductPlan,
  GlowProductPlan,
  ProductCategoryFilter,
} from '../types/glow';
import { GlowProductVisual } from './GlowProductVisual';

interface MyPlansViewProps {
  activePlans: ActiveProductPlan[];
  onSelectPlan: (plan: GlowProductPlan) => void;
}

const CATEGORIES: ProductCategoryFilter[] = ['All', 'Daily Care', 'Targeted Care', 'Luxury Sets'];

export const MyPlansView: React.FC<MyPlansViewProps> = ({
  activePlans,
  onSelectPlan,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<ProductCategoryFilter>('All');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  const totalInvested = activePlans.reduce((acc, p) => acc + p.investAmount, 0);
  const totalEarned = activePlans.reduce((acc, p) => acc + p.totalEarned, 0);
  const activeCount = activePlans.filter((p) => p.status === 'Active').length;

  const visiblePlans =
    selectedCategory === 'All'
      ? GLOW_PRODUCT_PLANS
      : GLOW_PRODUCT_PLANS.filter((p) => p.group === selectedCategory);

  const getNextCreditHours = (plan: ActiveProductPlan): number => {
    if (plan.status !== 'Active' || plan.daysClaimed >= plan.cycleDays) {
      return 0;
    }
    const elapsedMs = Date.now() - new Date(plan.lastClaimedAt).getTime();
    const cycleMs = 24 * 60 * 60 * 1000;
    if (elapsedMs >= cycleMs) {
      return 0;
    }
    return Math.ceil((cycleMs - elapsedMs) / (60 * 60 * 1000));
  };

  const scrollToCatalog = () => {
    const el = document.getElementById('product-catalog-section');
    el?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="space-y-8">
      {/* Investment Plans Catalog Section */}
      <section id="product-catalog-section" className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <p className="text-xs tracking-[0.18em] text-[#991B1B] uppercase">Products &amp; VIP Plans</p>
            <h1 className="font-display text-2xl sm:text-3xl text-[#1A1111] tracking-tight mt-1">
              GLOW UGANDA Products
            </h1>
            <p className="text-xs sm:text-sm text-[#6E5656] mt-1">
              Every skincare product runs a fixed 60-day automatic daily income cycle and activates withdrawals.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              role="tablist"
              aria-label="Filter GLOW UGANDA products"
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#FDF2F2] border border-[#F2DADA] overflow-x-auto"
            >
              {CATEGORIES.map((category) => {
                const active = selectedCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedCategory(category)}
                    className={`min-h-[38px] px-3.5 rounded-lg text-xs transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-white text-[#991B1B] shadow-xs'
                        : 'text-[#6E5656] hover:text-[#1A1111]'
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#FDF2F2] border border-[#F2DADA]">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                aria-label="Card view"
                className={`min-h-[38px] px-3 rounded-lg text-xs inline-flex items-center gap-1.5 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'cards'
                    ? 'bg-white text-[#991B1B] shadow-xs'
                    : 'text-[#6E5656] hover:text-[#1A1111]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-label="Rate sheet view"
                className={`min-h-[38px] px-3 rounded-lg text-xs inline-flex items-center gap-1.5 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white text-[#991B1B] shadow-xs'
                    : 'text-[#6E5656] hover:text-[#1A1111]'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Rate Sheet</span>
              </button>
            </div>
          </div>
        </div>

        {/* Unified Summary Ledger */}
        <div className="rounded-2xl bg-white border border-[#F2DADA] grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#F2DADA] shadow-xs">
          <div className="p-4 sm:p-5">
            <p className="text-xs text-[#6E5656]">Active Products</p>
            <p className="mt-1 font-display text-2xl text-[#1A1111] tabular-nums">{activeCount}</p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="text-xs text-[#6E5656]">Total Invested</p>
            <p className="mt-1 font-display text-2xl text-[#1A1111] tabular-nums">
              {formatUGX(totalInvested)}
            </p>
          </div>
          <div className="p-4 sm:p-5">
            <p className="text-xs text-[#6E5656]">Total Income Reflected</p>
            <p className="mt-1 font-display text-2xl text-[#15803D] tabular-nums">
              +{formatUGX(totalEarned)}
            </p>
          </div>
        </div>

        {viewMode === 'cards' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {visiblePlans.map((plan) => (
              <article
                key={plan.id}
                className="group rounded-3xl bg-white border border-[#F2DADA] hover:border-[#991B1B]/40 hover:-translate-y-0.5 transition-all duration-150 overflow-hidden flex flex-col justify-between shadow-xs"
              >
                <div>
                  <GlowProductVisual plan={plan} />

                  <div className="p-5 sm:p-6">
                    <p className="text-xs sm:text-sm text-[#6E5656]">
                      {plan.productCategory}
                      <span aria-hidden="true" className="mx-1.5 text-[#D8B4B4]">
                        ·
                      </span>
                      {plan.cycleDays} Days Cycle
                    </p>
                    <h2 className="mt-1 font-display text-xl sm:text-2xl text-[#1A1111]">
                      {plan.productName}
                    </h2>
                    <p className="mt-2 text-sm text-[#5A4747] leading-relaxed min-h-[42px]">
                      {plan.productDescription}
                    </p>

                    <div className="mt-4">
                      <p className="font-display text-2xl sm:text-3xl text-[#991B1B] tabular-nums">
                        {formatUGX(plan.investAmount)}
                      </p>
                      <p className="text-xs text-[#6E5656] mt-0.5">Product Price</p>
                    </div>

                    <dl className="mt-4 pt-4 border-t border-[#F5E5E5] grid grid-cols-2 gap-3">
                      <div>
                        <dt className="text-xs text-[#6E5656]">Daily Income</dt>
                        <dd className="mt-0.5 tabular-nums text-base text-[#15803D]">
                          +{formatUGX(plan.dailyIncome)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#6E5656]">Total Return</dt>
                        <dd className="mt-0.5 tabular-nums text-base text-[#1A1111]">
                          {formatUGX(plan.totalIncome)}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>

                <div className="px-5 sm:px-6 pb-5 sm:pb-6">
                  <button
                    type="button"
                    onClick={() => onSelectPlan(plan)}
                    className="w-full min-h-[48px] px-4 rounded-xl glow-primary-gradient hover:brightness-110 text-white text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-all duration-150 cursor-pointer"
                  >
                    <span>Activate Plan</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-3xl bg-white border border-[#F2DADA] overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#F2DADA] text-xs text-[#991B1B] bg-[#FFF8F8]">
                    <th className="py-3.5 px-5">Product</th>
                    <th className="py-3.5 px-4">Price</th>
                    <th className="py-3.5 px-4">Daily</th>
                    <th className="py-3.5 px-4">Total</th>
                    <th className="py-3.5 px-4">Cycle</th>
                    <th className="py-3.5 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F5E5E5] text-sm">
                  {visiblePlans.map((plan) => (
                    <tr key={plan.id} className="hover:bg-[#FFF9F9] transition-colors">
                      <td className="py-3.5 px-5 font-display text-[#1A1111] whitespace-nowrap">
                        {plan.productName}
                      </td>
                      <td className="py-3.5 px-4 tabular-nums text-[#3F2E2E] whitespace-nowrap">
                        {plan.investAmount.toLocaleString('en-US')}
                      </td>
                      <td className="py-3.5 px-4 tabular-nums text-[#15803D] whitespace-nowrap">
                        {plan.dailyIncome.toLocaleString('en-US')}
                      </td>
                      <td className="py-3.5 px-4 tabular-nums text-[#991B1B] whitespace-nowrap">
                        {plan.totalIncome.toLocaleString('en-US')}
                      </td>
                      <td className="py-3.5 px-4 tabular-nums text-[#6E5656] whitespace-nowrap">
                        {plan.cycleDays} Days
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onSelectPlan(plan)}
                          className="min-h-[38px] px-4 rounded-lg glow-primary-gradient hover:brightness-110 text-white text-xs transition-all duration-150 cursor-pointer"
                        >
                          Invest
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Active Plans Section */}
      <section aria-label="My active products" className="space-y-5 pt-2">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <p className="text-xs tracking-[0.18em] text-[#991B1B] uppercase">My Plans</p>
            <h2 className="font-display text-2xl text-[#1A1111] tracking-tight mt-1">
              Active GLOW UGANDA Products
            </h2>
          </div>
          <button
            type="button"
            onClick={scrollToCatalog}
            className="min-h-[42px] px-5 rounded-xl border border-[#F2DADA] bg-[#FFF8F8] hover:bg-[#FCE8E8] text-[#991B1B] text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Add Another Product
          </button>
        </div>

        {/* Automatic 24-Hour Income Notice */}
        <div className="rounded-2xl glow-rose-surface border border-[#F2DADA] px-5 py-4 flex items-start sm:items-center gap-3.5">
          <div className="w-9 h-9 rounded-xl bg-[#FCE8E8] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4 text-[#991B1B]" />
          </div>
          <p className="text-xs sm:text-sm text-[#3F2E2E] leading-relaxed">
            All daily product income reflects automatically in your{' '}
            <span className="text-[#1A1111]">Withdrawable Wallet</span> every 24 hours. Manual
            collection is disabled.
          </p>
        </div>

        {activePlans.length === 0 ? (
          <div className="rounded-3xl bg-white border border-[#F2DADA] p-8 text-center space-y-3 shadow-xs">
            <p className="font-display text-lg text-[#1A1111]">No active products yet</p>
            <p className="text-sm text-[#6E5656] max-w-md mx-auto">
              Select any GLOW UGANDA skincare product above to start earning automatic daily UGX
              income and activate withdrawals.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {activePlans.map((plan) => {
              const hoursLeft = getNextCreditHours(plan);
              const progressPct = Math.min(
                100,
                Math.round((plan.daysClaimed / plan.cycleDays) * 100)
              );
              const catalogPlan = GLOW_PRODUCT_PLANS.find((p) => p.id === plan.planId);

              return (
                <article
                  key={plan.id}
                  className="rounded-3xl bg-white border border-[#F2DADA] p-6 flex flex-col justify-between gap-5 shadow-xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3.5">
                        {catalogPlan?.image && (
                          <img
                            src={catalogPlan.image}
                            alt={plan.productName}
                            referrerPolicy="no-referrer"
                            className="w-14 h-14 rounded-2xl object-cover border border-[#F2DADA] shrink-0"
                          />
                        )}
                        <div>
                          <p className="text-xs text-[#6E5656]">
                            {plan.cycleDays}-Day Cycle · {plan.status}
                          </p>
                          <h3 className="mt-1 font-display text-lg sm:text-xl text-[#1A1111]">
                            {plan.productName}
                          </h3>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-[11px] text-[#6E5656]">Daily</p>
                        <p className="text-sm text-[#15803D] tabular-nums">
                          +{formatUGX(plan.dailyIncome)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 space-y-2">
                      <div className="flex justify-between text-xs">
                        <span className="text-[#6E5656]">Cycle Progress</span>
                        <span className="text-[#1A1111] tabular-nums">
                          Day {plan.daysClaimed} of {plan.cycleDays} ({progressPct}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-[#FDF2F2] overflow-hidden border border-[#F2DADA]">
                        <div
                          className="h-full bg-[#991B1B] rounded-full transition-all duration-300"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>

                    <dl className="mt-5 pt-4 border-t border-[#F5E5E5] grid grid-cols-2 gap-4 text-xs">
                      <div>
                        <dt className="text-[#6E5656]">Product Price</dt>
                        <dd className="mt-0.5 text-sm text-[#1A1111] tabular-nums">
                          {formatUGX(plan.investAmount)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#6E5656]">Credited to Date</dt>
                        <dd className="mt-0.5 text-sm text-[#991B1B] tabular-nums">
                          {formatUGX(plan.totalEarned)}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {plan.status === 'Completed' ? (
                    <div className="min-h-[44px] px-4 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] flex items-center justify-center text-xs text-[#15803D]">
                      60-Day Cycle Completed
                    </div>
                  ) : (
                    <div className="min-h-[44px] px-4 rounded-xl bg-[#FFF8F8] border border-[#F2DADA] flex items-center justify-center gap-2 text-xs text-[#5A4747]">
                      <Clock className="w-4 h-4 text-[#991B1B] shrink-0" />
                      <span className="tabular-nums">
                        {hoursLeft > 0
                          ? `Auto payout · Next credit in ${hoursLeft}h`
                          : 'Auto payout · Settling 24h cycle'}
                      </span>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
