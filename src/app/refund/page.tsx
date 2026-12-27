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
            <div className="rounded-2xl border border-emerald-300/25 bg-emerald-400/[0.06] p-4 sm:p-5">
              <h2 className="text-sm font-extrabold text-emerald-200 sm:text-base">
                আগে ফ্রি ব্যবহার করে দেখুন, তারপর সিদ্ধান্ত নিন
              </h2>
              <p className="mt-1.5 text-xs leading-6 text-slate-200 sm:text-sm">
                কেনার আগে যেন আপনি VocabSpeak-এর মান নিয়ে ১০০% সন্তুষ্ট হতে পারেন, সেজন্য প্রতিটি মডিউলের প্রথম প্যাক, IELTS Mock Test 01 এবং BD Live Model Test (২৫ মার্ক) সবার জন্য একদম ফ্রি রাখা হয়েছে।
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-950/55 p-4 sm:p-5">
              <p>
                VocabSpeak একটি ইনস্ট্যান্ট ডিজিটাল লার্নিং প্ল্যাটফর্ম — পেমেন্ট সম্পন্ন হওয়ার সাথে সাথেই আপনার ব্যক্তিগত অ্যাকাউন্টে আজীবনের (Lifetime) সব প্রিমিয়াম মডিউল, ৩০টি IELTS Mock ও রিসোর্স স্বয়ংক্রিয়ভাবে আনলক হয়ে যায়। ডিজিটাল পণ্য তাৎক্ষণিকভাবে সরবরাহ হয়ে যাওয়ায় অ্যাক্সেস চালু হওয়ার পর সাধারণত অর্থ ফেরত (Refund) প্রযোজ্য হয় না।
              </p>
            </div>

            <div className="rounded-2xl border border-amber-300/25 bg-amber-400/[0.06] p-4 sm:p-5">
              <h2 className="text-sm font-extrabold text-amber-200 sm:text-base">
                আমরা সবসময় আপনার পাশে আছি (ডাবল পেমেন্ট বা টেকনিক্যাল সহায়তা)
              </h2>
              <p className="mt-1.5 text-xs leading-6 text-slate-200 sm:text-sm">
                ভুলবশত দুবার টাকা কাটা গেলে অথবা পেমেন্টের পর কোনো প্রযুক্তিগত কারণে অ্যাক্সেস চালু হতে দেরি হলে, ২৪ ঘণ্টার মধ্যে ট্রানজেকশন আইডিসহ আমাদের সাপোর্টে জানালেই আমরা দ্রুত যাচাই করে তাৎক্ষণিক অ্যাক্সেস অথবা অতিরিক্ত অর্থ ফেরত নিশ্চিত করব।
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
