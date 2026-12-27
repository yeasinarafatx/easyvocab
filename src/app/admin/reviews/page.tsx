"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type PaymentMethod = "bkash" | "nagad";
type RequestStatus = "pending" | "approved" | "rejected";

type ReviewItem = {
  id: number;
  user_id: string;
  method: PaymentMethod;
  sender_mobile: string;
  trx_id: string;
  amount: number;
  status: RequestStatus;
  review_note: string | null;
  created_at: string;
};

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("bn-BD", {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default function AdminReviewsPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [rows, setRows] = useState<ReviewItem[]>([]);
  const [loadingRows, setLoadingRows] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [noteMap, setNoteMap] = useState<Record<number, string>>({});
  const [activeTab, setActiveTab] = useState<RequestStatus>("pending");
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const item of rows) {
      if (item.status === "pending") pending++;
      else if (item.status === "approved") approved++;
      else if (item.status === "rejected") rejected++;
    }
    return { pending, approved, rejected };
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = rows.filter((item) => item.status === activeTab);
    const ordered = activeTab === "pending" ? list : [...list].reverse();
    if (!q) return ordered;
    return ordered.filter(
      (item) =>
        item.sender_mobile.toLowerCase().includes(q) ||
        item.trx_id.toLowerCase().includes(q) ||
        String(item.id).includes(q) ||
        item.user_id.toLowerCase().includes(q)
    );
  }, [rows, activeTab, searchQuery]);

  const loadRows = async () => {
    setLoadingRows(true);
    setError(null);

    const { data, error: fetchError } = await supabase
      .from("payment_requests")
      .select("id, user_id, method, sender_mobile, trx_id, amount, status, review_note, created_at")
      .order("created_at", { ascending: true })
      .limit(100);

    setLoadingRows(false);

    if (fetchError) {
      setError(fetchError.message);
      return;
    }

    setRows((data as ReviewItem[]) ?? []);
  };

  useEffect(() => {
    let mounted = true;

    const init = async () => {
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user;

      if (!mounted) return;

      if (!user) {
        router.replace("/login");
        return;
      }

      const { data: adminRow } = await supabase
        .from("admin_users")
        .select("user_id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (!mounted) return;

      if (!adminRow?.user_id) {
        setIsAdmin(false);
        setReady(true);
        return;
      }

      setIsAdmin(true);
      setReady(true);
      await loadRows();
    };

    void init();
    return () => {
      mounted = false;
    };
  }, [router]);

  useEffect(() => {
    if (!ready || !isAdmin) return;

    let mounted = true;
    const timer = window.setInterval(() => {
      if (mounted) {
        void loadRows();
      }
    }, 12000);

    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [ready, isAdmin]);

  const review = async (requestId: number, decision: "approved" | "rejected") => {
    setBusyId(requestId);
    setError(null);
    setNotice(null);

    const note = noteMap[requestId]?.trim() || null;

    const { error: rpcError } = await supabase.rpc("review_payment_request", {
      p_request_id: requestId,
      p_decision: decision,
      p_review_note: note,
    });

    setBusyId(null);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }

    setNotice(`Request #${requestId} সফলভাবে ${decision === "approved" ? "Approved" : "Rejected"} করা হয়েছে।`);
    await loadRows();
  };

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0f0f1a] text-slate-100">
        <p className="text-sm font-semibold text-slate-300">Loading admin panel...</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="relative min-h-screen overflow-hidden bg-[#0f0f1a] text-slate-100">
        <main className="mx-auto flex min-h-screen w-full max-w-2xl items-center px-4 sm:px-6">
          <section className="w-full rounded-3xl border border-amber-200/25 bg-gradient-to-br from-slate-900/80 via-slate-900/72 to-[#122531]/70 p-6 text-center shadow-2xl shadow-black/35 backdrop-blur-xl sm:p-8">
            <h1 className="text-2xl font-extrabold">Admin Access Required</h1>
            <p className="mt-3 text-sm text-slate-300">এই পেজটি শুধু admin user এর জন্য।</p>
            <Link
              href="/dashboard"
              className="mt-6 inline-flex rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-5 py-2.5 text-sm font-extrabold text-[#0f0f1a]"
            >
              Dashboard
            </Link>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-12 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-amber-300/15 blur-3xl" />

      <main className="relative z-10 mx-auto w-full max-w-5xl px-3 py-5 sm:px-6 sm:py-10 lg:px-8">
        <section className="rounded-2xl border border-amber-300/30 bg-gradient-to-b from-amber-400/10 via-[#0d1422]/96 to-[#050811]/98 p-4 shadow-2xl shadow-black/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-xl sm:rounded-3xl sm:p-7">
          {/* Header */}
          <div className="flex flex-col gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-amber-300 sm:text-xs">
                Admin Panel
              </p>
              <h1 className="mt-1 text-2xl font-extrabold text-white sm:text-3xl">
                Payment Review Queue
              </h1>
              <p className="mt-1 text-xs font-semibold text-slate-300 sm:text-sm">
                বিকাশ/নগদ পেমেন্ট যাচাই করে ১ ক্লিকে Approve বা Reject করুন।
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={loadRows}
                className="cursor-pointer rounded-xl border border-amber-300/35 bg-amber-400/15 px-3 py-2 text-xs font-bold text-amber-100 transition hover:bg-amber-400/25 sm:px-4 sm:text-sm"
              >
                {loadingRows ? "⟳ লোড হচ্ছে..." : "⟳ Refresh"}
              </button>
              <Link
                href="/admin/resources"
                className="inline-flex items-center justify-center rounded-xl border border-cyan-300/35 bg-cyan-400/12 px-3 py-2 text-xs font-bold text-cyan-100 transition hover:bg-cyan-400/20 sm:px-4 sm:text-sm"
              >
                📂 Resources
              </Link>
              <Link
                href="/admin/analytics"
                className="inline-flex items-center justify-center rounded-xl border border-emerald-300/35 bg-emerald-400/12 px-3 py-2 text-xs font-bold text-emerald-100 transition hover:bg-emerald-400/20 sm:px-4 sm:text-sm"
              >
                📊 Analytics
              </Link>
              <Link
                href="/dashboard"
                className="inline-flex items-center justify-center rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-bold text-slate-100 transition hover:bg-white/20 sm:px-4 sm:text-sm"
              >
                ← Dashboard
              </Link>
            </div>
          </div>

          {/* Status Filter Tabs */}
          <div className="mt-4 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("pending")}
              className={`cursor-pointer rounded-xl border px-2.5 py-2.5 text-center transition sm:px-4 ${
                activeTab === "pending"
                  ? "border-amber-300/60 bg-amber-400/20 text-amber-100 shadow-md shadow-amber-500/10"
                  : "border-white/12 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]"
              }`}
            >
              <p className="text-[11px] font-bold sm:text-xs">⏳ Pending</p>
              <p className="mt-0.5 text-lg font-extrabold text-white sm:text-xl">{counts.pending}</p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("approved")}
              className={`cursor-pointer rounded-xl border px-2.5 py-2.5 text-center transition sm:px-4 ${
                activeTab === "approved"
                  ? "border-emerald-300/60 bg-emerald-400/20 text-emerald-100 shadow-md shadow-emerald-500/10"
                  : "border-white/12 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]"
              }`}
            >
              <p className="text-[11px] font-bold sm:text-xs">✅ Approved</p>
              <p className="mt-0.5 text-lg font-extrabold text-white sm:text-xl">{counts.approved}</p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("rejected")}
              className={`cursor-pointer rounded-xl border px-2.5 py-2.5 text-center transition sm:px-4 ${
                activeTab === "rejected"
                  ? "border-rose-300/60 bg-rose-400/20 text-rose-100 shadow-md shadow-rose-500/10"
                  : "border-white/12 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]"
              }`}
            >
              <p className="text-[11px] font-bold sm:text-xs">❌ Rejected</p>
              <p className="mt-0.5 text-lg font-extrabold text-white sm:text-xl">{counts.rejected}</p>
            </button>
          </div>

          {/* Search Input */}
          <div className="mt-4">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="🔍 মোবাইল নম্বর, TRX ID বা Request # খুঁজুন..."
              className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-4 py-2.5 text-sm font-medium text-white outline-none placeholder:text-slate-400 focus:border-cyan-300/50"
            />
          </div>

          {notice ? (
            <p className="mt-4 rounded-xl border border-emerald-300/40 bg-emerald-400/15 px-3.5 py-2.5 text-xs font-bold text-emerald-100 sm:text-sm">
              ✅ {notice}
            </p>
          ) : null}
          {error ? (
            <p className="mt-4 rounded-xl border border-rose-300/40 bg-rose-400/15 px-3.5 py-2.5 text-xs font-bold text-rose-100 sm:text-sm">
              ⚠️ {error}
            </p>
          ) : null}

          {/* Payment Request Cards */}
          <div className="mt-5 space-y-3.5">
            {filteredRows.length === 0 ? (
              <div className="rounded-2xl border border-white/12 bg-white/[0.04] px-4 py-8 text-center">
                <p className="text-sm font-semibold text-slate-300">
                  {activeTab === "pending"
                    ? "🎉 দারুণ! এখন কোনো pending payment request নেই।"
                    : `কোনো ${activeTab} request পাওয়া যায়নি।`}
                </p>
              </div>
            ) : (
              filteredRows.map((row) => {
                const isBkash = row.method === "bkash";
                const mobileKey = `mob-${row.id}`;
                const trxKey = `trx-${row.id}`;

                return (
                  <article
                    key={row.id}
                    className="rounded-2xl border border-cyan-200/20 bg-gradient-to-br from-slate-900/90 via-[#162334]/85 to-[#10252d]/85 p-4 shadow-lg shadow-black/25 sm:p-5"
                  >
                    {/* Top Row: ID, Method, Amount, Time */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-extrabold text-white">
                          #{row.id}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider ${
                            isBkash
                              ? "border border-pink-400/45 bg-pink-500/20 text-pink-200"
                              : "border border-orange-400/45 bg-orange-500/20 text-orange-200"
                          }`}
                        >
                          {row.method}
                        </span>
                        <span className="text-xs font-semibold text-slate-400">
                          {formatDateTime(row.created_at)}
                        </span>
                      </div>
                      <span className="text-xl font-extrabold text-amber-300">৳{row.amount}</span>
                    </div>

                    {/* Key Details: Mobile + TRX with 1-tap Copy */}
                    <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Sender Mobile
                          </p>
                          <p className="mt-0.5 truncate text-sm font-extrabold text-white">
                            {row.sender_mobile}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(mobileKey, row.sender_mobile)}
                          className="shrink-0 cursor-pointer rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-bold text-cyan-100 transition hover:bg-white/20"
                        >
                          {copiedKey === mobileKey ? "✓ কপি" : "কপি"}
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Transaction ID (TRX)
                          </p>
                          <p className="mt-0.5 truncate font-mono text-sm font-extrabold text-cyan-200">
                            {row.trx_id}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(trxKey, row.trx_id)}
                          className="shrink-0 cursor-pointer rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-bold text-cyan-100 transition hover:bg-white/20"
                        >
                          {copiedKey === trxKey ? "✓ কপি" : "কপি"}
                        </button>
                      </div>
                    </div>

                    <p className="mt-2.5 truncate text-[11px] font-medium text-slate-400">
                      User ID: <span className="font-mono text-slate-300">{row.user_id}</span>
                    </p>

                    {row.status === "pending" ? (
                      <>
                        {/* Quick Note Presets + Input */}
                        <div className="mt-3.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {["Verified ✓", "TRX mismatch", "Amount mismatch"].map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => setNoteMap((prev) => ({ ...prev, [row.id]: preset }))}
                                className="cursor-pointer rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-cyan-300/40 hover:bg-white/12"
                              >
                                {preset}
                              </button>
                            ))}
                          </div>
                          <input
                            value={noteMap[row.id] ?? ""}
                            onChange={(e) =>
                              setNoteMap((prev) => ({ ...prev, [row.id]: e.target.value }))
                            }
                            placeholder="Review note লিখুন (অপশনাল)..."
                            className="mt-2 w-full rounded-xl border border-white/20 bg-[#0d1526] px-3.5 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-amber-300/60"
                          />
                        </div>

                        {/* 50/50 Full-Width Thumb-Friendly Action Buttons */}
                        <div className="mt-3.5 grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            disabled={busyId === row.id}
                            onClick={() => review(row.id, "approved")}
                            className="cursor-pointer rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-4 py-3 text-sm font-extrabold text-[#0f0f1a] shadow-md shadow-emerald-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {busyId === row.id ? "প্রসেস হচ্ছে..." : "✅ Approve"}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === row.id}
                            onClick={() => review(row.id, "rejected")}
                            className="cursor-pointer rounded-xl border border-rose-400/50 bg-rose-500/20 px-4 py-3 text-sm font-extrabold text-rose-100 transition hover:bg-rose-500/30 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {busyId === row.id ? "প্রসেস হচ্ছে..." : "❌ Reject"}
                          </button>
                        </div>
                      </>
                    ) : row.review_note ? (
                      <p className="mt-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-semibold text-slate-200">
                        Note: {row.review_note}
                      </p>
                    ) : null}
                  </article>
                );
              })
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
