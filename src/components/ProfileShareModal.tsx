"use client";

import { useEffect, useRef, useState } from "react";

type ProfileShareModalProps = {
  open: boolean;
  onClose: () => void;
  userName: string;
  avatarSrc: string;
  learningGoal: string;
  learnedWords: number;
  completedLevels: number;
  studyDaysCount: number;
  streak: number;
  improvementPercent: number;
};

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export default function ProfileShareModal({
  open,
  onClose,
  userName,
  avatarSrc,
  learningGoal,
  learnedWords,
  completedLevels,
  studyDaysCount,
  streak,
  improvementPercent,
}: ProfileShareModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);

  const shareHeadline =
    learnedWords > 0
      ? `আমি এখন পর্যন্ত ${learnedWords}টি ইংরেজি শব্দ শিখে ফেলেছি!`
      : "আমি Vocab Speak-এ ইংরেজি শেখা শুরু করেছি!";

  const shareCaption = `${shareHeadline} 🔥\n🎯 টার্গেট: ${learningGoal} | 🏆 ${completedLevels}টি লেভেল সম্পন্ন | 📈 ইমপ্রুভমেন্ট: ${improvementPercent}%\n\nআপনিও ফ্রিতে প্র্যাকটিস শুরু করুন 👉 https://www.vocabspeak.me`;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const renderCard = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const W = 1080;
      const H = 1080;
      canvas.width = W;
      canvas.height = H;

      // Background dark navy gradient
      const bgGrad = ctx.createLinearGradient(0, 0, W, H);
      bgGrad.addColorStop(0, "#0b1120");
      bgGrad.addColorStop(0.5, "#112236");
      bgGrad.addColorStop(1, "#0b242a");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Ambient radial glows
      const glow1 = ctx.createRadialGradient(180, 180, 20, 180, 180, 420);
      glow1.addColorStop(0, "rgba(34, 211, 238, 0.22)");
      glow1.addColorStop(1, "rgba(34, 211, 238, 0)");
      ctx.fillStyle = glow1;
      ctx.fillRect(0, 0, W, H);

      const glow2 = ctx.createRadialGradient(900, 900, 20, 900, 900, 460);
      glow2.addColorStop(0, "rgba(52, 211, 153, 0.2)");
      glow2.addColorStop(1, "rgba(52, 211, 153, 0)");
      ctx.fillStyle = glow2;
      ctx.fillRect(0, 0, W, H);

      // Outer glass frame
      drawRoundedRect(ctx, 56, 56, W - 112, H - 112, 48);
      ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(103, 232, 249, 0.35)";
      ctx.stroke();

      // Top brand mark + title
      try {
        const mark = await loadImage("/logos/vocabspeak-mark.png");
        const markH = 56;
        const markW = Math.round((mark.width / mark.height) * markH);
        ctx.drawImage(mark, 108, 104, markW, markH);
        ctx.fillStyle = "#e2e8f0";
        ctx.font = "800 34px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "left";
        ctx.fillText("Vocab Speak", 108 + markW + 18, 144);
      } catch {
        ctx.fillStyle = "#67e8f9";
        ctx.font = "800 36px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "left";
        ctx.fillText("Vocab Speak", 108, 144);
      }

      // Goal pill top-right
      const goalText = `🎯 ${learningGoal}`;
      ctx.font = "700 26px system-ui, -apple-system, sans-serif";
      const goalW = ctx.measureText(goalText).width + 52;
      drawRoundedRect(ctx, W - 108 - goalW, 104, goalW, 54, 27);
      ctx.fillStyle = "rgba(52, 211, 153, 0.16)";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(110, 231, 183, 0.45)";
      ctx.stroke();
      ctx.fillStyle = "#a7f3d0";
      ctx.textAlign = "center";
      ctx.fillText(goalText, W - 108 - goalW / 2, 140);

      // Center 3D Avatar with glowing cyan ring
      const avX = W / 2;
      const avY = 315;
      const avR = 112;

      ctx.save();
      ctx.beginPath();
      ctx.arc(avX, avY, avR + 8, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(34, 211, 238, 0.22)";
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#67e8f9";
      ctx.stroke();
      ctx.restore();

      try {
        const avatarImg = await loadImage(avatarSrc);
        ctx.save();
        ctx.beginPath();
        ctx.arc(avX, avY, avR, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(avatarImg, avX - avR, avY - avR, avR * 2, avR * 2);
        ctx.restore();
      } catch {
        // fallback circle already drawn
      }

      // User name
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffffff";
      ctx.font = "800 48px system-ui, -apple-system, sans-serif";
      ctx.fillText(userName || "Learner", W / 2, 495);

      // Main achievement headline (auto-wrap if long)
      ctx.fillStyle = "#67e8f9";
      ctx.font = "800 42px system-ui, -apple-system, sans-serif";
      const words = shareHeadline.split(" ");
      const lines: string[] = [];
      let current = "";
      for (const w of words) {
        const test = current ? `${current} ${w}` : w;
        if (ctx.measureText(test).width > 820 && current) {
          lines.push(current);
          current = w;
        } else {
          current = test;
        }
      }
      if (current) lines.push(current);

      const startY = lines.length > 1 ? 565 : 585;
      lines.forEach((line, idx) => {
        ctx.fillText(line, W / 2, startY + idx * 54);
      });

      // 3 Stat Cards
      const stats = [
        { label: "শব্দ শেখা হয়েছে", value: `${learnedWords}`, color: "#67e8f9" },
        { label: "স্ট্রিক", value: `🔥 ${streak} দিন`, color: "#fcd34d" },
        { label: "ইমপ্রুভমেন্ট", value: `${improvementPercent}%`, color: "#6ee7b7" },
      ];
      const cardW = 276;
      const cardH = 186;
      const gap = 28;
      const totalW = cardW * 3 + gap * 2;
      const cardStartX = (W - totalW) / 2;
      const cardY = 695;

      stats.forEach((st, i) => {
        const cx = cardStartX + i * (cardW + gap);
        drawRoundedRect(ctx, cx, cardY, cardW, cardH, 28);
        ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "rgba(103, 232, 249, 0.25)";
        ctx.stroke();

        ctx.fillStyle = st.color;
        ctx.font = "800 50px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(st.value, cx + cardW / 2, cardY + 95);

        ctx.fillStyle = "#cbd5e1";
        ctx.font = "700 24px system-ui, -apple-system, sans-serif";
        ctx.fillText(st.label, cx + cardW / 2, cardY + 146);
      });

      // Footer CTA strip
      ctx.fillStyle = "#94a3b8";
      ctx.font = "700 26px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("ইংরেজি ভোকাবুলারি ও স্পিকিং প্র্যাকটিস করুন — www.vocabspeak.me", W / 2, 962);

      if (!cancelled) {
        setPreviewUrl(canvas.toDataURL("image/png"));
      }
    };

    void renderCard();
    return () => {
      cancelled = true;
    };
  }, [
    open,
    userName,
    avatarSrc,
    learningGoal,
    learnedWords,
    completedLevels,
    studyDaysCount,
    streak,
    improvementPercent,
    shareHeadline,
  ]);

  if (!open) return null;

  const handleDownload = () => {
    if (!previewUrl) return;
    const link = document.createElement("a");
    link.href = previewUrl;
    link.download = `vocabspeak-progress-${learnedWords}-words.png`;
    link.click();
  };

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(shareCaption);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleNativeShare = async () => {
    setSharing(true);
    try {
      const canvas = canvasRef.current;
      if (canvas && typeof navigator !== "undefined" && navigator.share) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), "image/png")
        );
        if (blob) {
          const file = new File([blob], `vocabspeak-progress-${learnedWords}.png`, {
            type: "image/png",
          });
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: "আমার Vocab Speak প্রগ্রেস",
              text: shareCaption,
              files: [file],
            });
            setSharing(false);
            return;
          }
        }
        await navigator.share({
          title: "আমার Vocab Speak প্রগ্রেস",
          text: shareCaption,
          url: "https://www.vocabspeak.me",
        });
        setSharing(false);
        return;
      }
      // Desktop fallback: download card + copy caption + open Facebook share
      handleDownload();
      await handleCopyCaption();
      window.open(
        `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
          "https://www.vocabspeak.me"
        )}&quote=${encodeURIComponent(shareCaption)}`,
        "_blank",
        "noopener,noreferrer"
      );
    } catch {
      // user cancelled share dialog
    } finally {
      setSharing(false);
    }
  };

  const handleWhatsAppShare = async () => {
    setSharing(true);
    try {
      const canvas = canvasRef.current;
      if (canvas && typeof navigator !== "undefined" && navigator.share) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), "image/png")
        );
        if (blob) {
          const file = new File([blob], `vocabspeak-progress-${learnedWords}.png`, {
            type: "image/png",
          });
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: "আমার Vocab Speak প্রগ্রেস",
              text: shareCaption,
              files: [file],
            });
            setSharing(false);
            return;
          }
        }
      }
      // Desktop / fallback: download PNG card + open WhatsApp with pre-filled caption
      handleDownload();
      window.open(
        `https://wa.me/?text=${encodeURIComponent(shareCaption)}`,
        "_blank",
        "noopener,noreferrer"
      );
    } catch {
      // user cancelled
    } finally {
      setSharing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-md sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="প্রগ্রেস শেয়ার করুন"
    >
      <div className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-cyan-300/35 bg-gradient-to-br from-[#0f172a] via-[#132234] to-[#0e262c] p-5 text-white shadow-2xl shadow-black/60 sm:p-6">
        <button
          type="button"
          onClick={onClose}
          aria-label="বন্ধ করুন"
          className="absolute right-4 top-4 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/10 text-sm font-bold text-slate-200 transition hover:bg-white/20"
        >
          ✕
        </button>

        <h2 className="text-lg font-extrabold text-white sm:text-xl">
          📤 আপনার প্রগ্রেস শেয়ার করুন
        </h2>
        <p className="mt-1 text-xs font-semibold text-slate-300">
          Facebook, WhatsApp বা Instagram Story-তে শেয়ার করার জন্য কার্ড রেডি (ইমেইল সম্পূর্ণ গোপন)
        </p>

        {/* Hidden HD Canvas */}
        <canvas ref={canvasRef} className="hidden" />

        {/* Live Card Preview */}
        <div className="mt-4 overflow-hidden rounded-2xl border border-cyan-200/25 bg-slate-950/70">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Vocab Speak Progress Card"
              className="mx-auto aspect-square max-h-[320px] w-full object-contain sm:max-h-[380px]"
            />
          ) : (
            <div className="flex aspect-square w-full items-center justify-center text-xs font-semibold text-slate-400">
              কার্ড তৈরি হচ্ছে...
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleWhatsAppShare}
              disabled={sharing || !previewUrl}
              className="w-full cursor-pointer rounded-xl bg-emerald-500 px-4 py-3 text-sm font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-60"
            >
              {sharing ? "শেয়ার হচ্ছে..." : "WhatsApp-এ শেয়ার করুন"}
            </button>
            <button
              type="button"
              onClick={handleNativeShare}
              disabled={sharing || !previewUrl}
              className="w-full cursor-pointer rounded-xl bg-cyan-400 px-4 py-3 text-sm font-black text-[#090d16] shadow-lg shadow-cyan-500/20 transition hover:bg-cyan-300 disabled:opacity-60"
            >
              {sharing ? "শেয়ার হচ্ছে..." : "Facebook / শেয়ার করুন"}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleDownload}
              disabled={!previewUrl}
              className="cursor-pointer rounded-xl border border-cyan-300/35 bg-cyan-400/12 px-3 py-2.5 text-xs font-bold text-cyan-100 transition hover:bg-cyan-400/20 disabled:opacity-50 sm:text-sm"
            >
              ছবি ডাউনলোড
            </button>
            <button
              type="button"
              onClick={handleCopyCaption}
              className="cursor-pointer rounded-xl border border-white/20 bg-white/10 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-white/20 sm:text-sm"
            >
              {copied ? "কপি হয়েছে ✓" : "ক্যাপশন কপি"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
