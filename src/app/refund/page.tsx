import Link from "next/link";

export const metadata = {
  title: "রিফান্ড ও অর্থ ফেরত নীতি | VocabSpeak",
  description: "VocabSpeak ডিজিটাল পণ্যের অর্থ ফেরত ও রিফান্ড নীতিমালা।",
};

export default function RefundPage() {
  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-10 h-72 w-72 rounded-full bg-rose-400/18 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-cyan-300/15 blur-3xl" />

      <main className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-3xl flex-col justify-center px-3 py-6 sm:px-6 sm:py-10">
        <article className="rounded-3xl border border-rose-300/30 bg-gradient-to-b from-rose-400/12 via-[#151522]/95 to-[#070b14]/98 p-5 shadow-2xl shadow-black/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl sm:p-8 lg:p-10">
          <div className="flex flex-col gap-3 border-b border-white/10 pb-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-rose-200">
                Refund Policy
              </p>
              <h1 className="mt-1.5 text-2xl font-black text-white sm:text-3xl">
                রিফান্ড ও অর্থ ফেরত নীতি
              </h1>
            </div>
            <Link
              href="/"
              className="inline-flex shrink-0 items-center self-start rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold text-slate-100 transition hover:bg-white/20 sm:text-sm"
            >
              ← হোম পেজ
            </Link>
          </div>

          <div className="mt-6 space-y-4 text-sm leading-7 text-slate-200 sm:text-[15px]">
            <div className="rounded-2xl border border-white/10 bg-slate-950/55 p-4 sm:p-5">
              <p>
                VocabSpeak একটি সম্পূর্ণ ডিজিটাল শিক্ষামূলক পণ্য, যার প্রিমিয়াম অ্যাক্সেস পেমেন্টের সাথে সাথেই আপনার অ্যাকাউন্টে চালু হয়ে যায়। তাই একবার প্রিমিয়াম কেনা এবং অ্যাক্সেস বিতরণ সম্পন্ন হয়ে গেলে কোনো ধরনের অর্থ ফেরত (Refund) প্রযোজ্য নয়।
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-300/25 bg-emerald-400/[0.06] p-4 sm:p-5">
              <h2 className="text-sm font-extrabold text-emerald-200 sm:text-base">
                পেমেন্ট করার আগে ফ্রি ট্রায়াল নিন
              </h2>
              <p className="mt-1.5 text-xs leading-6 text-slate-200 sm:text-sm">
                কেনার আগে যাতে আপনি অ্যাপের মান নিয়ে ১০০% নিশ্চিত হতে পারেন, সেজন্য প্রতিটি মডিউলের প্রথম প্যাক, IELTS Mock Test 01, BD Live Model Test (২৫ মার্ক) এবং লাইভ ডেমো সবার জন্য ফ্রি রাখা হয়েছে।
              </p>
            </div>

            <div className="rounded-2xl border border-amber-300/25 bg-amber-400/[0.06] p-4 sm:p-5">
              <h2 className="text-sm font-extrabold text-amber-200 sm:text-base">
                ব্যতিক্রম (ডাবল পেমেন্ট বা টেকনিক্যাল ত্রুটি)
              </h2>
              <p className="mt-1.5 text-xs leading-6 text-slate-200 sm:text-sm">
                যদি ভুলবশত একই অ্যাকাউন্টের জন্য দুবার টাকা কাটা যায় অথবা পেমেন্টের পর প্রযুক্তিগত কারণে অ্যাক্সেস চালু না হয়, তবে ২৪ ঘণ্টার মধ্যে ট্রানজেকশন আইডিসহ আমাদের Facebook সাপোর্টে যোগাযোগ করলে আমরা যাচাই করে তাৎক্ষণিক সমাধান বা অতিরিক্ত অর্থ ফেরত দেব।
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5 text-xs text-slate-400">
            <span>ধন্যবাদ — টিম VocabSpeak</span>
            <div className="flex items-center gap-4">
              <Link href="/terms" className="font-bold text-cyan-200 hover:underline">
                শর্তাবলী
              </Link>
              <Link href="/privacy" className="font-bold text-cyan-200 hover:underline">
                প্রাইভেসি পলিসি
              </Link>
            </div>
          </div>
        </article>
      </main>
    </div>
  );
}
