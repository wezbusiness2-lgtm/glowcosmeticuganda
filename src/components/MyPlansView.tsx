import React, { useState } from 'react';
import { ArrowUpRight, LayoutGrid, Table2 } from 'lucide-react';
import { GLOW_PRODUCT_PLANS, formatUGX } from '../data/glowPlans';
import type { GlowProductPlan, ProductCategoryFilter } from '../types/glow';
import { GlowProductVisual } from './GlowProductVisual';

interface MyPlansViewProps {
  onSelectPlan: (plan: GlowProductPlan) => void;
}

const CATEGORIES: ProductCategoryFilter[] = ['All', 'Daily Care', 'Targeted Care', 'Luxury Sets'];

export const MyPlansView: React.FC<MyPlansViewProps> = ({ onSelectPlan }) => {
  const [selectedCategory, setSelectedCategory] = useState<ProductCategoryFilter>('All');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  const visiblePlans =
    selectedCategory === 'All'
      ? GLOW_PRODUCT_PLANS
      : GLOW_PRODUCT_PLANS.filter((p) => p.group === selectedCategory);

  return (
    <div className="space-y-6">
      <section id="product-catalog-section" className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <p className="text-xs tracking-[0.18em] text-[#991B1B] uppercase">
              Products &amp; VIP Plans
            </p>
            <h1 className="font-display text-2xl sm:text-3xl text-[#1A1111] tracking-tight mt-1">
              GLOW UGANDA Products
            </h1>
            <p className="text-xs sm:text-sm text-[#6E5656] mt-1">
              Every skincare product runs a fixed 60-day automatic daily income cycle and activates
              withdrawals.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              role="tablist"
              aria-label="Filter GLOW UGANDA products"
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#E8F2FF] border border-[#CFE0F5] overflow-x-auto"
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

            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#E8F2FF] border border-[#CFE0F5]">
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

        {viewMode === 'cards' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {visiblePlans.map((plan) => (
              <article
                key={plan.id}
                className="group rounded-2xl bg-white border border-[#CFE0F5] hover:border-[#991B1B]/40 hover:-translate-y-0.5 transition-all duration-150 overflow-hidden flex flex-col justify-between shadow-xs"
              >
                <div>
                  <GlowProductVisual plan={plan} />

                  <div className="p-3 sm:p-4">
                    <p className="text-[10px] sm:text-[11px] text-[#6E5656] truncate">
                      {plan.productCategory} · {plan.cycleDays}d
                    </p>
                    <h2 className="mt-0.5 font-display text-sm sm:text-base text-[#1A1111] leading-snug line-clamp-1">
                      {plan.productName}
                    </h2>
                    <p className="mt-1 text-[11px] sm:text-xs text-[#5A4747] leading-snug line-clamp-2 min-h-[30px]">
                      {plan.productDescription}
                    </p>

                    <div className="mt-2.5">
                      <p className="font-display text-base sm:text-xl text-[#991B1B] tabular-nums">
                        {formatUGX(plan.investAmount)}
                      </p>
                      <p className="text-[10px] text-[#6E5656]">Product Price</p>
                    </div>

                    <dl className="mt-2.5 pt-2.5 border-t border-[#DCE8F7] grid grid-cols-2 gap-2">
                      <div className="min-w-0">
                        <dt className="text-[10px] text-[#6E5656]">Daily</dt>
                        <dd className="mt-0.5 tabular-nums text-xs sm:text-sm text-[#15803D] truncate">
                          +{formatUGX(plan.dailyIncome)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-[10px] text-[#6E5656]">Total</dt>
                        <dd className="mt-0.5 tabular-nums text-xs sm:text-sm text-[#1A1111] truncate">
                          {formatUGX(plan.totalIncome)}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>

                <div className="px-3 sm:px-4 pb-3 sm:pb-4">
                  <button
                    type="button"
                    onClick={() => onSelectPlan(plan)}
                    className="w-full min-h-[38px] px-3 rounded-xl glow-primary-gradient hover:brightness-110 text-white text-xs inline-flex items-center justify-center gap-1.5 transition-all duration-150 cursor-pointer"
                  >
                    <span>Activate Plan</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-3xl bg-white border border-[#CFE0F5] overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#CFE0F5] text-xs text-[#991B1B] bg-[#F3F8FF]">
                    <th className="py-3.5 px-5">Product</th>
                    <th className="py-3.5 px-4">Price</th>
                    <th className="py-3.5 px-4">Daily</th>
                    <th className="py-3.5 px-4">Total</th>
                    <th className="py-3.5 px-4">Cycle</th>
                    <th className="py-3.5 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE8F7] text-sm">
                  {visiblePlans.map((plan) => (
                    <tr key={plan.id} className="hover:bg-[#F3F8FF] transition-colors">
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
    </div>
  );
};
