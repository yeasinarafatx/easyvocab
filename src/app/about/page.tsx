import Link from "next/link";

export const metadata = {
  title: "আমাদের সম্পর্কে ও মেথডোলজি | VocabSpeak",
  description: "VocabSpeak-এর লক্ষ্য, রিসার্চ-ভিত্তিক ভোকাবুলারি মেথডোলজি এবং যোগাযোগের তথ্য।",
};

export default function AboutPage() {
  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden bg-[#0f0f1a] text-slate-100">
      <div className="pointer-events-none absolute -left-20 top-10 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />

      <main className="relative z-10 mx-auto w-full max-w-4xl px-3 py-6 sm:px-6 sm:py-10">
        <article className="rounded-3xl border border-cyan-300/30 bg-gradient-to-b from-cyan-400/12 via-[#0d1828]/95 to-[#070b14]/98 p-5 shadow-2xl shadow-black/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl sm:p-8 lg:p-10">
          <div className="flex flex-col gap-3 border-b border-white/10 pb-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-200">
                About VocabSpeak
              </p>
              <h1 className="mt-1.5 text-2xl font-black text-white sm:text-3xl">
                আমাদের সম্পর্কে ও রিসার্চ মেথডোলজি
              </h1>
            </div>
            <Link
              href="/"
              className="inline-flex shrink-0 items-center self-start rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold text-slate-100 transition hover:bg-white/20 sm:text-sm"
            >
              ← হোম পেজ
            </Link>
          </div>

          <div className="mt-6 space-y-5 text-sm leading-7 text-slate-200 sm:text-[15px]">
            <section className="rounded-2xl border border-white/10 bg-slate-950/55 p-4 sm:p-5">
              <h2 className="text-base font-extrabold text-cyan-200 sm:text-lg">আমাদের লক্ষ্য</h2>
              <p className="mt-2">
                VocabSpeak বাংলাদেশের শিক্ষার্থীদের জন্য তৈরি একটি আধুনিক, ইন্টারঅ্যাক্টিভ এবং রিসার্চ-ভিত্তিক ডিজিটাল ইংরেজি শেখার প্ল্যাটফর্ম। আমাদের মূল লক্ষ্য হলো মুখস্থনির্ভর একঘেয়েমি দূর করে বাংলা-ইংরেজি অডিও, স্পেসড রিট্রিভাল প্র্যাকটিস, রিয়েল-লাইফ স্পোকেন মিশন এবং আসল পরীক্ষার মতো মক টেস্টের মাধ্যমে IELTS, বিশ্ববিদ্যালয় ভর্তি পরীক্ষা (DU, Medical, GST, JU, RU, CU) ও সরকারি/ব্যাংক চাকরির (BCS, Bank, Primary, NTRCA) প্রস্তুতিকে সহজ ও কার্যকর করা।
              </p>
            </section>

            <section className="rounded-2xl border border-emerald-300/25 bg-emerald-400/[0.06] p-4 sm:p-5">
              <h2 className="text-base font-extrabold text-emerald-200 sm:text-lg">
                আমাদের শব্দভান্ডার ও প্রশ্ন সিস্টেম যেভাবে তৈরি করা হয়েছে
              </h2>
              <ul className="mt-2.5 space-y-2 text-slate-200">
                <li>
                  <strong className="text-white">• IELTS Band 8.0 Vault (১,০০০ শব্দ):</strong> Averil Coxhead-এর Academic Word List (AWL), Ackermann &amp; Chen-এর Academic Collocation List, Oxford 5000 (B2–C1) এবং Cambridge Academic Lexical Framework অনুসরণ করে ৪টি মডিউলের জন্য ২৫টি করে সিকোয়েন্সিয়াল কনটেক্সচুয়াল প্যাক তৈরি করা হয়েছে।
                </li>
                <li>
                  <strong className="text-white">• Computer-Delivered IELTS Mock Tests (৩০টি টেস্ট):</strong> শিক্ষার্থীদের কম্পিউটার-বেসড পরীক্ষার পরিবেশে অভ্যস্ত করতে স্প্লিট-স্ক্রিন, টাইমার, হাইলাইটার, নোটস ও লিসেনিং অডিওসহ নিজস্বভাবে প্রণীত ৩০টি একাডেমিক প্র্যাকটিস টেস্ট যুক্ত করা হয়েছে।
                </li>
                <li>
                  <strong className="text-white">• BD Admission &amp; Job (১,০০০ প্রশ্ন ও লাইভ মডেল টেস্ট):</strong> বিগত ১৫–২০ বছরের BCS, DU/IBA, Medical, GST ও Bank পরীক্ষার প্রশ্ন-প্যাটার্ন এবং স্ট্যান্ডার্ড আন্তর্জাতিক লেক্সিক্যাল সোর্স (Barron&apos;s, Word Smart, Wren &amp; Martin, Oxford) বিশ্লেষণ করে Synonyms/Antonyms, One-Word Substitution, Appropriate Prepositions, Idioms ও Spelling Traps সাজানো হয়েছে।
                </li>
                <li>
                  <strong className="text-white">• মেমোরি ও রিট্রিভাল সিস্টেম:</strong> Paul Nation-এর Active Retrieval Practice নীতিমালা অনুযায়ী প্রতিটি প্যাকে শেখার পর ৭০%+ স্কোরে পরবর্তী প্যাক আনলক এবং ভুল হওয়া শব্দগুলো স্বয়ংক্রিয়ভাবে Smart Mistake Review-তে জমা হওয়ার ব্যবস্থা রাখা হয়েছে।
                </li>
              </ul>
            </section>

            <section className="rounded-2xl border border-amber-300/25 bg-amber-400/[0.06] p-4 sm:p-5">
              <h2 className="text-base font-extrabold text-amber-200 sm:text-lg">
                স্বাধীনতা ও অ-সংশ্লিষ্টতা ঘোষণা (Independent Prep Disclaimer)
              </h2>
              <p className="mt-2 text-xs leading-6 text-slate-300 sm:text-sm">
                VocabSpeak একটি সম্পূর্ণ স্বাধীন শিক্ষামূলক প্রস্তুতি প্ল্যাটফর্ম। এটি IDP, British Council, Cambridge Assessment English, বাংলাদেশ সরকারি কর্ম কমিশন (PSC), ঢাকা বিশ্ববিদ্যালয় বা কোনো সরকারি/বেসরকারি পরীক্ষা বোর্ডের সাথে আনুষ্ঠানিকভাবে যুক্ত বা অনুমোদিত নয়। সকল মক টেস্ট ও প্রশ্ন ব্যাংক শুধুমাত্র শিক্ষার্থীদের অনুশীলন ও দক্ষতা বৃদ্ধির উদ্দেশ্যে নিজস্বভাবে তৈরি করা হয়েছে।
              </p>
            </section>

            <section className="rounded-2xl border border-white/10 bg-slate-950/55 p-4 sm:p-5">
              <h2 className="text-base font-extrabold text-cyan-200 sm:text-lg">যোগাযোগ ও সাপোর্ট</h2>
              <p className="mt-2">
                যেকোনো প্রশ্ন, পেমেন্ট সহায়তা বা টেকনিক্যাল সাপোর্টের জন্য আমাদের অফিশিয়াল Facebook পেজে মেসেজ করুন:
              </p>
              <div className="mt-3 flex flex-wrap gap-2.5">
                <a
                  href="https://www.facebook.com/share/17SRhrV411/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center rounded-xl bg-cyan-400 px-4 py-2 text-xs font-black text-[#090d16] transition hover:bg-cyan-300 sm:text-sm"
                >
                  VocabSpeak Facebook পেজ →
                </a>
                <Link
                  href="/terms"
                  className="inline-flex items-center rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold text-slate-100 hover:bg-white/20 sm:text-sm"
                >
                  শর্তাবলী দেখুন
                </Link>
              </div>
            </section>
          </div>
        </article>
      </main>
    </div>
  );
}
