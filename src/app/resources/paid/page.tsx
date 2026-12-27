"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { trackModuleActivity } from "@/lib/activityTracker";
import { supabase } from "@/lib/supabase";

interface Resource {
  id: string;
  title: string;
  file_url: string;
  size_bytes: number;
}

export default function PaidResourcesPage() {
  const [resources, setResources] = useState<Resource[]>([]);
  const [loading, setLoading] = useState(true);
  const [isPremium, setIsPremium] = useState(false);
  const router = useRouter();

  useEffect(() => {
    checkAccessAndFetch();
  }, []);

  const checkAccessAndFetch = async () => {
    try {
      // Check user premium status
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session?.user) {
        setIsPremium(false);
        setResources([]);
        setLoading(false);
        router.replace("/payment?redirect=%2Fresources%2Fpaid");
        return;
      } else {
        const { data: profile } = await supabase
          .from("profiles")
          .select("is_premium")
          .eq("id", session.user.id)
          .single();

        const premium = Boolean(profile?.is_premium);
        setIsPremium(premium);

        if (!premium) {
          setResources([]);
          setLoading(false);
          router.replace("/payment?redirect=%2Fresources%2Fpaid");
          return;
        }
      }

      // Stale-while-revalidate: render cached list in 0ms, then always refresh from DB
      const cacheKey = "paid_resources_cache";
      const cachedData = localStorage.getItem(cacheKey);
      if (cachedData) {
        try {
          const parsedData = JSON.parse(cachedData) as Resource[];
          setResources(parsedData);
          setLoading(false);
        } catch (e) {
          console.warn("Could not parse cached paid resources", e);
        }
      }

      // Always fetch fresh paid resources so new uploads appear immediately
      const { data, error: fetchError } = await supabase
        .from("resources")
        .select("id, title, file_url, size_bytes")
        .eq("is_free", false)
        .eq("visible", true)
        .order("order", { ascending: true });

      if (fetchError) {
        console.warn("Paid resources fetch failed:", fetchError.message);
        // Try to use stale cache if available
        if (cachedData) {
          try {
            const parsedData = JSON.parse(cachedData) as Resource[];
            setResources(parsedData);
          } catch (e) {
            console.warn("Could not parse cached paid resources", e);
          }
        }
      } else {
        const resourcesData = (data || []) as Resource[];
        setResources(resourcesData);
        
        // Cache the data
        try {
          localStorage.setItem(cacheKey, JSON.stringify(resourcesData));
          localStorage.setItem(`${cacheKey}_time`, Date.now().toString());
        } catch (e) {
          // localStorage full, continue anyway
          console.warn("Could not cache paid resources", e);
        }
      }
    } catch (err: any) {
      console.warn("Paid resource check failed:", err?.message || err);
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async (resourceId: string, resourceTitle: string) => {
    if (!isPremium) {
      router.push("/payment");
      return;
    }

    try {
      let { data: { session } } = await supabase.auth.getSession();

      // Refresh token if close to expiration (less than 15 minutes)
      if (session?.expires_at) {
        const expiresAt = new Date(session.expires_at * 1000);
        const now = new Date();
        const minutesUntilExpiry = (expiresAt.getTime() - now.getTime()) / 1000 / 60;
        
        if (minutesUntilExpiry < 15) {
          const { data: refreshed } = await supabase.auth.refreshSession();
          if (refreshed?.session) {
            session = refreshed.session;
          }
        }
      }

      // Check for cached URL (valid for 50 minutes out of 60-minute expiration)
      const cacheKey = `dl_url_${resourceId}`;
      const cachedUrl = localStorage.getItem(cacheKey);
      const cachedTime = localStorage.getItem(`${cacheKey}_time`);
      
      if (cachedUrl && cachedTime) {
        const ageMinutes = (Date.now() - parseInt(cachedTime)) / 1000 / 60;
        if (ageMinutes < 50) {
          // Cache still valid, use cached URL directly
          window.location.href = cachedUrl;
          return;
        }
      }

      const headers: HeadersInit = {};
      if (session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`;
      }

      const response = await fetch(`/api/resources/download?id=${resourceId}`, {
        headers,
      });

      const payload = await response.json().catch(() => null) as { downloadUrl?: string; error?: string } | null;

      if (!response.ok) {
        alert(`Download failed: ${payload?.error || "Unknown error"}`);
        return;
      }

      if (payload?.downloadUrl) {
        trackModuleActivity("resources");
        // Cache the URL for future downloads
        try {
          localStorage.setItem(cacheKey, payload.downloadUrl);
          localStorage.setItem(`${cacheKey}_time`, Date.now().toString());
        } catch (e) {
          // localStorage full or disabled, continue anyway
          console.warn("Could not cache download URL", e);
        }
        window.location.href = payload.downloadUrl;
      } else {
        alert("Download URL not found");
      }
    } catch (err) {
      console.error("Download error:", err);
      alert("Download failed. Please try again.");
    }
  };


  if (loading) return (
    <div className="flex min-h-screen items-center justify-center bg-[#0f0f1a] text-slate-100">
      <p>Loading resources...</p>
    </div>
  );

  if (!isPremium) {
    return null;
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-12 h-72 w-72 rounded-full bg-amber-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />

      <main className="relative z-10 mx-auto w-full max-w-6xl px-3 py-6 sm:px-6 sm:py-10 lg:px-8">
        <div className="rounded-3xl border border-amber-300/30 bg-gradient-to-b from-amber-400/14 via-[#191614]/95 to-[#070b14]/98 p-5 shadow-2xl shadow-black/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl sm:p-8">
          <div className="mb-7 flex flex-col gap-3 border-b border-white/10 pb-6 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-200">Library</p>
              <h1 className="mt-1.5 text-2xl font-black text-amber-100 sm:text-4xl">Premium Resources</h1>
              <p className="mt-2 text-xs text-slate-300 sm:text-sm">প্রিমিয়াম সদস্যদের জন্য বিশেষ সামগ্রী ডাউনলোড করুন</p>
            </div>
            <Link
              href="/dashboard"
              className="inline-flex shrink-0 items-center self-start rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-slate-100 transition hover:bg-white/20 sm:text-sm"
            >
              ← ড্যাশবোর্ড
            </Link>
          </div>

          {resources.length === 0 ? (
            <div className="rounded-lg border border-white/10 bg-white/5 p-12 text-center">
              <p className="text-slate-300">কোনো প্রিমিয়াম সামগ্রী পাওয়া যায়নি।</p>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-2">
              {resources.map((item) => (
                <div
                  key={item.id}
                  className="group relative overflow-hidden rounded-2xl border border-amber-300/35 bg-gradient-to-br from-amber-400/12 via-slate-900/60 to-slate-900/40 shadow-xl shadow-amber-400/15 transition-all duration-300 hover:-translate-y-1 hover:border-amber-300/60 hover:shadow-2xl hover:shadow-amber-400/25"
                >
                  <div className="absolute -inset-px rounded-2xl bg-gradient-to-br from-amber-400/20 to-orange-400/10 opacity-0 blur-xl transition-all duration-300 group-hover:opacity-100 -z-10" />

                  <div className="relative z-10 p-5 md:p-6">
                    <div className="mb-4 flex items-start justify-between gap-4">
                      <img
                        src="/icons/premium/trophy-front-premium.svg"
                        alt="Unlocked premium resource"
                        className="h-7 w-7 flex-shrink-0"
                      />

                      <span className="inline-block flex-shrink-0 whitespace-nowrap rounded-full border border-emerald-300/50 bg-emerald-400/25 px-2.5 py-0.5 text-xs font-bold text-emerald-200">
                        ✓ Unlocked
                      </span>
                    </div>

                    <h3 className="mb-1.5 line-clamp-2 text-base font-bold text-amber-50 transition group-hover:text-amber-100 md:text-lg">
                      {item.title}
                    </h3>

                    <p className="mb-3.5 text-xs text-slate-400">
                      {item.size_bytes ? `${(item.size_bytes / 1024 / 1024).toFixed(2)} MB` : "Size unknown"}
                    </p>

                    <button
                      onClick={() => handleDownload(item.id, item.title)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-amber-400 to-orange-400 px-3 py-2 text-xs font-bold text-[#0f0f1a] shadow-lg shadow-amber-400/30 transition-all duration-300 hover:brightness-110 hover:shadow-xl hover:shadow-amber-300/40"
                    >
                      <span>⬇️</span>
                      <span>Download</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="mt-8 border-t border-white/10 pt-6">
            <Link href="/dashboard" className="inline-flex items-center text-amber-300 hover:text-amber-200 transition">
              ← Back to Dashboard
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
