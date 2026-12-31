"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";

/**
 * Voice viva input: the student speaks their explanation, the browser's
 * own SpeechRecognition turns it into text in the answer box (editable
 * before scoring by the existing local heuristic). Audio is handled by
 * the browser's speech service — SkillPath never receives, uploads, or
 * stores the recording. Where the browser has no speech recognition, or
 * the mic is denied, the honest fallback is typing, which always works.
 */

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function recognitionConstructor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const holder = window as unknown as Record<string, unknown>;
  const ctor = holder.SpeechRecognition ?? holder.webkitSpeechRecognition;
  return typeof ctor === "function" ? (ctor as new () => SpeechRecognitionLike) : null;
}

export function VoiceVivaButton({
  onTranscript,
  disabled = false,
}: {
  onTranscript: (text: string) => void;
  disabled?: boolean;
}) {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [listening, setListening] = useState(false);
  const [language, setLanguage] = useState<"en-IN" | "hi-IN">("en-IN");
  const [message, setMessage] = useState("");
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    setSupported(recognitionConstructor() !== null);
    return () => {
      try { recognitionRef.current?.stop(); } catch { /* already stopped */ }
    };
  }, []);

  function start() {
    const Ctor = recognitionConstructor();
    if (!Ctor) {
      setSupported(false);
      setMessage("Voice typing isn't supported here — type your answer instead.");
      return;
    }
    const recognition = new Ctor();
    recognition.lang = language;
    recognition.interimResults = true;
    recognition.continuous = true;
    recognition.onresult = (event) => {
      let finalText = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) finalText += result[0].transcript;
      }
      if (finalText.trim()) onTranscript(finalText.trim());
    };
    recognition.onerror = (event) => {
      setListening(false);
      setMessage(event.error === "not-allowed" || event.error === "service-not-allowed"
        ? "Microphone permission was denied — type your answer instead, it works the same."
        : "Voice typing stopped — type your answer instead.");
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
      setMessage("Listening… speak your explanation, then press Stop. You can edit the text after.");
    } catch {
      setMessage("Voice typing could not start — type your answer instead.");
    }
  }

  function stop() {
    try { recognitionRef.current?.stop(); } catch { /* already stopped */ }
    setListening(false);
  }

  if (supported === false) {
    return (
      <p className="mt-1.5 text-[11px] leading-5 text-white/45">
        Voice viva needs Chrome/Edge speech recognition — this browser does not offer it, so type your answer. Typing is scored the same way.
      </p>
    );
  }

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-2">
      {listening ? (
        <button type="button" onClick={stop} aria-label="Stop voice typing" className="inline-flex items-center gap-1.5 rounded-lg border border-[#b35c53]/60 px-3 py-2 text-xs font-bold text-[#ffb3aa] hover:bg-[#b35c53]/10">
          <Square size={12} aria-hidden="true" /> Stop
        </button>
      ) : (
        <button type="button" onClick={start} disabled={disabled || supported === null} aria-label="Answer by voice" className="inline-flex items-center gap-1.5 rounded-lg border border-brand/50 px-3 py-2 text-xs font-bold text-brand transition hover:bg-brand/10 disabled:opacity-50">
          <Mic size={12} aria-hidden="true" /> Answer by voice
        </button>
      )}
      <label className="inline-flex items-center gap-1.5 text-[11px] text-white/55">
        Language
        <select
          aria-label="Voice recognition language"
          value={language}
          onChange={(event) => setLanguage(event.target.value as "en-IN" | "hi-IN")}
          className="rounded-md border border-white/15 bg-[#18262e] px-2 py-1.5 text-[11px] font-semibold text-white/80"
        >
          <option value="en-IN">English (India)</option>
          <option value="hi-IN">Hindi</option>
        </select>
      </label>
      <span className="text-[11px] text-white/45">Your browser&apos;s speech service may send audio to its vendor&apos;s servers to transcribe it. SkillPath never receives or stores the recording — only the text you approve.</span>
      {message && <p role="status" aria-live="polite" className="w-full text-[11px] leading-5 text-[#e8bd64]">{message}</p>}
    </div>
  );
}
