"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import PremiumLockedNotice from "@/components/PremiumLockedNotice";
import { fetchPremiumSnapshot, getCachedPremiumSnapshotSync, requiresPremium } from "@/lib/premium";
import { trackModuleActivity } from "@/lib/activityTracker";
import { playBanglaMeaning, preloadBanglaAudio, stopBanglaAudio } from "@/lib/banglaAudio";
import { playEnglishWord, preloadEnglishAudio, stopEnglishAudio } from "@/lib/englishAudio";
import { saveLevelProgress } from "@/lib/progressSync";
import { playSound } from "@/lib/sounds";
import { isQaReplyMatch } from "@/lib/spokenPatterns";
import { isBanglaTranscriptMatch, isEnglishTranscriptMatch } from "@/lib/speechMatch";
import type { Word } from "@/lib/dataLoader";
import { useWordData } from "@/lib/useWordData";
import { recordWeakWord } from "@/lib/weakWords";
import SaveWordButton from "@/components/SaveWordButton";

interface SpeechRecognitionResultItem {
	transcript: string;
	confidence?: number;
}

interface SpeechRecognitionResultList extends ArrayLike<SpeechRecognitionResultItem> {
	isFinal?: boolean;
}

interface SpeechRecognitionEvent {
	resultIndex?: number;
	results: ArrayLike<SpeechRecognitionResultList>;
}

interface SpeechRecognition {
	lang: string;
	continuous: boolean;
	interimResults: boolean;
	maxAlternatives?: number;
	onstart?: (() => void) | null;
	onresult: ((event: SpeechRecognitionEvent) => void) | null;
	onerror: ((event: { error: string }) => void) | null;
	onend: (() => void) | null;
	start: () => void;
	stop: () => void;
	abort?: () => void;
}

interface SpeechRecognitionConstructor {
	new (): SpeechRecognition;
}

declare global {
	interface Window {
		SpeechRecognition: SpeechRecognitionConstructor;
		webkitSpeechRecognition: SpeechRecognitionConstructor;
	}
}

type Mode = "practice" | "qa" | "exam";
type SpeakDirection = "bn-to-en" | "en-to-bn";
type ListenState = "idle" | "listening";
type ResultState = "none" | "correct" | "wrong";

