import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Coins,
  Crown,
  Loader2,
  Menu,
  Plus,
  RefreshCw,
  Rocket,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  BalanceDepositRequest,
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
    balanceBdt: number;
    totalCreditedBdt: number;
    totalSpentBdt: number;
    deposits: BalanceDepositRequest[];
    orders: BkashPaymentOrder[];
    transactions: WalletTransaction[];
    refunds: RefundRequestRecord[];
    nitroTier: string;
    nitroExpiresAt: string | null;
    boostCredits: number;
    storeCreditOnlyNotice: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [refundOrder, setRefundOrder] = useState<BkashPaymentOrder | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [submittingRefund, setSubmittingRefund] = useState(false);

  // bKash Top-Up Deposit Modal (Strictly Store Credit Only — NO PIN or OTP)
  const [depositOpen, setDepositOpen] = useState(false);
  const [depAmount, setDepAmount] = useState(200);
  const [depSender, setDepSender] = useState('');
  const [depTrxId, setDepTrxId] = useState('');
  const [depNotes, setDepNotes] = useState('');
  const [submittingDep, setSubmittingDep] = useState(false);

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

  async function handleSubmitDeposit(e: FormEvent) {
    e.preventDefault();
    setSubmittingDep(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.submitBalanceDeposit({
        amountBdt: Number(depAmount),
        senderNumber: depSender.trim(),
        trxId: depTrxId.trim(),
        notes: depNotes.trim() || undefined,
      });
      setNotice(
        `Balance Top-Up ${res.deposit.depositRef} (৳${res.deposit.amountBdt}) submitted. Owner verification on bKash ${data?.bkashNumber || '01320355950'} credits your internal balance.`
      );
      setDepositOpen(false);
      setDepSender('');
      setDepTrxId('');
      setDepNotes('');
      await loadWallet();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit bKash balance request.');
    } finally {
      setSubmittingDep(false);
    }
  }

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
          <h1 className="font-display font-bold text-sm text-white">Wallet & Internal Store Balance</h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadWallet()}
            aria-label="Refresh wallet"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setDepositOpen(true)}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Balance</span>
          </button>
          <button
            type="button"
            onClick={onOpenStore}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#6D5DF6] text-white text-xs font-medium whitespace-nowrap cursor-pointer"
          >
            Open Store
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
        <div className="max-w-5xl mx-auto space-y-6">
          {notice && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300">
              {notice}
            </div>
          )}
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
              {error}
            </div>
          )}

          {/* Internal Store Credit Balance + Perk Cards */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-gradient-to-br from-[#231B45] via-[#1B1D2B] to-[#16171B] border border-[#6D5DF6]/40 space-y-1">
              <div className="flex items-center gap-2 text-xs text-[#22D3EE]">
                <Coins className="w-4 h-4" />
                <span>Internal Store Balance</span>
              </div>
              <div className="font-display font-bold font-mono tabular-nums text-2xl text-white">
                ৳{data?.balanceBdt ?? 0}
              </div>
              <div className="text-[11px] text-zinc-400 tabular-nums">
                Credited: ৳{data?.totalCreditedBdt ?? 0} · Spent: ৳{data?.totalSpentBdt ?? 0}
              </div>
            </div>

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
                <div className="text-[11px] font-mono tabular-nums text-zinc-400">
                  Expires {new Date(data.nitroExpiresAt).toLocaleDateString()}
                </div>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-[#16171B] border border-white/[0.08] space-y-1">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Rocket className="w-4 h-4 text-[#6D5DF6]" />
                <span>Server Boost Credits</span>
              </div>
              <div className="font-display font-bold font-mono tabular-nums text-lg text-white">
                {currentUser.isVerifiedOwner ? 'Unlimited' : data?.boostCredits ?? currentUser.boostCredits}
              </div>
              <div className="text-[11px] text-zinc-400">Apply inside any Server Studio</div>
            </div>

            <div className="p-4 rounded-2xl bg-[#16171B] border border-white/[0.08] space-y-1">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Smartphone className="w-4 h-4 text-pink-400" />
                <span>Official bKash Number</span>
              </div>
              <div className="font-display font-bold font-mono tabular-nums text-lg text-white">
                {data?.bkashNumber || '01320355950'}
              </div>
              <div className="text-[11px] text-zinc-400">Send Money + Manual Owner Approval</div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#16171B] border border-white/[0.06] flex items-center gap-2.5 text-xs text-zinc-300">
            <ShieldCheck className="w-4 h-4 text-[#22D3EE] shrink-0" />
            <span>
              {data?.storeCreditOnlyNotice ||
                'Internal NEXORA Balance is strictly Store Credit for Store items, Nitro, Ranks & Server Boosts. Cash withdrawals and user-to-user transfers are disabled.'}
            </span>
          </div>

          {loading && !data ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-zinc-400">
              <Loader2 className="w-4 h-4 animate-spin text-[#6D5DF6]" />
              <span>Loading wallet history...</span>
            </div>
          ) : data ? (
            <>
              {/* Balance Top-Up Requests */}
              <div className="rounded-2xl bg-[#16171B] border border-white/[0.08] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-white/[0.06] flex items-center justify-between">
                  <h2 className="font-display font-bold text-sm text-white">bKash Balance Top-Up Requests</h2>
                  <span className="text-xs font-mono tabular-nums text-zinc-400">
                    {data.deposits.length} request(s)
                  </span>
                </div>
                {data.deposits.length === 0 ? (
                  <div className="p-6 text-xs text-zinc-500 text-center">
                    No balance deposit requests yet. Click &quot;Add Balance&quot; to top up via bKash.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#111214] text-zinc-400 uppercase text-[10px]">
                        <tr>
                          <th className="px-4 py-2.5">Ref</th>
                          <th className="px-4 py-2.5">Sender / TrxID</th>
                          <th className="px-4 py-2.5">Amount</th>
                          <th className="px-4 py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {data.deposits.map((dep) => (
                          <tr key={dep.id} className="hover:bg-white/[0.02]">
                            <td className="px-4 py-3 font-mono tabular-nums text-white">{dep.depositRef}</td>
                            <td className="px-4 py-3 font-mono tabular-nums text-zinc-400">
                              {dep.senderNumber} · {dep.trxId}
                            </td>
                            <td className="px-4 py-3 font-mono tabular-nums text-white">৳{dep.amountBdt}</td>
                            <td className="px-4 py-3 font-semibold">
                              <span
                                className={
                                  dep.status === 'APPROVED'
                                    ? 'text-emerald-400'
                                    : dep.status === 'REJECTED'
                                    ? 'text-rose-400'
                                    : 'text-amber-300'
                                }
                              >
                                {dep.status}
                              </span>
                              {dep.rejectReason && (
                                <div className="text-[10px] text-rose-300 font-normal">{dep.rejectReason}</div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Direct Store bKash Orders */}
              <div className="rounded-2xl bg-[#16171B] border border-white/[0.08] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-white/[0.06] flex items-center justify-between">
                  <h2 className="font-display font-bold text-sm text-white">Direct Store bKash Orders</h2>
                  <span className="text-xs font-mono tabular-nums text-zinc-400">
                    {data.orders.length} order(s)
                  </span>
                </div>
                {data.orders.length === 0 ? (
                  <div className="p-6 text-xs text-zinc-500 text-center">No direct bKash store orders submitted yet.</div>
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
                            <td className="px-4 py-3 font-mono tabular-nums text-white">{ord.orderRef}</td>
                            <td className="px-4 py-3 text-zinc-200">{ord.itemTitle}</td>
                            <td className="px-4 py-3 font-mono tabular-nums text-zinc-400">
                              {ord.senderNumber} · {ord.trxId}
                            </td>
                            <td className="px-4 py-3 font-mono tabular-nums text-white">৳{ord.amountBdt}</td>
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
                                <div className="text-[10px] text-rose-300 font-normal">{ord.rejectReason}</div>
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
                          {rf.adminNote && <div className="text-[11px] text-[#22D3EE]">Admin: {rf.adminNote}</div>}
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

              <div className="rounded-2xl bg-[#16171B] border border-white/[0.08] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-white/[0.06]">
                  <h2 className="font-display font-bold text-sm text-white">Transactions & Reward Ledger</h2>
                </div>
                {data.transactions.length === 0 ? (
                  <div className="p-6 text-xs text-zinc-500 text-center">No ledger entries yet.</div>
                ) : (
                  <div className="divide-y divide-white/[0.06]">
                    {data.transactions.map((tx) => (
                      <div key={tx.id} className="px-5 py-3 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-medium text-white">{tx.title}</div>
                          <div className="text-[11px] font-mono tabular-nums text-zinc-500">
                            {tx.kind.toUpperCase()} · {tx.reference} · {new Date(tx.createdAt).toLocaleString()}
                          </div>
                        </div>
                        <div className="text-right font-mono tabular-nums">
                          <div className="text-white">{tx.amountBdt > 0 ? `৳${tx.amountBdt}` : 'Free / Reward'}</div>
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

      {/* bKash Balance Deposit Modal */}
      {depositOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitDeposit}
            className="w-full max-w-md rounded-2xl bg-[#18191D] border border-pink-500/35 p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-pink-400" />
                <h3 className="font-display font-bold text-white text-base">Top Up Balance via bKash</h3>
              </div>
              <button
                type="button"
                onClick={() => setDepositOpen(false)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-[#111214] border border-white/[0.08] text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-zinc-400">Send Money To (Personal)</span>
                <span className="font-mono font-bold text-white">{data?.bkashNumber || '01320355950'}</span>
              </div>
              <p className="text-zinc-400 leading-relaxed">
                Send Money from your bKash app to <strong className="text-white">01320355950</strong>, then submit the exact amount and TrxID. Verified by Platform Owner — never share PIN/OTP.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">Amount (৳50 – ৳50,000)</label>
              <input
                type="number"
                required
                min={50}
                max={50000}
                value={depAmount}
                onChange={(e) => setDepAmount(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm font-mono tabular-nums text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">Sender bKash Number</label>
              <input
                type="tel"
                required
                value={depSender}
                onChange={(e) => setDepSender(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm font-mono text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">bKash Transaction ID (TrxID)</label>
              <input
                type="text"
                required
                value={depTrxId}
                onChange={(e) => setDepTrxId(e.target.value.toUpperCase())}
                placeholder="BK9A8C7D2E"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#111214] border border-white/10 text-sm font-mono uppercase text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">Optional Note</label>
              <input
                type="text"
                maxLength={160}
                value={depNotes}
                onChange={(e) => setDepNotes(e.target.value)}
                placeholder="Store credit top-up"
                className="w-full px-3.5 py-2 rounded-xl bg-[#111214] border border-white/10 text-xs text-white"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDepositOpen(false)}
                className="min-h-[40px] px-4 py-2 text-xs text-zinc-400 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingDep}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-pink-600 to-[#6D5DF6] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {submittingDep && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Submit Top-Up Request</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {refundOrder && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitRefund}
            className="w-full max-w-md rounded-2xl bg-[#18191D] border border-white/10 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-white text-sm">Request Refund — {refundOrder.orderRef}</h3>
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
