import Link from "next/link";

export const metadata = {
  title: "শর্তাবলী ও ব্যবহারবিধি | VocabSpeak",
  description: "VocabSpeak ব্যবহারের শর্তাবলী, অ্যাকাউন্ট নিরাপত্তা, পাইরেসি প্রতিরোধ ও রিফান্ড নীতি।",
};

export default function TermsPage() {
  const rules = [
    {
      title: "১. অ্যাকাউন্ট হস্তান্তরযোগ্য নয় (Credential Sharing Policy)",
      body: "VocabSpeak-এর প্রতিটি প্রিমিয়াম অ্যাকাউন্ট শুধুমাত্র একজন নির্দিষ্ট ব্যবহারকারীর ব্যক্তিগত ব্যবহারের জন্য। আপনার লগইন ইমেইল বা পাসওয়ার্ড বন্ধু, পরিবার বা অন্য কারো সাথে শেয়ার করা সম্পূর্ণ নিষিদ্ধ। একাধিক ব্যক্তির মধ্যে অ্যাকাউন্ট শেয়ারিং বা অস্বাভাবিক অ্যাক্সেস শনাক্ত হলে VocabSpeak কোনো পূর্বনোটিশ ছাড়াই অ্যাকাউন্টটি স্থায়ীভাবে ব্যান (Ban) করার পূর্ণ অধিকার সংরক্ষণ করে এবং এক্ষেত্রে কোনো অর্থ ফেরত দেওয়া হবে না।",
    },
    {
      title: "২. এক সময়ে একটি ডিভাইস নীতি",
      body: "সেরা পারফরম্যান্স ও নিরাপত্তার জন্য এক সময়ে একটি ডিভাইসে লগইন করে ব্যবহার করার পরামর্শ দেওয়া হয়। নতুন কোনো ডিভাইসে লগইন করতে চাইলে পূর্ববর্তী ডিভাইস থেকে লগআউট করে নিন।",
    },
    {
      title: "৩. পাইরেসি ও কপিরাইট প্রতিরোধ",
      body: "VocabSpeak-এর সকল ভোকাবুলারি প্যাক, স্টুডিও অডিও ক্লিপ, IELTS মক টেস্ট, BD Admission & Job প্রশ্ন ব্যাংক, পিডিএফ রিসোর্স ও সফটওয়্যার ডিজাইন আমাদের মেধাস্বত্ব। অনুমতি ছাড়া কোনো কন্টেন্ট কপি, স্ক্রিন-রেকর্ড করে পুনঃবিক্রি বা বেআইনিভাবে বিতরণ করলে বাংলাদেশের প্রচলিত কপিরাইট আইন অনুযায়ী আইনি ব্যবস্থা গ্রহণ করা হবে।",
    },
    {
      title: "৪. সাফল্যের দাবি পরিত্যাগ (No Guaranteed Score Disclaimer)",
      body: "VocabSpeak একটি বিজ্ঞানসম্মত অনুশীলন ও প্রস্তুতি প্ল্যাটফর্ম, যা শিক্ষার্থীদের শব্দভান্ডার, স্পোকেন ও পরীক্ষার দক্ষতা বাড়াতে সাহায্য করে। তবে কোনো নির্দিষ্ট পরীক্ষায় (IELTS, BCS, বিশ্ববিদ্যালয় ভর্তি বা ব্যাংক জব) নির্দিষ্ট ব্যান্ড স্কোর বা চান্স পাওয়ার শতভাগ গ্যারান্টি প্রদান করে না — ফলাফল সম্পূর্ণভাবে শিক্ষার্থীর নিজস্ব নিয়মিত অনুশীলনের ওপর নির্ভরশীল।",
    },
    {
      title: "৫. প্রচার ও রিভিউ নীতি",
      body: "আপনি যদি স্বেচ্ছায় আমাদের অ্যাপে বা সোশ্যাল মিডিয়া কমিউনিটিতে কোনো রিভিউ, প্রগ্রেস কার্ড বা অভিজ্ঞতা শেয়ার করেন, তবে VocabSpeak সেটি আমাদের শিক্ষামূলক ও প্রচারমূলক কার্যক্রমে ব্যবহার করার অধিকার রাখবে।",
    },
    {
      title: "৬. ডিজিটাল অ্যাক্সেস ও সাপোর্ট নীতি",
      body: "bKash / Nagad পেমেন্ট যাচাই হওয়ার সাথে সাথেই ডিজিটাল প্রিমিয়াম অ্যাক্সেস চালু হয়ে যায়। পেমেন্ট বা অ্যাক্সেস সংক্রান্ত কোনো প্রযুক্তিগত ত্রুটি দেখা দিলে পেমেন্টের ২৪ ঘণ্টার মধ্যে আমাদের অফিশিয়াল সাপোর্টে যোগাযোগ করুন — আমরা দ্রুত সমাধান করে দেব।",
    },
    {
      title: "৭. রিফান্ড নীতি (Non-Refundable Digital Product)",
      body: "যেহেতু VocabSpeak একটি তাৎক্ষণিক ডিজিটাল শিক্ষামূলক পণ্য, তাই একবার প্রিমিয়াম অ্যাক্সেস চালু হয়ে গেলে কোনো অর্থ ফেরত (Refund) প্রযোজ্য নয়। বিস্তারিত জানতে আমাদের রিফান্ড নীতি পেজ দেখুন।",
    },
  ];

  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-10 h-72 w-72 rounded-full bg-amber-400/18 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-cyan-300/15 blur-3xl" />

      <main className="relative z-10 mx-auto w-full max-w-4xl px-3 py-6 sm:px-6 sm:py-10">
        <article className="rounded-3xl border border-amber-300/30 bg-gradient-to-b from-amber-400/12 via-[#151622]/95 to-[#070b14]/98 p-5 shadow-2xl shadow-black/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl sm:p-8 lg:p-10">
          <div className="flex flex-col gap-3 border-b border-white/10 pb-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-200">
                Terms &amp; Conditions
              </p>
              <h1 className="mt-1.5 text-2xl font-black text-white sm:text-3xl">
                শর্তাবলী এবং ব্যবহারবিধি
              </h1>
              <p className="mt-1 text-xs text-slate-300 sm:text-sm">
                VocabSpeak ব্যবহার বা প্রিমিয়াম ক্রয়ের মাধ্যমে আপনি নিচের শর্তাবলীতে সম্মত হচ্ছেন।
              </p>
            </div>
            <Link
              href="/"
              className="inline-flex shrink-0 items-center self-start rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold text-slate-100 transition hover:bg-white/20 sm:text-sm"
            >
              ← হোম পেজ
            </Link>
          </div>

          <div className="mt-6 space-y-3.5">
            {rules.map((r) => (
              <section
                key={r.title}
                className="rounded-2xl border border-white/10 bg-slate-950/55 p-4 sm:p-5"
              >
                <h2 className="text-sm font-extrabold text-amber-200 sm:text-base">{r.title}</h2>
                <p className="mt-1.5 text-xs leading-6 text-slate-200 sm:text-sm sm:leading-7">
                  {r.body}
                </p>
              </section>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5 text-xs text-slate-400">
            <span>সর্বশেষ হালনাগাদ: ২০২৬ · টিম VocabSpeak</span>
            <div className="flex items-center gap-4">
              <Link href="/refund" className="font-bold text-cyan-200 hover:underline">
                অর্থ ফেরত নীতি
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
