import React, { useState } from 'react';
import { ChevronDown, MessageSquare } from 'lucide-react';
import { glowApi } from '../lib/api';
import type { GlowUserProfile, SupportTicket, UserDashboardState } from '../types/glow';
import { InvestorLiveChat } from './InvestorLiveChat';

interface HelpDeskViewProps {
  user: GlowUserProfile;
  tickets: SupportTicket[];
  onTicketCreated: (state: UserDashboardState, message: string) => void;
}

const FAQS = [
  {
    q: 'What are GLOW UGANDA’s Welcome Bonus & Daily Check-in Rules?',
    a: 'New registration awards 2,000 UGX and Daily Check-in awards 200 UGX once a day (resetting every 24 hours). Welcome bonus and daily check-in credits cannot buy VIP plans or generate referral bonuses, and unlock for withdrawal after you complete a successful deposit (min 15,000 UGX) and have a VIP product plan.',
  },
  {
    q: 'How does daily product income reflect and how do withdrawals work?',
    a: 'Manual claiming is disabled. All daily income from active 60-day GLOW UGANDA skincare products reflects automatically in your Main Wallet every 24 hours. Withdrawals activate after having a VIP product plan, with a 3,000 UGX minimum daily from 9am - 9pm and a 15% withdrawal fee.',
  },
  {
    q: 'How does the 20-2-1 Referral System work?',
    a: 'When someone registers with your referral code and activates a VIP product using deposited/earned funds, you earn 20% on Level 1, 2% on Level 2, and 1% on Level 3 directly into your Main Wallet.',
  },
];

export const HelpDeskView: React.FC<HelpDeskViewProps> = ({
  user,
  tickets,
  onTicketCreated,
}) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [topic, setTopic] = useState('Deposits');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const nextState = await glowApi.createTicket({ topic, subject, message });
      setSubject('');
      setMessage('');
      onTicketCreated(nextState, 'Support inquiry submitted to the GLOW UGANDA Support Desk.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit ticket.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs tracking-[0.18em] text-[#991B1B] uppercase">Help Desk</p>
        <h1 className="font-display text-2xl sm:text-3xl text-[#1A1111] tracking-tight mt-1">
          GLOW UGANDA Support &amp; Live Chat
        </h1>
      </div>

      {/* Live Chat with Admin (Help Desk Only) */}
      <InvestorLiveChat user={user} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 space-y-3">
          <h2 className="font-display text-lg text-[#1A1111]">Frequently Asked</h2>
          <div className="space-y-2.5">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="rounded-2xl bg-white border border-[#F2DADA] overflow-hidden shadow-xs"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full min-h-[52px] px-5 py-3.5 flex items-center justify-between gap-4 text-left text-sm text-[#1A1111] cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#991B1B] shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-xs sm:text-sm text-[#5A4747] leading-relaxed border-t border-[#F5E5E5] pt-3">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-6 rounded-3xl bg-white border border-[#F2DADA] p-6 shadow-xs">
          <h2 className="font-display text-lg text-[#1A1111] mb-4">
            Contact GLOW UGANDA Support Desk
          </h2>

          {error && (
            <div className="mb-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#B91C1C]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="tkt-topic" className="block text-xs text-[#5A4747] mb-1.5">
                Topic
              </label>
              <select
                id="tkt-topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full h-12 px-4 rounded-xl bg-[#FFF8F8] border border-[#F2DADA] text-sm text-[#1A1111] focus:outline-none focus:border-[#991B1B]"
              >
                <option value="Deposits">Deposits</option>
                <option value="Withdrawals">Withdrawals</option>
                <option value="Product Plans">Product Plans</option>
                <option value="Referral System">Referral System</option>
                <option value="Account Recovery">Account Recovery</option>
              </select>
            </div>

            <div>
              <label htmlFor="tkt-subject" className="block text-xs text-[#5A4747] mb-1.5">
                Subject
              </label>
              <input
                id="tkt-subject"
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of your question"
                className="w-full h-12 px-4 rounded-xl bg-[#FFF8F8] border border-[#F2DADA] text-sm text-[#1A1111] placeholder:text-[#9A8181] focus:outline-none focus:border-[#991B1B]"
              />
            </div>

            <div>
              <label htmlFor="tkt-message" className="block text-xs text-[#5A4747] mb-1.5">
                Details
              </label>
              <textarea
                id="tkt-message"
                rows={3}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Include transaction reference or phone number if applicable"
                className="w-full p-4 rounded-xl bg-[#FFF8F8] border border-[#F2DADA] text-sm text-[#1A1111] placeholder:text-[#9A8181] focus:outline-none focus:border-[#991B1B]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-xl glow-primary-gradient hover:brightness-110 text-white text-sm transition-all duration-150 cursor-pointer disabled:opacity-60"
            >
              {loading ? 'Sending...' : 'Submit Inquiry'}
            </button>
          </form>
        </section>
      </div>

      <section className="rounded-3xl bg-white border border-[#F2DADA] p-6 shadow-xs">
        <h2 className="font-display text-lg text-[#1A1111] mb-4">Your Inquiries</h2>
        {tickets.length === 0 ? (
          <div className="py-6 text-center text-sm text-[#6E5656] flex flex-col items-center gap-2">
            <MessageSquare className="w-6 h-6 text-[#991B1B]" />
            <span>No support inquiries submitted yet.</span>
          </div>
        ) : (
          <div className="divide-y divide-[#F5E5E5]">
            {tickets.map((t) => (
              <div key={t.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-[#6E5656]">
                  <span>
                    {t.topic} · {t.status}
                  </span>
                  <span className="tabular-nums">{new Date(t.createdAt).toLocaleDateString()}</span>
                </div>
                <p className="text-sm text-[#1A1111]">{t.subject}</p>
                <p className="text-xs text-[#5A4747]">{t.message}</p>
                {t.reply && (
                  <p className="text-xs text-[#991B1B] pt-2">GLOW UGANDA Desk: {t.reply}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
