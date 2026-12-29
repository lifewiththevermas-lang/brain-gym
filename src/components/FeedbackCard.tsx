import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  MessageSquareHeart,
  Mic,
  MicOff,
  Mail,
  Copy,
  Check,
  X,
  AlertCircle,
  ShieldAlert,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { audioService } from '../services/audioService';

const FEEDBACK_EMAIL = 'lifewiththevermas@gmail.com';
const APP_VERSION = 'v1.0.0';

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: { transcript: string };
    };
  };
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const FeedbackCard: React.FC = () => {
  const { locale, isHindi } = useLanguage();
  const [modalOpen, setModalOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const stopVoice = useCallback(() => {
    const rec = recognitionRef.current;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // Ignore already-stopped recognition errors
      }
      recognitionRef.current = null;
    }
    setListening(false);
  }, []);

  // Stop speech recognition cleanly on unmount or modal close
  useEffect(() => {
    if (!modalOpen) {
      stopVoice();
    }
    return () => {
      stopVoice();
    };
  }, [modalOpen, stopVoice]);

  // Escape key closes modal
  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        stopVoice();
        setModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, stopVoice]);

  const handleToggleVoice = () => {
    audioService.play('click');
    if (listening) {
      stopVoice();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceNote(
        isHindi
          ? 'इस ब्राउज़र में वॉइस इनपुट उपलब्ध नहीं है — कृपया नीचे अपना सुझाव टाइप करें।'
          : 'Voice dictation is not supported in this browser — please type your feedback below.'
      );
      return;
    }

    stopVoice();
    setVoiceNote(null);

    try {
      const rec = new Ctor();
      rec.lang = isHindi ? 'hi-IN' : 'en-US';
      rec.continuous = false;
      rec.interimResults = false;

      rec.onresult = (event) => {
        const chunks: string[] = [];
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const item = event.results[i];
          const text = item?.[0]?.transcript?.trim();
          if (text) chunks.push(text);
        }
        const spoken = chunks.join(' ').trim();
        if (spoken) {
          setMessage((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken));
        }
      };

      rec.onerror = (event) => {
        const code = event?.error ?? '';
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setVoiceNote(
            isHindi
              ? 'माइक्रोफ़ोन की अनुमति नहीं मिली — कृपया ब्राउज़र सेटिंग जांचें या नीचे टाइप करें।'
              : 'Microphone permission was denied — please allow mic access or type below.'
          );
        } else if (code !== 'aborted' && code !== 'no-speech') {
          setVoiceNote(
            isHindi
              ? 'वॉइस इनपुट शुरू नहीं हो सका — कृपया नीचे टाइप करें।'
              : 'Voice input could not start — please type your feedback below.'
          );
        }
        stopVoice();
      };

      rec.onend = () => {
        recognitionRef.current = null;
        setListening(false);
      };

      recognitionRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setVoiceNote(
        isHindi
          ? 'माइक्रोफ़ोन उपलब्ध नहीं है — कृपया नीचे टाइप करें।'
          : 'Microphone unavailable — please type your feedback below.'
      );
      stopVoice();
    }
  };

  const buildEmailPayload = () => {
    const viewport =
      typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'unknown';
    const trimmed = message.trim();
    const contextBlock = [
      '---',
      `App: Brain Gym ${APP_VERSION}`,
      `Language: ${locale.toUpperCase()}`,
      `Viewport: ${viewport}`,
    ].join('\n');
    return trimmed ? `${trimmed}\n\n${contextBlock}` : `${contextBlock}`;
  };

  const handleSendEmail = () => {
    audioService.play('click');
    stopVoice();
    const subject = encodeURIComponent('Brain Gym Feedback');
    const body = encodeURIComponent(buildEmailPayload());
    window.location.href = `mailto:${FEEDBACK_EMAIL}?subject=${subject}&body=${body}`;
  };

  const handleCopyFeedback = async () => {
    audioService.play('click');
    const textToCopy = `To: ${FEEDBACK_EMAIL}\nSubject: Brain Gym Feedback\n\n${buildEmailPayload()}`;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback textarea copy
      const el = document.createElement('textarea');
      el.value = textToCopy;
      el.setAttribute('readonly', 'true');
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2200);
      } finally {
        document.body.removeChild(el);
      }
    }
  };

  return (
    <>
      {/* Compact Feedback & Suggestions Card in Settings */}
      <section className="bg-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-secondary-700 border border-indigo-100">
            <MessageSquareHeart className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-ink">
              {isHindi ? 'सुझाव और प्रतिक्रिया' : 'Feedback & Suggestions'}
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              {isHindi
                ? 'बोलकर या लिखकर अपने विचार सीधे SUM & SAN LAB टीम को भेजें।'
                : 'Share ideas, report an issue, or speak your suggestion directly to the SUM & SAN LAB team.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            audioService.play('click');
            setVoiceNote(null);
            setModalOpen(true);
          }}
          className="btn-secondary shrink-0 min-h-[44px] px-4 py-2 text-xs sm:text-sm"
        >
          <MessageSquareHeart className="h-4 w-4 text-secondary-600" aria-hidden="true" />
          <span>{isHindi ? 'सुझाव भेजें' : 'Share Feedback'}</span>
        </button>
      </section>

      {/* Portaled Feedback & Voice Modal */}
      {modalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[95] flex items-start sm:items-center justify-center bg-slate-900/55 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] px-3 sm:px-4 backdrop-blur-xs overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="feedback-modal-title"
            onClick={() => {
              stopVoice();
              setModalOpen(false);
            }}
          >
            <div
              className="my-auto w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-elevated space-y-4 animate-pop-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-secondary-700 border border-indigo-100">
                    <MessageSquareHeart className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 id="feedback-modal-title" className="text-base sm:text-lg font-extrabold text-ink">
                      {isHindi ? 'सुझाव और प्रतिक्रिया' : 'Feedback & Suggestions'}
                    </h2>
                    <p className="text-[11px] font-medium text-slate-500">{FEEDBACK_EMAIL}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    audioService.play('click');
                    stopVoice();
                    setModalOpen(false);
                  }}
                  aria-label={isHindi ? 'बंद करें' : 'Close feedback modal'}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="bg-feedback-textarea" className="text-xs font-bold text-slate-700">
                    {isHindi ? 'आपका संदेश या सुझाव' : 'Your Message or Idea'}
                  </label>
                  <button
                    type="button"
                    onClick={handleToggleVoice}
                    aria-pressed={listening}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-all ${
                      listening
                        ? 'border-rose-300 bg-rose-50 text-rose-700 animate-pulse'
                        : 'border-primary-200 bg-primary-50/70 text-primary-800 hover:bg-primary-100'
                    }`}
                  >
                    {listening ? (
                      <>
                        <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isHindi ? 'रोकें' : 'Stop Mic'}</span>
                      </>
                    ) : (
                      <>
                        <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isHindi ? 'बोलकर लिखें' : 'Speak Feedback'}</span>
                      </>
                    )}
                  </button>
                </div>

                {/* 16px floor (text-base) prevents iOS Safari auto-zoom */}
                <textarea
                  id="bg-feedback-textarea"
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  maxLength={1200}
                  placeholder={
                    isHindi
                      ? 'हमें बताएं क्या अच्छा लगा या हम क्या बेहतर बना सकते हैं…'
                      : 'Tell us what you love, an idea for a new puzzle, or anything we can improve…'
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base leading-relaxed text-ink placeholder:text-slate-400 focus-visible:border-primary-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/30"
                />

                {listening && (
                  <p role="status" className="text-xs font-semibold text-primary-700">
                    {isHindi
                      ? 'सुन रहे हैं (हिंदी)… बोलते रहें, टेक्स्ट अपने-आप जुड़ जाएगा।'
                      : 'Listening (English)… speak clearly and your words will append above.'}
                  </p>
                )}

                {voiceNote && (
                  <p
                    role="status"
                    className="flex items-start gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
                    <span>{voiceNote}</span>
                  </p>
                )}
              </div>

              {/* Privacy Note */}
              <p className="flex items-start gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 leading-relaxed">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                <span>
                  {isHindi
                    ? 'कृपया कोई भी संवेदनशील व्यक्तिगत या चिकित्सीय जानकारी न लिखें।'
                    : 'Please do not include sensitive personal or medical details.'}
                </span>
              </p>

              {/* Actions: Send Email + Copy */}
              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleCopyFeedback()}
                  className="btn-secondary min-h-[44px] px-4 py-2 text-xs sm:text-sm"
                >
                  {copied ? (
                    <>
                      <Check className="h-4 w-4 text-teal-700" aria-hidden="true" />
                      <span>{isHindi ? 'कॉपी हो गया!' : 'Copied!'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" aria-hidden="true" />
                      <span>{isHindi ? 'कॉपी करें' : 'Copy'}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleSendEmail}
                  className="btn-primary min-h-[44px] px-5 py-2 text-xs sm:text-sm"
                >
                  <Mail className="h-4 w-4" aria-hidden="true" />
                  <span>{isHindi ? 'ईमेल भेजें' : 'Send Email'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
