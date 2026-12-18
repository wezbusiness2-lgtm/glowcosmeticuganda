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
            <p className="text-xs font-semibold tracking-[0.14em] text-[#1267DC] uppercase">
              Products &amp; VIP Plans
            </p>
            <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#0D3B73] tracking-tight mt-1">
              GLOW UGANDA Products
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B] mt-1">
              Every skincare product runs a fixed 60-day automatic daily income cycle and activates
              withdrawals.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              role="tablist"
              aria-label="Filter GLOW UGANDA products"
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#E8F2FF] border border-[#D6E4F0] overflow-x-auto"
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
                        ? 'bg-white font-semibold text-[#0D3B73] shadow-xs'
                        : 'font-medium text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#E8F2FF] border border-[#D6E4F0]">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                aria-label="Card view"
                className={`min-h-[38px] px-3 rounded-lg text-xs inline-flex items-center gap-1.5 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'cards'
                    ? 'bg-white font-semibold text-[#0D3B73] shadow-xs'
                    : 'font-medium text-[#64748B] hover:text-[#0F172A]'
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
                    ? 'bg-white font-semibold text-[#0D3B73] shadow-xs'
                    : 'font-medium text-[#64748B] hover:text-[#0F172A]'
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
                className="group rounded-2xl bg-white border border-[#D6E4F0] hover:border-[#2589F5]/60 hover:-translate-y-0.5 transition-all duration-150 overflow-hidden flex flex-col justify-between shadow-xs"
              >
                <div>
                  <GlowProductVisual plan={plan} />

                  <div className="p-3 sm:p-4">
                    <p className="text-[10px] sm:text-[11px] text-[#64748B] truncate">
                      {plan.productCategory} · {plan.cycleDays}d
                    </p>
                    <h2 className="mt-0.5 font-display font-bold text-sm sm:text-base text-[#0D3B73] leading-snug line-clamp-1">
                      {plan.productName}
                    </h2>
                    <p className="mt-1 text-[11px] sm:text-xs text-[#475569] leading-snug line-clamp-2 min-h-[30px]">
                      {plan.productDescription}
                    </p>

                    <div className="mt-2.5">
                      <p className="font-display font-bold text-base sm:text-xl text-[#1267DC] tabular-nums">
                        {formatUGX(plan.investAmount)}
                      </p>
                      <p className="text-[10px] text-[#64748B]">Product Price</p>
                    </div>

                    <dl className="mt-2.5 pt-2.5 border-t border-[#E2ECF7] grid grid-cols-2 gap-2">
                      <div className="min-w-0">
                        <dt className="text-[10px] text-[#64748B]">Daily</dt>
                        <dd className="mt-0.5 tabular-nums font-semibold text-xs sm:text-sm text-[#15803D] truncate">
                          +{formatUGX(plan.dailyIncome)}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-[10px] text-[#64748B]">Total</dt>
                        <dd className="mt-0.5 tabular-nums font-semibold text-xs sm:text-sm text-[#0F172A] truncate">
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
                    className="w-full min-h-[38px] px-3 rounded-xl glow-green-gradient hover:brightness-105 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-all duration-150 cursor-pointer shadow-xs"
                  >
                    <span>Activate Plan</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-3xl bg-white border border-[#D6E4F0] overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#D6E4F0] text-xs font-semibold text-[#0D3B73] bg-[#F0F7FF]">
                    <th className="py-3.5 px-5">Product</th>
                    <th className="py-3.5 px-4">Price</th>
                    <th className="py-3.5 px-4">Daily</th>
                    <th className="py-3.5 px-4">Total</th>
                    <th className="py-3.5 px-4">Cycle</th>
                    <th className="py-3.5 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2ECF7] text-sm">
                  {visiblePlans.map((plan) => (
                    <tr key={plan.id} className="hover:bg-[#F0F7FF] transition-colors">
                      <td className="py-3.5 px-5 font-semibold text-[#0D3B73] whitespace-nowrap">
                        {plan.productName}
                      </td>
                      <td className="py-3.5 px-4 tabular-nums text-[#0F172A] whitespace-nowrap">
                        {plan.investAmount.toLocaleString('en-US')}
                      </td>
                      <td className="py-3.5 px-4 tabular-nums font-semibold text-[#15803D] whitespace-nowrap">
                        {plan.dailyIncome.toLocaleString('en-US')}
                      </td>
                      <td className="py-3.5 px-4 tabular-nums font-semibold text-[#1267DC] whitespace-nowrap">
                        {plan.totalIncome.toLocaleString('en-US')}
                      </td>
                      <td className="py-3.5 px-4 tabular-nums text-[#64748B] whitespace-nowrap">
                        {plan.cycleDays} Days
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onSelectPlan(plan)}
                          className="min-h-[38px] px-4 rounded-lg glow-green-gradient hover:brightness-105 text-white font-semibold text-xs transition-all duration-150 cursor-pointer"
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
