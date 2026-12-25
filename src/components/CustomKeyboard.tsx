"use client";

import React, { useEffect, useRef, useState } from "react";

interface CustomKeyboardProps {
  onKeyPress: (key: string) => void;
  onBackspace: () => void;
  onEnter: () => void;
}

const ROW_1 = ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"];
const ROW_2 = ["a", "s", "d", "f", "g", "h", "j", "k", "l"];
const ROW_3 = ["z", "x", "c", "v", "b", "n", "m"];

const CustomKeyboard: React.FC<CustomKeyboardProps> = ({
  onKeyPress,
  onBackspace,
  onEnter,
}) => {
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const activeKeyTimerRef = useRef<number | null>(null);
  const holdTimeoutRef = useRef<number | null>(null);
  const holdIntervalRef = useRef<number | null>(null);

  const clearBackspaceRepeat = () => {
    if (holdTimeoutRef.current) {
      window.clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    if (holdIntervalRef.current) {
      window.clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (activeKeyTimerRef.current) window.clearTimeout(activeKeyTimerRef.current);
      clearBackspaceRepeat();
    };
  }, []);

  const triggerHaptic = () => {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      try {
        navigator.vibrate(8);
      } catch {
        // ignore on unsupported devices
      }
    }
  };

  const handleLetterDown = (key: string, e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    triggerHaptic();
    onKeyPress(key);

    setActiveKey(key);
    if (activeKeyTimerRef.current) window.clearTimeout(activeKeyTimerRef.current);
    activeKeyTimerRef.current = window.setTimeout(() => {
      setActiveKey((curr) => (curr === key ? null : curr));
    }, 130);
  };

  const handleBackspaceDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    triggerHaptic();
    onBackspace();
    setActiveKey("BACKSPACE");

    clearBackspaceRepeat();
    holdTimeoutRef.current = window.setTimeout(() => {
      holdIntervalRef.current = window.setInterval(() => {
        onBackspace();
      }, 75);
    }, 360);
  };

  const handleBackspaceUp = () => {
    clearBackspaceRepeat();
    setActiveKey((curr) => (curr === "BACKSPACE" ? null : curr));
  };

  const handleSpaceDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    triggerHaptic();
    onKeyPress(" ");
    setActiveKey("SPACE");
    if (activeKeyTimerRef.current) window.clearTimeout(activeKeyTimerRef.current);
    activeKeyTimerRef.current = window.setTimeout(() => {
      setActiveKey((curr) => (curr === "SPACE" ? null : curr));
    }, 110);
  };

  const handleEnterDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    triggerHaptic();
    onEnter();
  };

  const renderLetterKey = (key: string) => {
    const isPressed = activeKey === key;
    return (
      <button
        key={key}
        type="button"
        onPointerDown={(e) => handleLetterDown(key, e)}
        className={`relative flex h-[40px] w-full select-none items-center justify-center rounded-[7px] text-[17px] font-semibold leading-none text-white shadow-[0_1px_0_rgba(0,0,0,0.55)] transition-colors duration-75 ${
          isPressed ? "bg-slate-400/55" : "bg-[#2a3142]"
        }`}
        aria-label={key}
      >
        {isPressed ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 left-1/2 z-50 flex h-11 w-10 -translate-x-1/2 items-center justify-center rounded-xl border border-white/25 bg-[#3b455e] text-2xl font-bold text-white shadow-xl shadow-black/60"
          >
            {key.toUpperCase()}
          </span>
        ) : null}
        <span>{key.toUpperCase()}</span>
      </button>
    );
  };

  return (
    <div
      data-testid="custom-keyboard"
      className="fixed bottom-0 left-0 right-0 z-50 select-none touch-none border-t border-white/10 bg-[#111625]/98 px-[4px] pt-1.5 pb-[calc(env(safe-area-inset-bottom)+6px)] shadow-[0_-8px_28px_rgba(0,0,0,0.45)]"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="mx-auto flex w-full max-w-[520px] flex-col gap-[6px]">
        {/* Row 1: 10 equal-width keys (Q-P) */}
        <div className="grid grid-cols-10 gap-[5px]">
          {ROW_1.map(renderLetterKey)}
        </div>

        {/* Row 2: 9 keys (A-L) centered with authentic 5% half-key stagger */}
        <div className="grid grid-cols-9 gap-[5px] px-[5%]">
          {ROW_2.map(renderLetterKey)}
        </div>

        {/* Row 3: Authentic iOS/Gboard alignment — 7 keys (Z-M) + Backspace */}
        <div className="flex items-center gap-[5px]">
          <div className="w-[10%] shrink-0" aria-hidden="true" />
          <div className="grid flex-1 grid-cols-7 gap-[5px]">
            {ROW_3.map(renderLetterKey)}
          </div>
          <button
            type="button"
            onPointerDown={handleBackspaceDown}
            onPointerUp={handleBackspaceUp}
            onPointerLeave={handleBackspaceUp}
            onPointerCancel={handleBackspaceUp}
            aria-label="Backspace"
            className={`flex h-[40px] w-[14%] min-w-[42px] shrink-0 select-none items-center justify-center rounded-[7px] text-base font-bold text-slate-100 shadow-[0_1px_0_rgba(0,0,0,0.55)] transition-colors duration-75 ${
              activeKey === "BACKSPACE" ? "bg-slate-400/50" : "bg-[#1e2433]"
            }`}
          >
            ⌫
          </button>
        </div>

        {/* Row 4: Space bar + Enter/Next action key */}
        <div className="flex items-center gap-[6px] px-[2px]">
          <button
            type="button"
            onPointerDown={handleSpaceDown}
            className={`flex h-[38px] flex-1 select-none items-center justify-center rounded-[7px] text-xs font-semibold tracking-wider text-slate-300 shadow-[0_1px_0_rgba(0,0,0,0.55)] transition-colors duration-75 ${
              activeKey === "SPACE" ? "bg-slate-400/50" : "bg-[#2a3142]"
            }`}
          >
            space
          </button>
          <button
            type="button"
            onPointerDown={handleEnterDown}
            className="flex h-[38px] w-[32%] min-w-[100px] select-none items-center justify-center rounded-[7px] bg-gradient-to-r from-cyan-400 to-emerald-400 text-xs font-extrabold text-[#0b1220] shadow-[0_1px_0_rgba(0,0,0,0.45)] active:brightness-95 sm:text-sm"
          >
            Next ↵
          </button>
        </div>
      </div>
    </div>
  );
};

export default CustomKeyboard;
