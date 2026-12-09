import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Crown,
  Loader2,
  Menu,
  RefreshCw,
  Rocket,
  RotateCcw,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  BkashPaymentOrder,
  PublicUser,
  RefundRequestRecord,
  WalletTransaction,
} from '../types';

interface WalletViewProps {
  currentUser: PublicUser;
  onOpenMobileNav: () => void;
  onOpenStore: () => void;
}

export function WalletView({ currentUser, onOpenMobileNav, onOpenStore }: WalletViewProps) {
  const [data, setData] = useState<{
    bkashNumber: string;
    orders: BkashPaymentOrder[];
    transactions: WalletTransaction[];
    refunds: RefundRequestRecord[];
    nitroTier: string;
    nitroExpiresAt: string | null;
    boostCredits: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [refundOrder, setRefundOrder] = useState<BkashPaymentOrder | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [submittingRefund, setSubmittingRefund] = useState(false);

  const loadWallet = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getWallet();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load wallet records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWallet();
  }, [loadWallet]);

  async function handleSubmitRefund(e: FormEvent) {
    e.preventDefault();
    if (!refundOrder || !refundReason.trim()) return;
    setSubmittingRefund(true);
    setError(null);
    try {
      await api.submitRefundRequest({ orderId: refundOrder.id, reason: refundReason.trim() });
      setNotice(`Refund request submitted for ${refundOrder.orderRef}.`);
      setRefundOrder(null);
      setRefundReason('');
      await loadWallet();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit refund request.');
    } finally {
      setSubmittingRefund(false);
    }
  }

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#1B1C21] overflow-hidden">
      <header className="h-[52px] shrink-0 px-4 sm:px-6 flex items-center justify-between gap-3 border-b border-white/[0.06] bg-[#1B1C21]">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation"
            className="lg:hidden min-w-[44px] min-h-[44px] -ml-1 flex items-center justify-center rounded-lg text-zinc-300 hover:bg-white/5 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <Wallet className="w-4 h-4 text-[#22D3EE]" />
          <h1 className="font-display font-bold text-sm text-white">
            Wallet, Orders & Perks
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadWallet()}
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onOpenStore}
            className="px-3.5 py-1.5 rounded-xl bg-[#6D5DF6] text-white text-xs font-medium cursor-pointer"
          >
            Open Store
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
        <div className="max-w-5xl mx-auto space-y-6">
          {notice && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300">
              {notice}
            </div>
          )}
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
              {error}
            </div>
          )}

          {/* Perk Summary Cards (No cash balance/P2P transfers) */}
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-[#16171B] border border-white/[0.08] space-y-1">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Crown className="w-4 h-4 text-[#22D3EE]" />
                <span>NEXORA Nitro</span>
              </div>
              <div className="font-display font-bold text-lg text-white">
                {currentUser.isVerifiedOwner
                  ? 'Owner Unlimited'
                  : (data?.nitroTier || currentUser.nitroTier) === 'none'
                  ? 'Standard Free'
                  : `${(data?.nitroTier || currentUser.nitroTier).toUpperCase()} Plan`}
              </div>
              {data?.nitroExpiresAt && (
                <div className="text-[11px] font-mono-tabular text-zinc-400">
                  Expires {new Date(data.nitroExpiresAt).toLocaleDateString()}
                </div>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-[#16171B] border border-white/[0.08] space-y-1">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Rocket className="w-4 h-4 text-[#6D5DF6]" />
                <span>Server Boost Credits</span>
              </div>
              <div className="font-display font-bold font-mono-tabular text-lg text-white">
                {currentUser.isVerifiedOwner ? 'Unlimited' : data?.boostCredits ?? currentUser.boostCredits}
              </div>
              <div className="text-[11px] text-zinc-400">Apply inside any Server Studio</div>
            </div>

            <div className="p-4 rounded-2xl bg-[#16171B] border border-white/[0.08] space-y-1">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Smartphone className="w-4 h-4 text-pink-400" />
                <span>Official bKash Number</span>
              </div>
              <div className="font-display font-bold font-mono-tabular text-lg text-white">
                {data?.bkashNumber || '01320355950'}
              </div>
              <div className="text-[11px] text-zinc-400">Send Money + Admin Approval only</div>
            </div>
          </div>

          {loading && !data ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-zinc-400">
              <Loader2 className="w-4 h-4 animate-spin text-[#6D5DF6]" />
              <span>Loading payment history...</span>
            </div>
          ) : data ? (
            <>
              {/* bKash Orders */}
              <div className="rounded-2xl bg-[#16171B] border border-white/[0.08] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-white/[0.06] flex items-center justify-between">
                  <h2 className="font-display font-bold text-sm text-white">bKash Orders</h2>
                  <span className="text-xs font-mono-tabular text-zinc-400">
                    {data.orders.length} order(s)
                  </span>
                </div>
                {data.orders.length === 0 ? (
                  <div className="p-6 text-xs text-zinc-500 text-center">
                    No bKash orders submitted yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#111214] text-zinc-400 uppercase text-[10px]">
                        <tr>
                          <th className="px-4 py-2.5">Ref</th>
                          <th className="px-4 py-2.5">Item</th>
                          <th className="px-4 py-2.5">Sender / TrxID</th>
                          <th className="px-4 py-2.5">Amount</th>
                          <th className="px-4 py-2.5">Status</th>
                          <th className="px-4 py-2.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {data.orders.map((ord) => (
                          <tr key={ord.id} className="hover:bg-white/[0.02]">
                            <td className="px-4 py-3 font-mono-tabular text-white">{ord.orderRef}</td>
                            <td className="px-4 py-3 text-zinc-200">{ord.itemTitle}</td>
                            <td className="px-4 py-3 font-mono-tabular text-zinc-400">
                              {ord.senderNumber} · {ord.trxId}
                            </td>
                            <td className="px-4 py-3 font-mono-tabular text-white">৳{ord.amountBdt}</td>
                            <td className="px-4 py-3 font-semibold">
                              <span
                                className={
                                  ord.status === 'APPROVED'
                                    ? 'text-emerald-400'
                                    : ord.status === 'REJECTED'
                                    ? 'text-rose-400'
                                    : 'text-amber-300'
                                }
                              >
                                {ord.status}
                              </span>
                              {ord.rejectReason && (
                                <div className="text-[10px] text-rose-300 font-normal">
                                  {ord.rejectReason}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {ord.status !== 'REJECTED' && (
                                <button
                                  type="button"
                                  onClick={() => setRefundOrder(ord)}
                                  className="inline-flex items-center gap-1 text-zinc-300 hover:text-white underline cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  Refund
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Refund Requests */}
              {data.refunds.length > 0 && (
                <div className="rounded-2xl bg-[#16171B] border border-white/[0.08] overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-white/[0.06]">
                    <h2 className="font-display font-bold text-sm text-white">Refund Requests</h2>
                  </div>
                  <div className="divide-y divide-white/[0.06]">
                    {data.refunds.map((rf) => (
                      <div key={rf.id} className="px-5 py-3 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-semibold text-white">
                            {rf.orderRef} · ৳{rf.amountBdt}
                          </div>
                          <div className="text-zinc-400">{rf.reason}</div>
                          {rf.adminNote && (
                            <div className="text-[11px] text-[#22D3EE]">Admin: {rf.adminNote}</div>
                          )}
                        </div>
                        <span
                          className={`font-semibold ${
                            rf.status === 'APPROVED'
                              ? 'text-emerald-400'
                              : rf.status === 'REJECTED'
                              ? 'text-rose-400'
                              : 'text-amber-300'
                          }`}
                        >
                          {rf.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Activity & Rewards Ledger */}
              <div className="rounded-2xl bg-[#16171B] border border-white/[0.08] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-white/[0.06]">
                  <h2 className="font-display font-bold text-sm text-white">
                    Transactions & Reward Ledger
                  </h2>
                </div>
                {data.transactions.length === 0 ? (
                  <div className="p-6 text-xs text-zinc-500 text-center">No ledger entries yet.</div>
                ) : (
                  <div className="divide-y divide-white/[0.06]">
                    {data.transactions.map((tx) => (
                      <div key={tx.id} className="px-5 py-3 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-medium text-white">{tx.title}</div>
                          <div className="text-[11px] font-mono-tabular text-zinc-500">
                            {tx.kind.toUpperCase()} · {tx.reference} ·{' '}
                            {new Date(tx.createdAt).toLocaleString()}
                          </div>
                        </div>
                        <div className="text-right font-mono-tabular">
                          <div className="text-white">
                            {tx.amountBdt > 0 ? `৳${tx.amountBdt}` : 'Free / Reward'}
                          </div>
                          <div className="text-[10px] text-zinc-400">{tx.status}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>

      {refundOrder && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitRefund}
            className="w-full max-w-md rounded-2xl bg-[#18191D] border border-white/10 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-white text-sm">
                Request Refund — {refundOrder.orderRef}
              </h3>
              <button type="button" onClick={() => setRefundOrder(null)} className="text-zinc-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              rows={3}
              required
              minLength={5}
              maxLength={400}
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              placeholder="Explain why you are requesting a refund..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRefundOrder(null)} className="px-4 py-2 text-xs text-zinc-400 cursor-pointer">
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingRefund}
                className="px-4 py-2 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold cursor-pointer"
              >
                {submittingRefund ? 'Submitting...' : 'Submit Refund Request'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
