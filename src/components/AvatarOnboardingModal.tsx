"use client";

import { useRef, useState } from "react";
import {
  AVATAR_OPTIONS,
  LEARNING_GOALS,
  clearCustomAvatarDataUrl,
  getAvatarById,
  getCustomAvatarDataUrl,
  saveCustomAvatarDataUrl,
  saveProfilePrefs,
  type AvatarGender,
  type LearningGoalId,
  type UserProfilePrefs,
} from "@/lib/avatarProfile";

type AvatarOnboardingModalProps = {
  open: boolean;
  userId: string;
  userName: string;
  initialPrefs: UserProfilePrefs;
  mode: "onboarding" | "edit";
  onSaved: (nextPrefs: UserProfilePrefs) => void;
  onClose?: () => void;
};

export default function AvatarOnboardingModal({
  open,
  userId,
  userName,
  initialPrefs,
  mode,
  onSaved,
  onClose,
}: AvatarOnboardingModalProps) {
  const initialAvatar = getAvatarById(initialPrefs.avatarId);
  const [genderTab, setGenderTab] = useState<AvatarGender>(initialAvatar.gender);
  const [selectedAvatarId, setSelectedAvatarId] = useState<string>(initialAvatar.id);
  const [customPhoto, setCustomPhoto] = useState<string | null>(() => getCustomAvatarDataUrl(userId));
  const [selectedGoal, setSelectedGoal] = useState<LearningGoalId>(initialPrefs.learningGoal);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const filteredAvatars = AVATAR_OPTIONS.filter((item) => item.gender === genderTab);
  const activeAvatar = getAvatarById(selectedAvatarId);
  const previewSrc = customPhoto || activeAvatar.src;

  const handlePhotoPick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) return;
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const compressed = canvas.toDataURL("image/jpeg", 0.84);
        setCustomPhoto(compressed);
        saveCustomAvatarDataUrl(userId, compressed);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    event.target.value = "";
  };

  const handleRemoveCustomPhoto = () => {
    setCustomPhoto(null);
    clearCustomAvatarDataUrl(userId);
  };

  const handleSave = async () => {
    setSaving(true);
    const nextPrefs: UserProfilePrefs = {
      avatarId: selectedAvatarId,
      learningGoal: selectedGoal,
      onboardingDone: true,
    };
    await saveProfilePrefs(userId, nextPrefs);
    setSaving(false);
    onSaved(nextPrefs);
  };

  const handleSkip = async () => {
    setSaving(true);
    const nextPrefs: UserProfilePrefs = {
      avatarId: selectedAvatarId,
      learningGoal: selectedGoal,
      onboardingDone: true,
    };
    await saveProfilePrefs(userId, nextPrefs);
    setSaving(false);
    onSaved(nextPrefs);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-md sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="প্রোফাইল সেটআপ"
    >
      <div className="relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-cyan-300/35 bg-gradient-to-br from-[#0f172a] via-[#132234] to-[#0e262c] p-5 text-white shadow-2xl shadow-black/60 sm:p-6">
        {mode === "edit" && onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="absolute right-4 top-4 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/10 text-sm font-bold text-slate-200 transition hover:bg-white/20"
          >
            ✕
          </button>
        ) : null}

        {/* Top Preview Header */}
        <div className="flex flex-col items-center text-center">
          <div className="relative">
            <div className="h-20 w-20 overflow-hidden rounded-full border-2 border-cyan-300/70 bg-slate-900 shadow-[0_0_24px_rgba(34,211,238,0.35)] sm:h-24 sm:w-24">
              <img
                src={previewSrc}
                alt={customPhoto ? "Your photo" : activeAvatar.label}
                className="h-full w-full object-cover"
              />
            </div>
            <span className="absolute -bottom-1 -right-1 rounded-full border border-slate-900 bg-cyan-400 px-2 py-0.5 text-[10px] font-extrabold text-[#090d16]">
              {customPhoto ? "PHOTO" : "3D"}
            </span>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoPick}
            className="hidden"
          />
          <div className="mt-2.5 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="cursor-pointer rounded-lg border border-cyan-300/45 bg-cyan-400/15 px-3 py-1 text-[11px] font-extrabold text-cyan-100 transition hover:bg-cyan-400/25"
            >
              ফোন থেকে নিজের ছবি দিন
            </button>
            {customPhoto ? (
              <button
                type="button"
                onClick={handleRemoveCustomPhoto}
                className="cursor-pointer rounded-lg border border-rose-300/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-500/25"
              >
                রিমুভ
              </button>
            ) : null}
          </div>

          <h2 className="mt-3 text-lg font-extrabold text-white sm:text-xl">
            {mode === "onboarding"
              ? `স্বাগতম, ${userName || "বন্ধু"}!`
              : "প্রোফাইল অ্যাভাটার ও গোল"}
          </h2>
          <p className="mt-1 text-xs font-semibold text-cyan-100/85 sm:text-sm">
            {mode === "onboarding"
              ? "৫ সেকেন্ডে আপনার পছন্দের 3D অ্যাভাটার ও টার্গেট বেছে নিন"
              : "যেকোনো সময় আপনার অ্যাভাটার ও টার্গেট পরিবর্তন করুন"}
          </p>
        </div>

        {/* Gender Toggle */}
        <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl border border-cyan-200/20 bg-slate-950/60 p-1">
          <button
            type="button"
            onClick={() => setGenderTab("boy")}
            className={`cursor-pointer rounded-lg py-1.5 text-xs font-extrabold transition sm:text-sm ${
              genderTab === "boy"
                ? "bg-gradient-to-r from-cyan-400/25 to-emerald-400/25 text-cyan-100 shadow-sm"
                : "text-slate-300 hover:bg-white/5"
            }`}
          >
            👦 ছেলে (৬)
          </button>
          <button
            type="button"
            onClick={() => setGenderTab("girl")}
            className={`cursor-pointer rounded-lg py-1.5 text-xs font-extrabold transition sm:text-sm ${
              genderTab === "girl"
                ? "bg-gradient-to-r from-cyan-400/25 to-emerald-400/25 text-cyan-100 shadow-sm"
                : "text-slate-300 hover:bg-white/5"
            }`}
          >
            👧 মেয়ে (৬)
          </button>
        </div>

        {/* 3x2 3D Avatar Grid */}
        <div className="mt-3 grid grid-cols-3 gap-2.5">
          {filteredAvatars.map((item) => {
            const isSelected = selectedAvatarId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedAvatarId(item.id);
                  if (customPhoto) {
                    setCustomPhoto(null);
                    clearCustomAvatarDataUrl(userId);
                  }
                }}
                className={`group flex cursor-pointer flex-col items-center rounded-2xl border p-2 transition-all active:scale-95 ${
                  isSelected
                    ? "border-cyan-300 bg-cyan-400/18 shadow-[0_0_16px_rgba(34,211,238,0.28)]"
                    : "border-white/10 bg-white/[0.04] hover:border-cyan-200/40 hover:bg-white/[0.08]"
                }`}
              >
                <div className="h-14 w-14 overflow-hidden rounded-full border border-white/15 bg-slate-900 sm:h-16 sm:w-16">
                  <img
                    src={item.src}
                    alt={item.label}
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                  />
                </div>
                <span
                  className={`mt-1.5 text-[11px] font-bold ${
                    isSelected ? "text-cyan-200" : "text-slate-300"
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* 1-Tap Learning Goal Selector */}
        <div className="mt-4">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-cyan-200">
            আপনার টার্গেট Exam
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {LEARNING_GOALS.map((goal) => {
              const active = selectedGoal === goal.id;
              return (
                <button
                  key={goal.id}
                  type="button"
                  onClick={() => setSelectedGoal(goal.id)}
                  className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? "border-emerald-300 bg-emerald-400/20 text-emerald-100"
                      : "border-white/15 bg-white/[0.05] text-slate-200 hover:border-cyan-200/40"
                  }`}
                >
                  {goal.emoji} {goal.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Actions */}
        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="w-full cursor-pointer rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-5 py-3 text-sm font-extrabold text-[#0f0f1a] shadow-lg shadow-cyan-500/20 transition hover:brightness-110 disabled:opacity-60"
          >
            {saving
              ? "সেভ হচ্ছে..."
              : mode === "onboarding"
                ? "সেভ করে শেখা শুরু করুন →"
                : "পরিবর্তন সেভ করুন ✓"}
          </button>

          {mode === "onboarding" ? (
            <button
              type="button"
              onClick={handleSkip}
              disabled={saving}
              className="w-full cursor-pointer py-1.5 text-center text-xs font-semibold text-slate-400 transition hover:text-slate-200"
            >
              পরে সেট করব
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
