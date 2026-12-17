"use client";

import { useEffect, useRef, useState } from "react";

type LeaderboardShareModalProps = {
  open: boolean;
  onClose: () => void;
  scope: "daily" | "all";
  rankNum: number;
  displayName: string;
  avatarSrc: string;
  learningGoal: string;
  wordsCount: number;
  totalWords: number;
  activeDays: number;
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

export default function LeaderboardShareModal({
  open,
  onClose,
  scope,
  rankNum,
  displayName,
  avatarSrc,
  learningGoal,
  wordsCount,
  totalWords,
  activeDays,
}: LeaderboardShareModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);

  const scopeTitle = scope === "daily" ? "আজকের ডেইলি লিডারবোর্ড" : "ওভারঅল লিডারবোর্ড";
  const rankBadge =
    rankNum === 1
      ? scope === "daily"
        ? "🏆 RANK #1 · আজকের টপার!"
        : "👑 RANK #1 · ওভারঅল টপার!"
      : `🏆 RANK #${rankNum} · ${scopeTitle}`;

  const headline =
    scope === "daily"
      ? `আজকে ${wordsCount}টি ইংরেজি শব্দ শিখে Rank #${rankNum}!`
      : `মোট ${totalWords}টি ইংরেজি শব্দ শিখে Rank #${rankNum}!`;

  const shareCaption = `${rankBadge}\n${headline} 🔥\n🎯 টার্গেট: ${learningGoal} | 📅 ${activeDays} দিন এক্টিভ\n\nতুমিও Vocab Speak-এ চ্যালেঞ্জ নাও 👉 https://www.vocabspeak.me`;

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

      // Rich dark navy-gold gradient
      const bgGrad = ctx.createLinearGradient(0, 0, W, H);
      bgGrad.addColorStop(0, "#0b1120");
      bgGrad.addColorStop(0.5, "#132236");
      bgGrad.addColorStop(1, "#0d252b");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Gold & Cyan ambient glows
      const glow1 = ctx.createRadialGradient(540, 260, 20, 540, 260, 440);
      glow1.addColorStop(0, rankNum <= 3 ? "rgba(251, 191, 36, 0.25)" : "rgba(34, 211, 238, 0.22)");
      glow1.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = glow1;
      ctx.fillRect(0, 0, W, H);

      // Outer glass frame
      drawRoundedRect(ctx, 56, 56, W - 112, H - 112, 48);
      ctx.fillStyle = "rgba(15, 23, 42, 0.75)";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = rankNum === 1 ? "rgba(251, 191, 36, 0.65)" : "rgba(103, 232, 249, 0.4)";
      ctx.stroke();

      // Top Brand Mark
      try {
        const mark = await loadImage("/logos/vocabspeak-mark.png");
        const markH = 54;
        const markW = Math.round((mark.width / mark.height) * markH);
        ctx.drawImage(mark, 108, 102, markW, markH);
        ctx.fillStyle = "#e2e8f0";
        ctx.font = "800 32px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "left";
        ctx.fillText("Vocab Speak", 108 + markW + 16, 140);
      } catch {
        ctx.fillStyle = "#67e8f9";
        ctx.font = "800 34px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "left";
        ctx.fillText("Vocab Speak", 108, 140);
      }

      // Rank pill top-right
      const pillLabel = `RANK #${rankNum}`;
      ctx.font = "900 28px system-ui, -apple-system, sans-serif";
      const pillW = ctx.measureText(pillLabel).width + 54;
      drawRoundedRect(ctx, W - 108 - pillW, 100, pillW, 56, 28);
      ctx.fillStyle = rankNum <= 3 ? "rgba(251, 191, 36, 0.22)" : "rgba(34, 211, 238, 0.2)";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = rankNum <= 3 ? "#fbbf24" : "#67e8f9";
      ctx.stroke();
      ctx.fillStyle = rankNum <= 3 ? "#fde68a" : "#cffafe";
      ctx.textAlign = "center";
      ctx.fillText(pillLabel, W - 108 - pillW / 2, 138);

      // Center 3D Avatar
      const avX = W / 2;
      const avY = 305;
      const avR = 112;
      ctx.save();
      ctx.beginPath();
      ctx.arc(avX, avY, avR + 9, 0, Math.PI * 2);
      ctx.fillStyle = rankNum === 1 ? "rgba(251, 191, 36, 0.28)" : "rgba(34, 211, 238, 0.22)";
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = rankNum === 1 ? "#fbbf24" : "#67e8f9";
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
        // fallback ring already drawn
      }

      // Name & Rank Badge
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffffff";
      ctx.font = "800 48px system-ui, -apple-system, sans-serif";
      ctx.fillText(displayName, W / 2, 485);

      ctx.fillStyle = rankNum <= 3 ? "#fcd34d" : "#67e8f9";
      ctx.font = "800 34px system-ui, -apple-system, sans-serif";
      ctx.fillText(rankBadge, W / 2, 545);

      // Headline
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "800 36px system-ui, -apple-system, sans-serif";
      ctx.fillText(headline, W / 2, 620);

      // 3 Stat Cards
      const stats = [
        { label: scope === "daily" ? "আজকে শেখা" : "মোট শেখা", value: `${wordsCount} শব্দ`, color: "#67e8f9" },
        { label: "লিডারবোর্ড র‍্যাঙ্ক", value: `#${rankNum}`, color: "#fcd34d" },
        { label: "টার্গেট", value: learningGoal, color: "#6ee7b7" },
      ];
      const cardW = 276;
      const cardH = 180;
      const gap = 28;
      const startX = (W - (cardW * 3 + gap * 2)) / 2;
      const cardY = 695;

      stats.forEach((st, i) => {
        const cx = startX + i * (cardW + gap);
        drawRoundedRect(ctx, cx, cardY, cardW, cardH, 28);
        ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "rgba(103, 232, 249, 0.25)";
        ctx.stroke();

        ctx.fillStyle = st.color;
        ctx.font = "800 42px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(st.value, cx + cardW / 2, cardY + 90);

        ctx.fillStyle = "#cbd5e1";
        ctx.font = "700 22px system-ui, -apple-system, sans-serif";
        ctx.fillText(st.label, cx + cardW / 2, cardY + 140);
      });

      // Footer URL
      ctx.fillStyle = "#94a3b8";
      ctx.font = "700 26px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("ইংরেজি ভোকাবুলারি চ্যালেঞ্জ নিন — www.vocabspeak.me", W / 2, 960);

      if (!cancelled) {
        setPreviewUrl(canvas.toDataURL("image/png"));
      }
    };

    void renderCard();
    return () => {
      cancelled = true;
    };
  }, [open, scope, rankNum, displayName, avatarSrc, learningGoal, wordsCount, totalWords, activeDays, rankBadge, headline]);

  if (!open) return null;

  const handleDownload = () => {
    if (!previewUrl) return;
    const link = document.createElement("a");
    link.href = previewUrl;
    link.download = `vocabspeak-rank-${rankNum}.png`;
    link.click();
  };

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(shareCaption);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore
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
          const file = new File([blob], `vocabspeak-rank-${rankNum}.png`, { type: "image/png" });
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: rankBadge,
              text: shareCaption,
              files: [file],
            });
            setSharing(false);
            return;
          }
        }
        await navigator.share({
          title: rankBadge,
          text: shareCaption,
          url: "https://www.vocabspeak.me",
        });
        setSharing(false);
        return;
      }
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
      // cancelled
    } finally {
      setSharing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-md sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="র‍্যাঙ্ক শেয়ার করুন"
    >
      <div className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-amber-300/40 bg-gradient-to-br from-[#0f172a] via-[#132234] to-[#0e262c] p-5 text-white shadow-2xl shadow-black/60 sm:p-6">
        <button
          type="button"
          onClick={onClose}
          aria-label="বন্ধ করুন"
          className="absolute right-4 top-4 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/10 text-sm font-bold text-slate-200 transition hover:bg-white/20"
        >
          ✕
        </button>

        <h2 className="text-lg font-extrabold text-white sm:text-xl">🏆 র‍্যাঙ্ক শেয়ার করুন</h2>
        <p className="mt-1 text-xs font-semibold text-slate-300">
          Facebook, WhatsApp বা Instagram Story-তে আপনার লিডারবোর্ড অর্জন শেয়ার করুন
        </p>

        <canvas ref={canvasRef} className="hidden" />

        <div className="mt-4 overflow-hidden rounded-2xl border border-amber-200/25 bg-slate-950/70">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Vocab Speak Rank Card"
              className="mx-auto aspect-square max-h-[320px] w-full object-contain sm:max-h-[380px]"
            />
          ) : (
            <div className="flex aspect-square max-h-[320px] w-full items-center justify-center text-xs font-semibold text-slate-400">
              কার্ড তৈরি হচ্ছে...
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={handleNativeShare}
            disabled={sharing || !previewUrl}
            className="w-full cursor-pointer rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-3 text-sm font-extrabold text-[#0f0f1a] shadow-lg shadow-amber-500/25 transition hover:brightness-110 disabled:opacity-60"
          >
            {sharing ? "শেয়ার হচ্ছে..." : "📤 Facebook / সোশ্যাল মিডিয়ায় শেয়ার করুন"}
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleDownload}
              disabled={!previewUrl}
              className="cursor-pointer rounded-xl border border-cyan-300/35 bg-cyan-400/12 px-3 py-2.5 text-xs font-bold text-cyan-100 transition hover:bg-cyan-400/20 disabled:opacity-50 sm:text-sm"
            >
              ⬇️ ছবি ডাউনলোড
            </button>
            <button
              type="button"
              onClick={handleCopyCaption}
              className="cursor-pointer rounded-xl border border-white/20 bg-white/10 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-white/20 sm:text-sm"
            >
              {copied ? "✅ কপি হয়েছে!" : "📋 ক্যাপশন কপি"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