export default function SpeakLevelPage() {
	const params = useParams<{ levelId: string }>();
	const router = useRouter();
	const searchParams = useSearchParams();
	const levelId = params?.levelId ?? "beginner-1";
	const parts = levelId.split("-");
	const stage = parts[0] ?? "beginner";
	const levelNumber = Number(parts[1] ?? "1");
	const file = `level_${String(Number.isFinite(levelNumber) ? levelNumber : 1).padStart(2, "0")}`;
	const isDemoLevel = stage === "demo";
	const returnToDashboard = searchParams.get("from") === "dashboard";
	const backHref = returnToDashboard
		? "/dashboard"
		: stage === "demo"
			? "/demo"
			: stage === "patterns"
				? "/stage/spoken"
				: `/stage/${stage}`;
	const needsPremium = stage === "patterns" ? false : requiresPremium(levelNumber, isDemoLevel);
	const initialPremium = needsPremium ? getCachedPremiumSnapshotSync() : null;

	const [mode, setMode] = useState<Mode>(() => (stage === "patterns" ? "qa" : "practice"));
	const [direction, setDirection] = useState<SpeakDirection>("bn-to-en");
	const [currentIndex, setCurrentIndex] = useState(0);
	const [listenState, setListenState] = useState<ListenState>("idle");
	const [resultState, setResultState] = useState<ResultState>("none");
	const [lastSpoken, setLastSpoken] = useState("");
	const [attempts, setAttempts] = useState(0);
	const [examCorrectCount, setExamCorrectCount] = useState(0);
	const [selectedVoiceURI, setSelectedVoiceURI] = useState<string | null>(null);
	const [accessReady, setAccessReady] = useState(() => !needsPremium || Boolean(initialPremium));
	const [hasSession, setHasSession] = useState(() => Boolean(initialPremium?.hasSession));
	const [isPremium, setIsPremium] = useState(() => Boolean(initialPremium?.isPremium));
	const recognitionRef = useRef<SpeechRecognition | null>(null);
	const listenTimeoutRef = useRef<number | null>(null);
	const silenceTimerRef = useRef<number | null>(null);

	useEffect(() => {
		let mounted = true;

		const loadPremiumState = async () => {
			if (!needsPremium) {
				setAccessReady(true);
				return;
			}

			const snapshot = await fetchPremiumSnapshot();
			if (!mounted) return;
			setHasSession(snapshot.hasSession);
			setIsPremium(snapshot.isPremium);
			setAccessReady(true);
		};

		loadPremiumState();
		return () => {
			mounted = false;
		};
	}, [needsPremium]);

	const { words, isLoading, error: loadError } = useWordData(stage, file);

	useEffect(() => {
		if (words.length === 0 || currentIndex >= words.length) return;
		const upcoming = [currentIndex, currentIndex + 1, currentIndex + 2].filter((i) => i < words.length);
		preloadBanglaAudio(stage, file, upcoming);
		preloadEnglishAudio(stage, file, upcoming);
	}, [stage, file, currentIndex, words.length]);

	useEffect(() => {
		if (typeof window === "undefined" || !("speechSynthesis" in window)) {
			return;
		}

		const pickVoice = () => {
			const voices = window.speechSynthesis.getVoices();
			if (voices.length === 0) {
				return;
			}

			const preferredVoice =
				voices.find(
					(voice) =>
						voice.lang === "en-US" &&
						(voice.voiceURI.toLowerCase().includes("female") ||
							voice.name.toLowerCase().includes("samantha")),
				) ||
				voices.find((voice) => voice.name.toLowerCase().includes("samantha")) ||
				voices.find((voice) => voice.lang === "en-US") ||
				null;

			setSelectedVoiceURI(preferredVoice?.voiceURI ?? null);
		};

		pickVoice();
		window.speechSynthesis.onvoiceschanged = pickVoice;

		return () => {
			window.speechSynthesis.onvoiceschanged = null;
		};
	}, []);

	useEffect(() => {
		return () => {
			if (listenTimeoutRef.current) window.clearTimeout(listenTimeoutRef.current);
			if (silenceTimerRef.current) window.clearTimeout(silenceTimerRef.current);
			stopBanglaAudio();
			stopEnglishAudio();
			try {
				recognitionRef.current?.abort?.();
			} catch {
				// ignore
			}
		};
	}, []);

	const totalWords = words.length;
	const isCompleted = totalWords > 0 && currentIndex >= totalWords;
	const activeWord = !isCompleted ? words[currentIndex] : undefined;
	const supportsQaMode = stage === "patterns" || Boolean(words[0]?.qaPrompt);

	// Sound effects: swipe sound each time a word is spoken correctly, and the
	// winner sound when the whole level (20 words) is completed. Refs guard
	// against re-firing on every render — each plays once per transition.
	const prevResultRef = useRef<ResultState>("none");
	const prevCompletedRef = useRef(false);

	useEffect(() => {
		if (resultState === "correct" && prevResultRef.current !== "correct") {
			playSound("swipe");
		}
		prevResultRef.current = resultState;
	}, [resultState]);

	useEffect(() => {
		if (isCompleted && !prevCompletedRef.current) {
			playSound("winner");
		}
		prevCompletedRef.current = isCompleted;
	}, [isCompleted]);
	const examPassThreshold = totalWords > 0 ? Math.min(14, Math.ceil(totalWords * 0.7)) : 14;
	const examAccuracyPercent = totalWords > 0 ? Math.round((examCorrectCount / totalWords) * 100) : 0;
	const examPassed = examCorrectCount >= examPassThreshold;
	const supportsSpeechRecognition =
		typeof window !== "undefined" &&
		("SpeechRecognition" in window || "webkitSpeechRecognition" in window);
	const isIOSThirdPartyBrowser =
		typeof navigator !== "undefined" &&
		/iPad|iPhone|iPod/.test(navigator.userAgent) &&
		/CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent);

	const progressPercent = useMemo(() => {
		if (totalWords === 0) {
			return 0;
		}

		return (Math.min(currentIndex + 1, totalWords) / totalWords) * 100;
	}, [currentIndex, totalWords]);

	useEffect(() => {
		if (!isCompleted || typeof window === "undefined" || isDemoLevel) {
			return;
		}

		if (mode === "qa") {
			window.localStorage.setItem(`completed_${levelId}`, "true");
			window.localStorage.setItem(`speak_completed_${levelId}`, "true");
			void saveLevelProgress(levelId, {
				completed: true,
				speakCompleted: true,
				studiedAtMs: Date.now(),
			});
			return;
		}

		if (mode !== "exam") {
			return;
		}

		if (examPassed) {
			window.localStorage.setItem(`completed_${levelId}`, "true");
			window.localStorage.setItem(`speak_completed_${levelId}`, "true");
			void saveLevelProgress(levelId, {
				completed: true,
				speakCompleted: true,
				studiedAtMs: Date.now(),
			});
		} else {
			window.localStorage.removeItem(`completed_${levelId}`);
			window.localStorage.removeItem(`speak_completed_${levelId}`);
		}
	}, [isCompleted, levelId, mode, isDemoLevel, examPassed]);

	useEffect(() => {
		if (!isDemoLevel || typeof window === "undefined") {
			return;
		}

		window.localStorage.removeItem(`completed_${levelId}`);
		window.localStorage.removeItem(`speak_completed_${levelId}`);
	}, [isDemoLevel, levelId]);

	useEffect(() => {
		if (!isDemoLevel || !isCompleted) {
			return;
		}

		const t = window.setTimeout(() => router.replace(backHref), 1200);
		return () => window.clearTimeout(t);
	}, [isDemoLevel, isCompleted, router, backHref]);

	const resetWordState = () => {
		setListenState("idle");
		setResultState("none");
		setLastSpoken("");
		setAttempts(0);
	};

	const speakEnglishText = (text: string) => {
		if (typeof window === "undefined" || !("speechSynthesis" in window) || !text.trim()) return;
		stopBanglaAudio();
		stopEnglishAudio();
		window.speechSynthesis.cancel();
		const utterance = new SpeechSynthesisUtterance(text.trim());
		utterance.lang = "en-US";
		utterance.rate = 0.9;
		if (selectedVoiceURI) {
			const matched = window.speechSynthesis
				.getVoices()
				.find((v) => v.voiceURI === selectedVoiceURI);
			if (matched) utterance.voice = matched;
		}
		window.speechSynthesis.speak(utterance);
	};

	// In Q&A mode, auto-ask the next question out loud from question #2 onwards
	useEffect(() => {
		if (mode !== "qa" || isCompleted || !activeWord?.qaPrompt || currentIndex < 1) return;
		const timer = window.setTimeout(() => {
			speakEnglishText(activeWord.qaPrompt || activeWord.word);
		}, 220);
		return () => window.clearTimeout(timer);
	}, [mode, currentIndex, isCompleted, activeWord?.qaPrompt]);

	const handleModeChange = (nextMode: Mode) => {
		setMode(nextMode);
		setCurrentIndex(0);
		setExamCorrectCount(0);
		resetWordState();
	};

	const handleDirectionChange = (nextDirection: SpeakDirection) => {
		if (nextDirection === direction) return;
		try {
			recognitionRef.current?.abort?.();
		} catch {
			// ignore
		}
		setDirection(nextDirection);
		setCurrentIndex(0);
		setExamCorrectCount(0);
		resetWordState();
	};

	const speakWord = () => {
		if (!activeWord) return;
		playEnglishWord({
			stage,
			file,
			index: currentIndex,
			text: activeWord.word,
			rate: 0.92,
			voiceURI: selectedVoiceURI,
		});
	};

	const speakBangla = () => {
		if (!activeWord) return;
		stopEnglishAudio();
		playBanglaMeaning({
			stage,
			file,
			index: currentIndex,
			text: activeWord.bangla,
		});
	};

	const finalizeWrongAttempt = () => {
		if (activeWord && !isDemoLevel) {
			recordWeakWord({
				stage,
				file,
				wordIndex: currentIndex,
				word: activeWord.word,
				bangla: activeWord.bangla,
				phonetic: activeWord.phonetic,
				pos: activeWord.pos,
				example: activeWord.example,
				synonyms: activeWord.synonyms,
				antonyms: activeWord.antonyms,
				sourceMode: "speak",
			});
		}
		setResultState("wrong");
		setAttempts((prev) => prev + 1);
	};

	const isTranscriptMatch = (
		transcript: string,
		wordObj: Word,
		dir: SpeakDirection,
		activeMode: Mode = mode
	) => {
		if (activeMode === "qa") {
			return isQaReplyMatch(transcript, wordObj);
		}
		if (dir === "en-to-bn") {
			return isBanglaTranscriptMatch(transcript, wordObj.bangla);
		}
		return isEnglishTranscriptMatch(transcript, wordObj.word);
	};

	const handleRecognitionResult = (transcript: string) => {
		if (!activeWord) {
			return;
		}
		setLastSpoken(transcript);
		if (!isDemoLevel) {
			trackModuleActivity("speak");
		}

		if (isTranscriptMatch(transcript, activeWord, direction, mode)) {
			setResultState("correct");
			return;
		}

		finalizeWrongAttempt();
	};

	const startListening = () => {
		if (!supportsSpeechRecognition || !activeWord) {
			return;
		}

		// If already listening, tapping the mic again finishes immediately
		if (listenState === "listening") {
			try {
				recognitionRef.current?.stop();
			} catch {
				// ignore
			}
			return;
		}

		if (attempts >= 3) {
			return;
		}

		// Detect iOS / iPadOS: use the exact minimal v1.0 WebKit path (no speechSynthesis.cancel,
		// no maxAlternatives, no manual stop inside onresult) so iPhone never hangs,
		// while keeping the ultra-fast v2.3 interim engine 100% intact on Android & Desktop.
		const isIOS =
			typeof navigator !== "undefined" &&
			(/iPad|iPhone|iPod/.test(navigator.userAgent) ||
				(navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

		const targetWordObj = activeWord;
		const activeDirection = direction;
		const activeMode = mode;

		if (isIOS) {
			setResultState("none");
			setListenState("listening");

			const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
			const recognition = new SpeechRecognitionCtor();
			recognition.lang = activeMode !== "qa" && activeDirection === "en-to-bn" ? "bn-BD" : "en-US";
			recognition.continuous = false;
			recognition.interimResults = false;

			let iosHandled = false;

			recognition.onresult = (event: SpeechRecognitionEvent) => {
				if (iosHandled) return;
				iosHandled = true;
				const alternatives: string[] = [];
				for (let resultIndex = 0; resultIndex < event.results.length; resultIndex++) {
					const result = event.results[resultIndex];
					for (let altIndex = 0; altIndex < (result?.length ?? 0); altIndex++) {
						const transcript = result[altIndex]?.transcript?.trim();
						if (transcript) alternatives.push(transcript);
					}
				}

				const selectedTranscript = alternatives[0] ?? "";
				const matchedTranscript = alternatives.find((t) =>
					isTranscriptMatch(t, targetWordObj, activeDirection, activeMode)
				);

				setListenState("idle");
				handleRecognitionResult(matchedTranscript ?? selectedTranscript);
			};

			recognition.onerror = (event: { error: string }) => {
				console.log("iOS Speech recognition error:", event.error);
				setListenState("idle");

				if (event.error === "no-speech" || event.error === "aborted") {
					return;
				}

				if (
					event.error === "not-allowed" ||
					event.error === "permission-denied" ||
					event.error === "service-not-allowed"
				) {
					alert("মাইক্রোফোন permission দিন। Safari Settings-এ Microphone Allow করুন।");
					return;
				}

				if (!iosHandled) {
					iosHandled = true;
					finalizeWrongAttempt();
				}
			};

			recognition.onend = () => {
				recognitionRef.current = null;
				setListenState("idle");
			};

			recognitionRef.current = recognition;
			try {
				recognition.start();
			} catch (error) {
				console.log("iOS Speech start error:", error);
				recognitionRef.current = null;
				setListenState("idle");
			}
			return;
		}

		// Android & Desktop: stop any playing audio immediately so mic switches cleanly
		stopBanglaAudio();
		stopEnglishAudio();
		if (typeof window !== "undefined" && "speechSynthesis" in window) {
			window.speechSynthesis.cancel();
		}

		// Stop any previous session before starting a new one.
		if (recognitionRef.current) {
			try {
				if (recognitionRef.current.abort) recognitionRef.current.abort();
				else recognitionRef.current.stop();
			} catch {
				// ignore
			}
			recognitionRef.current = null;
		}
		if (listenTimeoutRef.current) window.clearTimeout(listenTimeoutRef.current);
		if (silenceTimerRef.current) window.clearTimeout(silenceTimerRef.current);

		setResultState("none");
		setListenState("listening");

		const targetText =
			activeMode === "qa"
				? (targetWordObj.qaSampleReplies?.[0] || targetWordObj.word)
				: activeDirection === "en-to-bn"
					? targetWordObj.bangla
					: targetWordObj.word;
		const isPhrase = activeMode === "qa" || targetText.trim().includes(" ");
		// Settle faster after speech pauses: 650ms for single words, 1150ms for phrases
		const silenceSettleMs = isPhrase ? 1150 : 650;

		const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
		const recognition = new SpeechRecognitionCtor();
		recognition.lang = activeMode !== "qa" && activeDirection === "en-to-bn" ? "bn-BD" : "en-US";
		recognition.continuous = false;
		recognition.interimResults = true;
		recognition.maxAlternatives = 5;

		let settled = false;
		let lastHeard = "";

		const clearTimers = () => {
			if (listenTimeoutRef.current) {
				window.clearTimeout(listenTimeoutRef.current);
				listenTimeoutRef.current = null;
			}
			if (silenceTimerRef.current) {
				window.clearTimeout(silenceTimerRef.current);
				silenceTimerRef.current = null;
			}
		};

		const stopRecognition = () => {
			clearTimers();
			try {
				if (isIOS || !recognition.abort) {
					recognition.stop();
				} else {
					recognition.abort();
				}
			} catch {
				// ignore
			}
			if (recognitionRef.current === recognition) {
				recognitionRef.current = null;
			}
		};

		const settle = (transcript: string) => {
			if (settled) return;
			settled = true;
			setListenState("idle");
			stopRecognition();
			handleRecognitionResult(transcript);
		};

		// Start the active listening timeout ONLY after permission is granted and mic actually starts.
		recognition.onstart = () => {
			if (settled) return;
			if (listenTimeoutRef.current) window.clearTimeout(listenTimeoutRef.current);
			listenTimeoutRef.current = window.setTimeout(() => {
				if (settled) return;
				if (lastHeard) settle(lastHeard);
				else {
					settled = true;
					stopRecognition();
					setListenState("idle");
				}
			}, isIOS ? 8000 : 7000);
		};

		recognition.onresult = (event: SpeechRecognitionEvent) => {
			if (settled) return;
			const alternatives: string[] = [];
			let hasFinal = false;
			for (let resultIndex = 0; resultIndex < event.results.length; resultIndex++) {
				const result = event.results[resultIndex];
				if (result?.isFinal) hasFinal = true;
				for (let altIndex = 0; altIndex < (result?.length ?? 0); altIndex++) {
					const transcript = result[altIndex]?.transcript?.trim();
					if (transcript) alternatives.push(transcript);
				}
			}

			if (alternatives[0]) {
				lastHeard = alternatives[0];
			}

			const matchedTranscript = alternatives.find((t) =>
				isTranscriptMatch(t, targetWordObj, activeDirection, activeMode)
			);
			if (matchedTranscript) {
				// Correct — respond immediately, even on an interim result.
				settle(matchedTranscript);
				return;
			}

			if (hasFinal) {
				settle(lastHeard);
				return;
			}

			// If the user stops speaking after a non-matching interim result,
			// settle promptly instead of waiting 2+ seconds for browser endpointing.
			if (lastHeard) {
				if (silenceTimerRef.current) window.clearTimeout(silenceTimerRef.current);
				silenceTimerRef.current = window.setTimeout(() => {
					if (!settled && lastHeard) {
						settle(lastHeard);
					}
				}, silenceSettleMs);
			}
		};

		recognition.onerror = (event: { error: string }) => {
			console.log("Speech recognition error:", event.error);
			if (settled) return;

			if (event.error === "aborted") {
				settled = true;
				clearTimers();
				if (recognitionRef.current === recognition) {
					recognitionRef.current = null;
				}
				setListenState("idle");
				return;
			}

			if (event.error === "no-speech") {
				settled = true;
				stopRecognition();
				setListenState("idle");
				return;
			}

			if (event.error === "not-allowed" || event.error === "permission-denied" || event.error === "service-not-allowed") {
				settled = true;
				stopRecognition();
				setListenState("idle");
				alert("মাইক্রোফোন permission দিন। Browser এর address bar এ click করে Microphone Allow করুন।");
				return;
			}

			if (event.error === "network") {
				settled = true;
				stopRecognition();
				setListenState("idle");
				alert("ইন্টারনেট সংযোগ দুর্বল। আবার চেষ্টা করুন।");
				return;
			}

			if (lastHeard) settle(lastHeard);
			else {
				settled = true;
				stopRecognition();
				setListenState("idle");
			}
		};

		recognition.onend = () => {
			clearTimers();
			if (recognitionRef.current === recognition) {
				recognitionRef.current = null;
			}
			// Some browsers (notably iOS Safari) end without a final result.
			if (!settled) {
				if (lastHeard) {
					settle(lastHeard);
				} else {
					settled = true;
				}
			}
			setListenState("idle");
		};

		recognitionRef.current = recognition;

		// Generous fallback timeout while waiting for iOS mic permission dialog
		listenTimeoutRef.current = window.setTimeout(() => {
			if (settled) return;
			if (lastHeard) settle(lastHeard);
			else {
				settled = true;
				stopRecognition();
				setListenState("idle");
			}
		}, 15000);

		try {
			recognition.start();
		} catch (error) {
			console.log("Speech recognition start failed:", error);
			settled = true;
			stopRecognition();
			setListenState("idle");
		}
	};

	const handleRetry = () => {
		setResultState("none");
		startListening();
	};

	const handleNext = () => {
		if (isCompleted) {
			return;
		}

		if (mode === "exam" && resultState === "correct") {
			setExamCorrectCount((prev) => prev + 1);
		}

		setCurrentIndex((prev) => prev + 1);
		resetWordState();
	};

	const showHint = mode !== "exam" && attempts >= 3 && resultState === "wrong";
	const showNext = resultState === "correct" || attempts >= 3;

	const micButtonClass =
		resultState === "correct"
			? "h-20 w-20 bg-emerald-500/30 border-2 border-emerald-400/50 text-3xl sm:h-24 sm:w-24 sm:text-4xl"
			: resultState === "wrong"
				? "h-20 w-20 bg-rose-500/20 border-2 border-rose-300/40 text-3xl sm:h-24 sm:w-24 sm:text-4xl"
				: listenState === "listening"
					? "h-20 w-20 bg-rose-500/30 border-2 border-rose-400/60 animate-pulse text-3xl sm:h-24 sm:w-24 sm:text-4xl"
					: "h-20 w-20 bg-violet-500/30 border-2 border-violet-400/50 shadow-lg shadow-violet-500/20 text-3xl sm:h-24 sm:w-24 sm:text-4xl";

	if (isLoading) {
		return (
			<div className="relative min-h-screen overflow-hidden bg-[#0f0f1a] text-slate-100">
				<div className="pointer-events-none absolute -left-20 top-8 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
				<div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />
				<main className="relative z-10 mx-auto flex min-h-screen w-full max-w-4xl items-center justify-center px-4">
					<p className="text-slate-300">Loading words...</p>
				</main>
			</div>
		);
	}

	if (loadError) {
		return (
			<div className="relative min-h-screen overflow-hidden bg-[#0f0f1a] text-slate-100">
				<main className="relative z-10 mx-auto flex min-h-screen w-full max-w-4xl items-center justify-center px-4">
					<p className="text-rose-300">{loadError}</p>
				</main>
			</div>
		);
	}

	if (needsPremium && !accessReady) {
		return (
			<div className="flex min-h-screen items-center justify-center bg-[#0f0f1a] text-slate-200">
				<p className="text-sm">Checking access...</p>
			</div>
		);
	}

	if (needsPremium && !hasSession) {
		return (
			<div className="relative min-h-screen overflow-hidden bg-[#0f0f1a] text-slate-100">
				<main className="mx-auto flex min-h-screen w-full max-w-2xl items-center px-4 sm:px-6">
					<section className="w-full rounded-3xl border border-cyan-200/25 bg-gradient-to-br from-slate-900/80 via-slate-900/72 to-[#122531]/70 p-6 text-center shadow-2xl shadow-black/35 backdrop-blur-xl sm:p-8">
						<h1 className="text-2xl font-extrabold">Level 2+ এর জন্য Login করুন</h1>
						<p className="mt-3 text-sm text-slate-300">এই level unlock করতে আগে account এ login করতে হবে।</p>
						<div className="mt-6 flex justify-center gap-3">
							<Link href="/login" className="inline-flex rounded-xl bg-gradient-to-r from-cyan-300 to-emerald-300 px-5 py-2.5 text-sm font-extrabold text-[#0f0f1a]">
								Login
							</Link>
							<Link href="/" className="inline-flex rounded-xl border border-white/25 bg-white/15 px-5 py-2.5 text-sm font-semibold text-slate-100">
								← ল্যান্ডিং পেজে ফিরে যান
							</Link>
						</div>
					</section>
				</main>
			</div>
		);
	}

	if (needsPremium && !isPremium) {
		return (
			<PremiumLockedNotice
				message="এই Speak level unlock করতে payment submit করুন। Approval হলেই access পাবেন।"
			/>
		);
	}

	return (
		<div className="relative min-h-screen overflow-hidden bg-[#0f0f1a] text-slate-100">
			<div className="pointer-events-none absolute -left-20 top-8 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
			<div className="pointer-events-none absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />

			<main className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-3xl flex-col justify-center px-3 py-4 sm:px-6 sm:py-8">
				<section className="w-full min-w-0 rounded-2xl border border-cyan-300/30 bg-gradient-to-b from-cyan-400/14 via-[#0d192a]/95 to-[#070b14]/98 p-3 shadow-2xl shadow-black/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-xl sm:rounded-3xl sm:p-6">
					{/* Compact Single-Row Top Bar */}
					<div className="flex items-center gap-2 sm:gap-3.5">
						<Link
							href={backHref}
							className="shrink-0 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-xs font-bold text-slate-100 transition hover:bg-white/20 active:scale-95 cursor-pointer sm:px-3.5 sm:py-2 sm:text-sm"
						>
							← <span className="hidden sm:inline">{stage === "demo" ? "Demo" : "Stage"}</span>
						</Link>

						<div className="min-w-0 flex-1">
							<div className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-300 sm:text-xs">
								<span>{Math.min(currentIndex + 1, totalWords)} / {totalWords}</span>
								<span>{Math.round(progressPercent)}%</span>
							</div>
							<div className="h-1.5 overflow-hidden rounded-full bg-slate-200/15 sm:h-2.5">
								<div
									className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-emerald-300 transition-all"
									style={{ width: `${progressPercent}%` }}
								/>
							</div>
						</div>
					</div>

					{/* Slim Side-by-Side Mode & Direction Toggles */}
					<div className={`mt-2 grid gap-1.5 sm:mt-3.5 sm:gap-2 ${supportsQaMode ? "grid-cols-3" : "grid-cols-2"}`}>
						{supportsQaMode ? (
							<button
								type="button"
								onClick={() => handleModeChange("qa")}
								className={`rounded-xl px-2 py-1.5 text-xs font-bold transition cursor-pointer sm:px-3.5 sm:py-2.5 sm:text-sm ${
									mode === "qa"
										? "border border-emerald-300/60 bg-emerald-400/25 text-emerald-100"
										: "border border-white/15 bg-white/10 text-slate-200 hover:bg-white/20"
								}`}
							>
								💬 Q&amp;A উত্তর
							</button>
						) : null}
						<button
							type="button"
							onClick={() => handleModeChange("practice")}
							className={`rounded-xl px-2 py-1.5 text-xs font-bold transition cursor-pointer sm:px-3.5 sm:py-2.5 sm:text-sm ${
								mode === "practice"
									? "border border-cyan-200/45 bg-cyan-200/25 text-cyan-100"
									: "border border-white/15 bg-white/10 text-slate-200 hover:bg-white/20"
							}`}
						>
							🎤 Practice
						</button>
						<button
							type="button"
							onClick={() => handleModeChange("exam")}
							className={`rounded-xl px-2 py-1.5 text-xs font-bold transition cursor-pointer sm:px-3.5 sm:py-2.5 sm:text-sm ${
								mode === "exam"
									? "border border-amber-300/45 bg-amber-300/25 text-amber-100"
									: "border border-white/15 bg-white/10 text-slate-200 hover:bg-white/20"
							}`}
						>
							📋 Exam
						</button>
					</div>

					{mode !== "qa" ? (
					<div className="mt-1.5 grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-slate-950/60 p-1">
						<button
							type="button"
							onClick={() => handleDirectionChange("bn-to-en")}
							className={`rounded-lg px-2 py-1 text-[10.5px] font-bold transition cursor-pointer sm:px-3 sm:py-2 sm:text-xs ${
								direction === "bn-to-en"
									? "bg-cyan-400/25 text-cyan-100 shadow-sm"
									: "text-slate-300 hover:bg-white/10"
							}`}
						>
							BN → EN (ইংরেজি)
						</button>
						<button
							type="button"
							onClick={() => handleDirectionChange("en-to-bn")}
							className={`rounded-lg px-2 py-1 text-[10.5px] font-bold transition cursor-pointer sm:px-3 sm:py-2 sm:text-xs ${
								direction === "en-to-bn"
									? "bg-emerald-400/25 text-emerald-100 shadow-sm"
									: "text-slate-300 hover:bg-white/10"
							}`}
						>
							EN → BN (বাংলা)
						</button>
					</div>
					) : null}

					{mode === "exam" ? (
						<div className="mt-2 rounded-xl border border-amber-300/30 bg-amber-400/10 px-3 py-1.5 text-center text-[11px] font-bold text-amber-100 sm:text-xs">
							🎯 পাস ও পরের লেভেল আনলক করতে কমপক্ষে ৭০% ({examPassThreshold}/{totalWords}) সঠিক বলতে হবে।
						</div>
					) : null}

					{!supportsSpeechRecognition ? (
						<p className="mt-4 text-amber-300">আপনার browser এ Speech Recognition সাপোর্ট নেই। Chrome ব্যবহার করুন।</p>
					) : isIOSThirdPartyBrowser ? (
						<p className="mt-4 rounded-xl border border-amber-300/30 bg-amber-400/10 px-4 py-2.5 text-xs font-medium text-amber-200 sm:text-sm">
							💡 iPhone-এ সবচেয়ে ভালো ও ফাস্ট ভয়েস মোডের জন্য <strong>Safari</strong> ব্রাউজার ব্যবহার করুন (Apple-এর সীমাবদ্ধতার কারণে iPhone Chrome-এ মাইক মাঝে মাঝে আটকে যায়)।
						</p>
					) : null}

					{isCompleted ? (
						<div className="mt-8 rounded-2xl border border-emerald-300/30 bg-emerald-300/10 p-6 text-center">
							<h2 className="text-3xl font-extrabold text-emerald-100">🎉 সব শব্দ শেষ!</h2>
							{mode === "exam" ? (
								<>
									<p className="mt-3 text-slate-200">সঠিক: {examCorrectCount} / {totalWords}</p>
									<p className="mt-1 text-slate-200">Accuracy: {examAccuracyPercent}%</p>
									<p className={`mt-3 font-semibold ${examPassed ? "text-emerald-300" : "text-rose-300"}`}>
										{examPassed
											? `Pass (${examPassThreshold}+ লাগবে) - Next level unlock হয়েছে`
											: `Fail (${examPassThreshold}+ লাগবে) - এই level আবার দিন`}
									</p>
								</>
							) : null}
							{isDemoLevel ? (
								<p className="mt-3 text-slate-200">Demo সম্পন্ন হয়েছে, landing page এ নেওয়া হচ্ছে...</p>
							) : (
								<Link
									href={stage === "patterns" ? "/stage/spoken" : `/stage/${stage}`}
									className="mt-4 inline-flex rounded-xl border border-white/20 bg-white/10 px-5 py-2.5 text-sm font-semibold text-slate-100 transition-all duration-200 hover:bg-white/20 active:scale-95 active:bg-white/25 cursor-pointer"
								>
									স্টেজে ফিরে যান
								</Link>
							)}
						</div>
					) : activeWord ? (
						<>
							<div className="mt-3 rounded-2xl border border-cyan-200/20 bg-gradient-to-br from-cyan-300/12 to-[#272c3a]/95 px-3.5 py-3 shadow-lg shadow-black/25 sm:mt-4 sm:p-5">
								{mode === "qa" ? (
									<div className="space-y-3">
										{/* App Question Bubble */}
										<div className="flex items-start justify-between gap-3 rounded-xl border border-cyan-300/30 bg-slate-950/60 p-3 sm:p-4">
											<div className="min-w-0 flex-1">
												<p className="text-[10px] font-extrabold uppercase tracking-wider text-cyan-300 sm:text-xs">
													🤖 অ্যাপের প্রশ্ন
												</p>
												<h1 className="mt-1 text-xl font-black leading-snug text-white sm:text-3xl">
													{activeWord.qaPrompt || activeWord.word}
												</h1>
												<p className="mt-1 text-sm font-bold text-emerald-300 sm:text-base">
													{activeWord.qaPromptBn || activeWord.bangla}
												</p>
											</div>
											<button
												type="button"
												onClick={() => speakEnglishText(activeWord.qaPrompt || activeWord.word)}
												className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-cyan-300/40 bg-cyan-400/15 px-3 text-xs font-extrabold text-cyan-100 transition-colors hover:bg-cyan-400/25 sm:h-11 sm:px-3.5"
												aria-label="Hear question"
											>
												<img src="/icons/premium/megaphone-front-premium.svg" alt="Listen" className="h-4 w-4" />
												<span>শুনুন</span>
											</button>
										</div>

										{activeWord.patternTip ? (
											<p className="rounded-xl border border-amber-300/25 bg-amber-400/10 px-3 py-1.5 text-center text-[11.5px] font-bold text-amber-100 sm:text-left sm:text-xs">
												💡 {activeWord.patternTip}
											</p>
										) : null}

										{/* Guided Reply Chips — tap any chip to hear, OR say your own natural reply! */}
										{activeWord.qaSampleReplies && activeWord.qaSampleReplies.length > 0 ? (
											<div>
												<p className="mb-2 text-[11px] font-bold text-slate-300 sm:text-xs">
													🧑 নিচের যেকোনো উত্তর বলুন — অথবা নিজের মতো ইংরেজিতে উত্তর দিন (ট্যাপ করে শুনুন):
												</p>
												<div className="grid gap-1.5 sm:grid-cols-3">
													{activeWord.qaSampleReplies.map((reply, idx) => (
														<button
															key={reply}
															type="button"
															onClick={() => speakEnglishText(reply)}
															className="cursor-pointer rounded-xl border border-emerald-300/30 bg-emerald-400/10 px-3 py-2 text-left transition-colors hover:border-emerald-200/60 hover:bg-emerald-400/20"
														>
															<p className="text-xs font-extrabold text-white sm:text-[13px]">
																🔊 {reply}
															</p>
															{activeWord.qaSampleRepliesBn?.[idx] ? (
																<p className="mt-0.5 text-[10.5px] font-semibold text-emerald-200/90">
																	{activeWord.qaSampleRepliesBn[idx]}
																</p>
															) : null}
														</button>
													))}
												</div>
											</div>
										) : null}
									</div>
								) : mode === "practice" ? (
									<>
										{/* Row 1: Symmetrical Centered Word + Phonetic on mobile, clean left on desktop */}
										<div className="flex flex-wrap items-baseline justify-center gap-x-2 gap-y-0.5 text-center sm:justify-start sm:text-left">
											<h1 className="text-2xl font-black tracking-wide text-white sm:text-4xl">
												{activeWord.word}
											</h1>
											{activeWord.phonetic ? (
												<span className="text-xs font-medium text-slate-300 sm:text-sm">
													{activeWord.phonetic}
												</span>
											) : null}
										</div>

										{/* Row 2: Bangla Meaning + Compact Mini Pills */}
										<div className="mt-2 flex flex-col items-center gap-2 sm:mt-3 sm:flex-row sm:items-center sm:justify-between">
											<p className="text-center text-lg font-extrabold leading-tight text-emerald-300 sm:text-left sm:text-2xl">
												{activeWord.bangla}
											</p>
											<div className="flex shrink-0 items-center justify-center gap-1.5">
												<button
													type="button"
													onClick={speakWord}
													className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/20 bg-white/12 px-2 text-[11px] font-bold text-white transition hover:bg-white/20 active:scale-95 cursor-pointer sm:h-9 sm:px-3 sm:text-xs"
													aria-label="Play English pronunciation"
												>
													<img src="/icons/premium/megaphone-front-premium.svg" alt="English" className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
													<span>EN</span>
												</button>
												<button
													type="button"
													onClick={speakBangla}
													className="inline-flex h-7 items-center gap-1 rounded-lg border border-emerald-300/35 bg-emerald-400/15 px-2 text-[11px] font-bold text-emerald-200 transition hover:bg-emerald-400/25 active:scale-95 cursor-pointer sm:h-9 sm:px-3 sm:text-xs"
													aria-label="Play Bangla meaning"
												>
													<img src="/icons/premium/megaphone-front-premium.svg" alt="Bangla" className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
													<span>বাংলা</span>
												</button>
												<SaveWordButton
													mini
													wordData={{
														stage,
														file,
														wordIndex: currentIndex,
														word: activeWord.word,
														bangla: activeWord.bangla,
														phonetic: activeWord.phonetic,
														pos: activeWord.pos,
														example: activeWord.example,
														example_bn: activeWord.example_bn,
														synonyms: activeWord.synonyms,
														antonyms: activeWord.antonyms,
													}}
												/>
											</div>
										</div>

										{/* Row 3: Centered Compact Example Sentence */}
										<div className="mt-2.5 rounded-xl border border-cyan-300/20 bg-slate-950/45 px-3 py-2 text-center sm:mt-3 sm:px-3.5 sm:py-2.5 sm:text-left">
											<p className="text-xs font-bold leading-snug text-white sm:text-sm">{activeWord.example}</p>
											{activeWord.example_bn ? (
												<p className="mt-1 border-t border-white/10 pt-1 text-[11.5px] font-bold leading-snug text-cyan-200 sm:text-xs">
													<span className="mr-1 inline-block rounded bg-cyan-400/20 px-1 py-0.5 text-[9px] font-extrabold text-cyan-100 align-middle">
														অর্থ
													</span>
													<span>{activeWord.example_bn}</span>
												</p>
											) : null}
										</div>
									</>
								) : direction === "bn-to-en" ? (
									<div className="flex items-start justify-between gap-4">
										<div>
											<p className="text-sm uppercase tracking-[0.2em] text-slate-400">বাংলা অর্থ</p>
											<h1 className="mt-2 text-3xl font-bold text-emerald-300 sm:text-4xl">{activeWord.bangla}</h1>
											<p className="mt-3 text-sm font-semibold text-slate-300">ইংরেজি phrase নিজে বলুন, hint দেখানো হবে না।</p>
										</div>
										<div className="flex flex-col items-center gap-1 self-start">
											<button
												type="button"
												onClick={speakBangla}
												className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-300/35 bg-emerald-400/15 transition hover:bg-emerald-400/25 active:scale-95 cursor-pointer sm:h-14 sm:w-14 sm:hover:scale-105 sm:active:scale-95"
												aria-label="Play Bangla meaning"
											>
												<img src="/icons/premium/megaphone-front-premium.svg" alt="Bangla" className="h-6 w-6" />
											</button>
											<p className="text-xs font-semibold text-emerald-300">বাংলা</p>
										</div>
									</div>
								) : (
									<div className="flex items-start justify-between gap-4">
										<div>
											<p className="text-sm uppercase tracking-[0.2em] text-cyan-200/80">English Word</p>
											<h1 className="mt-2 text-3xl font-extrabold text-slate-100 sm:text-4xl">{activeWord.word}</h1>
											{activeWord.phonetic ? (
												<p className="mt-1.5 text-xs text-slate-400 sm:text-sm">{activeWord.phonetic}</p>
											) : null}
											<p className="mt-3 text-sm font-semibold text-emerald-200/90">বাংলা অর্থ মুখে বলুন, hint দেখানো হবে না।</p>
										</div>
										<div className="flex flex-col items-center gap-1 self-start">
											<button
												type="button"
												onClick={speakWord}
												className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-white/25 bg-white/15 transition hover:bg-white/20 active:scale-95 cursor-pointer sm:h-14 sm:w-14 sm:hover:scale-105 sm:active:scale-95"
												aria-label="Play English pronunciation"
											>
												<img src="/icons/premium/megaphone-front-premium.svg" alt="English" className="h-6 w-6" />
											</button>
											<p className="text-xs font-semibold text-white">EN শুনুন</p>
										</div>
									</div>
								)}
							</div>

							<div className="mt-3 rounded-2xl border border-cyan-200/20 bg-gradient-to-br from-cyan-300/10 to-[#2b303d]/92 p-3.5 shadow-lg shadow-black/20 sm:mt-5 sm:p-5">
								<div className="flex flex-col items-center justify-center gap-3 sm:gap-4">
									<div className="relative flex items-center justify-center">
										{listenState === "idle" && resultState === "none" ? (
											<div className="absolute h-20 w-20 rounded-full bg-violet-400/10 animate-ping sm:h-24 sm:w-24" />
										) : null}
										<button
											type="button"
											onClick={startListening}
											disabled={!supportsSpeechRecognition || (listenState !== "listening" && attempts >= 3)}
											className={`relative z-10 flex items-center justify-center rounded-full border transition disabled:cursor-not-allowed disabled:opacity-40 active:scale-95 active:bg-opacity-90 cursor-pointer sm:hover:scale-105 sm:active:scale-95 ${micButtonClass}`}
											aria-label="Start speaking"
										>
											{resultState === "correct" ? "✅" : resultState === "wrong" ? "❌" : listenState === "listening" ? "🔴" : <img src="/icons/premium/megaphone-front-premium.svg" alt="Microphone" className="h-6 w-6 sm:h-8 sm:w-8" />}
										</button>
									</div>

									{attempts > 0 ? <p className="text-xs text-slate-400">চেষ্টা: {attempts} / 3</p> : null}

									{listenState === "listening" ? (
										<p className="text-sm text-rose-300 animate-pulse">
											{mode !== "qa" && direction === "en-to-bn" ? "🔴 শুনছি... বাংলায় বলুন!" : "🔴 শুনছি... ইংরেজিতে উত্তর বলুন!"}
										</p>
									) : resultState === "correct" ? (
										<div className="text-center">
											<p className="text-lg font-bold text-emerald-300">
												{mode === "qa" ? "✅ বাহ! দারুণ উত্তর হয়েছে!" : "✅ সঠিক!"}
											</p>
											{lastSpoken ? (
												<p className="mt-1 text-xs font-semibold text-cyan-200">
													আপনি বলেছেন: &ldquo;{lastSpoken}&rdquo;
												</p>
											) : null}
										</div>
									) : resultState === "wrong" ? (
										<div className="text-center">
											<p className="text-sm text-rose-300">❌ আবার চেষ্টা করুন</p>
											{lastSpoken ? (
												<p className="mt-1 text-xs text-slate-300">
													শোনা গেছে: &ldquo;{lastSpoken}&rdquo;
												</p>
											) : null}
										</div>
									) : (
										<p className="text-sm text-slate-300">
											{mode === "qa"
												? "👆 মাইক্রোফোন চাপুন এবং ইংরেজিতে উত্তর বলুন"
												: direction === "en-to-bn"
													? "👆 মাইক্রোফোন চাপুন এবং বাংলা অর্থ বলুন"
													: "👆 মাইক্রোফোন চাপুন এবং ইংরেজিতে বলুন"}
										</p>
									)}

									{showHint ? (
										<p className="text-sm text-amber-200">
											{mode === "qa"
												? `উদাহরণ উত্তর: ${activeWord.qaSampleReplies?.[0] || activeWord.word}`
												: direction === "en-to-bn"
													? `সঠিক বাংলা অর্থ: ${activeWord.bangla}`
													: `সঠিক শব্দ: ${activeWord.word} (${activeWord.phonetic})`}
										</p>
									) : null}

									<div className="mt-1 flex items-center gap-3">
										{resultState === "wrong" && attempts < 3 ? (
											<button
												type="button"
												onClick={handleRetry}
												className="rounded-lg border border-rose-300/40 bg-rose-300/16 px-3 py-1.5 text-xs font-semibold text-rose-100 transition-all duration-200 hover:bg-rose-300/22 active:scale-95 cursor-pointer"
											>
												Retry
											</button>
										) : null}

										{showNext ? (
											<button
												type="button"
												onClick={handleNext}
												className="rounded-lg border border-emerald-300/40 bg-emerald-300/16 px-3 py-1.5 text-xs font-semibold text-emerald-100 transition-all duration-200 hover:bg-emerald-300/22 active:scale-95 cursor-pointer"
											>
												Next
											</button>
										) : null}
									</div>
								</div>
							</div>
						</>
					) : (
						<p className="mt-8 text-slate-300">কোনো শব্দ পাওয়া যায়নি।</p>
					)}
				</section>
			</main>
		</div>
	);
}
