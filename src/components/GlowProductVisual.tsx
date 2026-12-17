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
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#E8F2FF]">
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
    <div className="relative aspect-[16/10] w-full overflow-hidden bg-gradient-to-br from-[#EDF5FF] via-[#E8F2FF] to-[#DCEBFF] flex flex-col items-center justify-center p-4">
      <div className="w-11 h-11 rounded-xl bg-white border border-[#CFE0F5] flex items-center justify-center mb-2 shadow-xs">
        <Sparkles className="w-5 h-5 text-[#991B1B]" />
      </div>
      <div className="flex items-center gap-1.5 text-[11px] text-[#7F1D1D] tracking-wide">
        <span>GLOW UGANDA · {plan.productCategory}</span>
      </div>
    </div>
  );
};
