"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type AdminUserItem = {
  id: string;
  name: string;
  email: string;
  mobile: string;
  isPremium: boolean;
  premiumUnlockedAt: string | null;
  createdAt: string;
};

type FilterTab = "all" | "premium" | "free";

export default function AdminUsersPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterTab, setFilterTab] = useState<FilterTab>("all");
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setError(null);
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    if (!token) {
      router.replace("/login");
      return;
    }

    const res = await fetch("/api/admin/users", {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (res.status === 403) {
      setIsAdmin(false);
      setLoading(false);
      return;
    }

    const payload = (await res.json()) as {
      ok?: boolean;
      users?: AdminUserItem[];
      error?: string;
    };

    if (!res.ok || !payload.ok) {
      setError(payload.error || "ইউজার লিস্ট লোড করা যায়নি।");
      setLoading(false);
      return;
    }

    setIsAdmin(true);
    setUsers(payload.users ?? []);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const counts = useMemo(() => {
    let premium = 0;
    let free = 0;
    for (const u of users) {
      if (u.isPremium) premium++;
      else free++;
    }
    return { all: users.length, premium, free };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (filterTab === "premium" && !u.isPremium) return false;
      if (filterTab === "free" && u.isPremium) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.mobile.toLowerCase().includes(q)
      );
    });
  }, [users, searchQuery, filterTab]);

  const handleToggleAccess = async (target: AdminUserItem) => {
    const nextPremium = !target.isPremium;
    const confirmMsg = nextPremium
      ? `"${target.name}" (${target.email})-কে Premium অ্যাক্সেস দিতে চান?`
      : `"${target.name}" (${target.email})-এর Premium অ্যাক্সেস বন্ধ (Revoke) করতে চান?`;

    if (!window.confirm(confirmMsg)) return;

    setBusyUserId(target.id);
    setNotice(null);
    setError(null);

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        router.replace("/login");
        return;
      }

      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          userId: target.id,
          isPremium: nextPremium,
          reason: nextPremium ? "Granted by Admin" : "Revoked by Admin",
        }),
      });

      const payload = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !payload.ok) {
        setError(payload.error || "আপডেট করা যায়নি।");
        return;
      }

      setUsers((prev) =>
        prev.map((u) =>
          u.id === target.id
            ? {
                ...u,
                isPremium: nextPremium,
                premiumUnlockedAt: nextPremium ? new Date().toISOString() : null,
              }
            : u
        )
      );
      setNotice(
        nextPremium
          ? `✅ "${target.name}"-কে প্রিমিয়াম অ্যাক্সেস দেওয়া হয়েছে।`
          : `🚫 "${target.name}"-এর প্রিমিয়াম অ্যাক্সেস বন্ধ করা হয়েছে।`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "আপডেট এরর");
    } finally {
      setBusyUserId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0f0f1a] text-slate-200">
        <p className="text-sm font-semibold">ইউজার লিস্ট লোড হচ্ছে...</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0f0f1a] px-4 text-center text-slate-100">
        <h1 className="text-xl font-extrabold text-rose-300">Admin Access Required</h1>
        <Link
          href="/dashboard"
          className="mt-4 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-bold"
        >
          ← ড্যাশবোর্ডে ফিরুন
        </Link>
      </div>
    );
  }

  return (
    <div className="relative min-h-[100dvh] overflow-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-8 h-72 w-72 rounded-full bg-cyan-400/15 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-rose-400/12 blur-3xl" />

      <main className="relative z-10 mx-auto w-full max-w-5xl px-3 py-5 sm:px-6 sm:py-8">
        <section className="rounded-3xl border border-cyan-200/20 bg-slate-900/80 p-4 shadow-2xl shadow-black/40 backdrop-blur-xl sm:p-7">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-extrabold text-white sm:text-2xl">
                👥 User Access Manager
              </h1>
              <p className="mt-1 text-xs text-slate-300 sm:text-sm">
                যেকোনো ইউজারের Premium অ্যাক্সেস ১ ক্লিকে অন বা অফ করুন (অফ করলে সে আবার পেমেন্ট করে অ্যাক্সেস নিতে পারবে)।
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadUsers()}
                className="cursor-pointer rounded-xl border border-cyan-300/35 bg-cyan-400/15 px-3.5 py-2 text-xs font-bold text-cyan-100 transition hover:bg-cyan-400/25"
              >
                🔄 Refresh
              </button>
              <Link
                href="/dashboard"
                className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-slate-100 transition hover:bg-white/20"
              >
                ← ড্যাশবোর্ড
              </Link>
            </div>
          </div>

          {/* Search & Filter Tabs */}
          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: `সব (${counts.all})` },
                  { id: "premium", label: `Premium (${counts.premium})` },
                  { id: "free", label: `Free (${counts.free})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    filterTab === tab.id
                      ? "border border-cyan-300/60 bg-cyan-400/20 text-cyan-100"
                      : "border border-white/15 bg-white/5 text-slate-300 hover:bg-white/12"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="নাম, ইমেইল বা মোবাইল দিয়ে খুঁজুন..."
              className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-3.5 py-2 text-sm text-white placeholder:text-slate-400 focus:border-cyan-300/60 focus:outline-none sm:w-72"
            />
          </div>

          {notice ? (
            <div className="mt-4 rounded-xl border border-emerald-300/40 bg-emerald-400/15 px-4 py-2.5 text-xs font-bold text-emerald-100 sm:text-sm">
              {notice}
            </div>
          ) : null}

          {error ? (
            <div className="mt-4 rounded-xl border border-rose-400/40 bg-rose-500/15 px-4 py-2.5 text-xs font-bold text-rose-200 sm:text-sm">
              ❌ {error}
            </div>
          ) : null}

          {/* User List */}
          <div className="mt-5 space-y-2.5">
            {filteredUsers.length === 0 ? (
              <p className="rounded-2xl border border-white/10 bg-slate-950/40 px-4 py-8 text-center text-sm text-slate-400">
                কোনো ইউজার পাওয়া যায়নি।
              </p>
            ) : (
              filteredUsers.map((u) => {
                const isBusy = busyUserId === u.id;
                return (
                  <div
                    key={u.id}
                    className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-slate-950/55 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-extrabold text-white sm:text-base">
                          {u.name}
                        </p>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                            u.isPremium
                              ? "border-emerald-300/50 bg-emerald-400/20 text-emerald-200"
                              : "border-slate-500/40 bg-slate-700/30 text-slate-300"
                          }`}
                        >
                          {u.isPremium ? "Premium" : "Free"}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-300">
                        {u.email}
                        {u.mobile ? ` • 📱 ${u.mobile}` : ""}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleAccess(u)}
                      className={`w-full shrink-0 cursor-pointer rounded-xl border px-4 py-2 text-xs font-extrabold transition active:scale-95 disabled:opacity-50 sm:w-auto ${
                        u.isPremium
                          ? "border-rose-400/45 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
                          : "border-emerald-300/50 bg-emerald-400/20 text-emerald-100 hover:bg-emerald-400/30"
                      }`}
                    >
                      {isBusy
                        ? "আপডেট হচ্ছে..."
                        : u.isPremium
                          ? "🚫 অ্যাক্সেস বন্ধ করুন"
                          : "✅ প্রিমিয়াম দিন"}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
