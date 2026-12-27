import Link from "next/link";

export const metadata = {
  title: "প্রাইভেসি পলিসি | VocabSpeak",
  description: "VocabSpeak ব্যবহারকারীদের ব্যক্তিগত তথ্যের নিরাপত্তা ও গোপনীয়তা নীতিমালা।",
};

export default function PrivacyPage() {
  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-10 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />

      <main className="relative z-10 mx-auto w-full max-w-4xl px-3 py-6 sm:px-6 sm:py-10">
        <article className="rounded-3xl border border-cyan-300/30 bg-gradient-to-b from-cyan-400/12 via-[#0d1828]/95 to-[#070b14]/98 p-5 shadow-2xl shadow-black/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl sm:p-8 lg:p-10">
          <div className="flex flex-col gap-3 border-b border-white/10 pb-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-200">
                Privacy Policy
              </p>
              <h1 className="mt-1.5 text-2xl font-black text-white sm:text-3xl">
                প্রাইভেসি পলিসি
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
            <section className="rounded-2xl border border-white/10 bg-slate-950/55 p-4 sm:p-5">
              <h2 className="text-base font-extrabold text-cyan-200">তথ্যের গোপনীয়তা</h2>
              <p className="mt-1.5">
                আপনি যদি VocabSpeak-এর সাথে যুক্ত কোনো প্রিমিয়াম প্যাক ক্রয় করেন বা ফ্রি অ্যাকাউন্ট তৈরি করেন, তবে আপনার ব্যক্তিগত তথ্যের গোপনীয়তা রক্ষা করা আমাদের সর্বোচ্চ অগ্রাধিকার। আমরা কখনোই কোনো তৃতীয় পক্ষের (Third-party) সাথে আপনার ব্যক্তিগত ইমেইল, ফোন নম্বর বা পেমেন্ট তথ্য বিক্রি বা শেয়ার করি না।
              </p>
            </section>

            <section className="rounded-2xl border border-white/10 bg-slate-950/55 p-4 sm:p-5">
              <h2 className="text-base font-extrabold text-emerald-200">আপনার তথ্য আমরা কী কাজে ব্যবহার করি</h2>
              <ul className="mt-2 space-y-1.5 text-xs leading-6 text-slate-200 sm:text-sm">
                <li>• আপনার অ্যাকাউন্ট লগইন, পেমেন্ট যাচাই এবং তাৎক্ষণিক ডিজিটাল অ্যাক্সেস নিশ্চিত করতে।</li>
                <li>• মোবাইল ও ল্যাপটপের মধ্যে আপনার শেখা শব্দ, মক টেস্ট স্কোর ও স্ট্রিক ক্লাউডে সিঙ্ক রাখতে।</li>
                <li>• শুধুমাত্র VocabSpeak-এর গুরুত্বপূর্ণ আপডেট, স্টাডি রিমাইন্ডার বা নতুন মডিউল সম্পর্কে জানাতে।</li>
              </ul>
            </section>

            <section className="rounded-2xl border border-white/10 bg-slate-950/55 p-4 sm:p-5">
              <h2 className="text-base font-extrabold text-amber-200">লোকাল ছবি ও ডিভাইস নিরাপত্তা</h2>
              <p className="mt-1.5 text-xs leading-6 text-slate-200 sm:text-sm">
                আপনি যদি প্রোফাইল অ্যাভাটার হিসেবে ফোন থেকে নিজের ছবি যুক্ত করেন, তবে সেটি শুধুমাত্র আপনার নিজের ডিভাইসেই (`localStorage`) সংরক্ষিত থাকে — আমাদের সার্ভারে আপলোড হয় না। শেয়ার কার্ডেও আপনার ইমেইল সম্পূর্ণ গোপন রাখা হয়।
              </p>
            </section>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5 text-xs text-slate-400">
            <span>ধন্যবাদ — টিম VocabSpeak</span>
            <div className="flex items-center gap-4">
              <Link href="/about" className="font-bold text-cyan-200 hover:underline">
                আমাদের সম্পর্কে
              </Link>
              <Link href="/terms" className="font-bold text-cyan-200 hover:underline">
                শর্তাবলী
              </Link>
              <Link href="/refund" className="font-bold text-cyan-200 hover:underline">
                অর্থ ফেরত নীতি
              </Link>
            </div>
          </div>
        </article>
      </main>
    </div>
  );
}
