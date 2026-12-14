import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { GlowProductPlan } from '../types/glow';

interface GlowProductVisualProps {
  plan: GlowProductPlan;
}

export const GlowProductVisual: React.FC<GlowProductVisualProps> = ({ plan }) => {
  const [imgError, setImgError] = useState(false);

  if (plan.image && !imgError) {
    return (
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#FDF2F2]">
        <img
          src={plan.image}
          alt={plan.productName}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden bg-gradient-to-br from-[#FFF5F5] via-[#FDF2F2] to-[#FCE7E7] flex flex-col items-center justify-center p-6">
      <div className="w-16 h-16 rounded-2xl bg-white border border-[#F2DADA] flex items-center justify-center mb-3 shadow-xs">
        <Sparkles className="w-7 h-7 text-[#991B1B]" />
      </div>
      <div className="flex items-center gap-1.5 text-xs text-[#7F1D1D] tracking-wide">
        <span>GLOW UGANDA · {plan.productCategory}</span>
      </div>
    </div>
  );
};
