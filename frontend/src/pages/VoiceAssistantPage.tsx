import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bot,
  Check,
  History,
  MessageSquarePlus,
  Mic,
  MicOff,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { DashboardSkeleton } from '../components/ui/Skeleton';
import { VoiceConversationSummary, VoiceMessageItem } from '../types';

type VoiceState = 'IDLE' | 'LISTENING' | 'PROCESSING' | 'SPEAKING';

interface BrowserSpeechRecognitionEvent {
  results: {
    [index: number]: {
      [index: number]: { transcript: string };
      isFinal: boolean;
    };
    length: number;
  };
}

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const QUICK_PROMPTS = [
  'How many applications have I submitted?',
  'Which applications are awaiting responses?',
  'Am I eligible for my saved internships?',
  'What interviews are coming up?',
  'Which assessments are pending?',
  'What skills should I improve?',
  "Help me prepare for tomorrow's interview.",
];

const WAVE_BARS = [18, 34, 52, 28, 60, 40, 26, 56, 38, 48, 22, 42, 54, 30];

export function VoiceAssistantPage() {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [voiceState, setVoiceState] = useState<VoiceState>('IDLE');
  const [configured, setConfigured] = useState(false);
  const [activeModel, setActiveModel] = useState<string>('');
  const [snapshot, setSnapshot] = useState({
    totalApplications: 0,
    awaitingResponseCount: 0,
    upcomingInterviewsCount: 0,
    pendingAssessmentsCount: 0,
    eligibilityChecksCount: 0,
  });

  const [conversations, setConversations] = useState<VoiceConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<VoiceMessageItem[]>([]);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [textInput, setTextInput] = useState('');
  const [autoSpeak, setAutoSpeak] = useState(true);

  const [speechSupported, setSpeechSupported] = useState(false);
  const [ttsSupported, setTtsSupported] = useState(false);
  const [micPermissionMsg, setMicPermissionMsg] = useState<string | null>(null);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    setSpeechSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
    setTtsSupported(typeof window !== 'undefined' && 'speechSynthesis' in window);
  }, []);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    try {
      const [statusRes, convRes] = await Promise.all([
        api.get<{
          configured: boolean;
          model: string;
          contextSnapshot: typeof snapshot;
        }>('/voice/status'),
        api.get<{ conversations: VoiceConversationSummary[] }>('/voice/conversations'),
      ]);
      setConfigured(statusRes.data.configured);
      setActiveModel(statusRes.data.model);
      setSnapshot(statusRes.data.contextSnapshot);
      const list = convRes.data.conversations || [];
      setConversations(list);

      if (list.length > 0 && !activeConversationId) {
        const first = await api.get<{ conversation: { id: string; messages: VoiceMessageItem[] } }>(
          `/voice/conversations/${list[0].id}`
        );
        setActiveConversationId(first.data.conversation.id);
        setMessages(first.data.conversation.messages || []);
      }
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load AI Voice Assistant'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadInitial();
    return () => {
      recognitionRef.current?.stop();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [loadInitial]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages, voiceState]);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setVoiceState((prev) => (prev === 'SPEAKING' ? 'IDLE' : prev));
  }, []);

  const speakText = useCallback(
    (text: string) => {
      if (!autoSpeak || !ttsSupported || !text.trim()) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1.02;
        utterance.pitch = 1.0;
        utterance.onstart = () => setVoiceState('SPEAKING');
        utterance.onend = () => setVoiceState('IDLE');
        utterance.onerror = () => setVoiceState('IDLE');
        setVoiceState('SPEAKING');
        window.speechSynthesis.speak(utterance);
      } catch {
        setVoiceState('IDLE');
      }
    },
    [autoSpeak, ttsSupported]
  );

  const sendQuestion = useCallback(
    async (transcript: string, mode: 'VOICE' | 'TEXT') => {
      const clean = transcript.trim();
      if (!clean) return;

      stopSpeaking();
      setVoiceState('PROCESSING');
      setInterimTranscript('');
      if (mode === 'TEXT') setTextInput('');

      try {
        const res = await api.post<{
          conversation: { id: string; title: string };
          userMessage: VoiceMessageItem;
          assistantMessage: VoiceMessageItem;
          contextSnapshot: typeof snapshot;
        }>('/voice/ask', {
          conversationId: activeConversationId,
          transcript: clean,
          inputMode: mode,
        });

        setActiveConversationId(res.data.conversation.id);
        setMessages((prev) => [...prev, res.data.userMessage, res.data.assistantMessage]);
        setSnapshot(res.data.contextSnapshot);
        if (res.data.assistantMessage.modelUsed) {
          setActiveModel(res.data.assistantMessage.modelUsed);
        }

        const convListRes = await api.get<{ conversations: VoiceConversationSummary[] }>(
          '/voice/conversations'
        );
        setConversations(convListRes.data.conversations || []);

        if (autoSpeak && ttsSupported) {
          speakText(res.data.assistantMessage.content);
        } else {
          setVoiceState('IDLE');
        }
      } catch (err) {
        setVoiceState('IDLE');
        showToast(getApiErrorMessage(err, 'Voice assistant request failed'), 'error');
      }
    },
    [activeConversationId, autoSpeak, ttsSupported, speakText, stopSpeaking, showToast]
  );

  const toggleListening = async () => {
    if (voiceState === 'LISTENING') {
      recognitionRef.current?.stop();
      setVoiceState('IDLE');
      return;
    }

    if (!speechSupported) {
      setMicPermissionMsg(
        'Browser speech recognition is unavailable here. Use the text input below to chat with CareerTrack AI.'
      );
      return;
    }

    stopSpeaking();
    setMicPermissionMsg(null);

    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
      }
    } catch {
      setMicPermissionMsg(
        'Microphone permission denied. Allow microphone access in your browser or use the text fallback below.'
      );
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    const rec = new SpeechRec();
    rec.continuous = false;
    rec.interimResults = true;
    rec.lang = 'en-US';

    let finalSpoken = '';
    rec.onresult = (event) => {
      let text = '';
      for (let i = 0; i < event.results.length; i++) {
        text += event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalSpoken = text.trim();
        }
      }
      setInterimTranscript(text);
    };

    rec.onerror = (event) => {
      if (event.error === 'not-allowed') {
        setMicPermissionMsg('Microphone permission was blocked. Use text fallback below.');
      } else if (event.error !== 'aborted') {
        setMicPermissionMsg(`Voice capture notice (${event.error}). You can try again or type below.`);
      }
      setVoiceState('IDLE');
    };

    rec.onend = () => {
      if (finalSpoken.trim()) {
        void sendQuestion(finalSpoken.trim(), 'VOICE');
      } else {
        setVoiceState((s) => (s === 'LISTENING' ? 'IDLE' : s));
      }
    };

    recognitionRef.current = rec;
    setVoiceState('LISTENING');
    rec.start();
  };

  const handleConfirmAction = async (messageId: string, decision: 'CONFIRM' | 'DISMISS') => {
    try {
      const res = await api.post<{ message: VoiceMessageItem }>('/voice/actions/confirm', {
        messageId,
        decision,
      });
      setMessages((prev) => prev.map((m) => (m.id === messageId ? res.data.message : m)));
      showToast(
        decision === 'CONFIRM'
          ? 'Draft action confirmed and saved to your workspace!'
          : 'Suggested action dismissed.',
        'success'
      );
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to process suggested action'), 'error');
    }
  };

  const handleOpenConversation = async (id: string) => {
    try {
      const res = await api.get<{ conversation: { id: string; messages: VoiceMessageItem[] } }>(
        `/voice/conversations/${id}`
      );
      setActiveConversationId(res.data.conversation.id);
      setMessages(res.data.conversation.messages || []);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to load conversation'), 'error');
    }
  };

  const handleDeleteConversation = async (id: string) => {
    try {
      await api.delete(`/voice/conversations/${id}`);
      const remaining = conversations.filter((c) => c.id !== id);
      setConversations(remaining);
      if (activeConversationId === id) {
        setActiveConversationId(undefined);
        setMessages([]);
      }
      showToast('Voice conversation deleted', 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Delete failed'), 'error');
    }
  };

  const handleClearAllHistory = async () => {
    try {
      await api.delete('/voice/conversations');
      setConversations([]);
      setActiveConversationId(undefined);
      setMessages([]);
      showToast('All voice conversation history cleared', 'success');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'Failed to clear history'), 'error');
    }
  };

  if (loading) return <DashboardSkeleton />;

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-purple-500/10 border border-purple-500/25 px-3 py-1 text-xs font-semibold text-purple-300 mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            Gemini Powered ({configured ? activeModel || 'Ready' : 'Not Configured'})
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white">
            AI Voice Assistant
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Converse naturally about applications, internship eligibility, interviews, assessments, and resume prep using your live database records.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveConversationId(undefined);
              setMessages([]);
              stopSpeaking();
            }}
            className="btn-secondary"
          >
            <MessageSquarePlus className="w-4 h-4" />
            New Session
          </button>
          <button
            type="button"
            onClick={() => setAutoSpeak((v) => !v)}
            className="btn-secondary"
            aria-label="Toggle voice playback"
          >
            {autoSpeak ? <Volume2 className="w-4 h-4 text-cyan-400" /> : <VolumeX className="w-4 h-4" />}
            {autoSpeak ? 'Voice Reply On' : 'Muted'}
          </button>
          {conversations.length > 0 && (
            <button type="button" onClick={handleClearAllHistory} className="btn-secondary text-rose-400">
              <Trash2 className="w-4 h-4" />
              Clear History
            </button>
          )}
        </div>
      </div>

      {/* Live DB Grounding Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: 'Applications', value: snapshot.totalApplications },
          { label: 'Awaiting Reply', value: snapshot.awaitingResponseCount },
          { label: 'Upcoming Interviews', value: snapshot.upcomingInterviewsCount },
          { label: 'Pending Assessments', value: snapshot.pendingAssessmentsCount },
          { label: 'Eligibility Checks', value: snapshot.eligibilityChecksCount },
        ].map((stat) => (
          <div key={stat.label} className="card-surface px-4 py-3">
            <p className="text-[11px] text-slate-400">{stat.label}</p>
            <p className="text-xl font-display font-bold text-white mt-0.5">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Main Voice Studio + Transcript */}
        <div className="xl:col-span-8 space-y-5">
          {/* Futuristic Voice Orb & Waveform */}
          <div className="card-surface p-6 relative overflow-hidden">
            <div className="flex flex-col items-center text-center space-y-5">
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${
                    voiceState === 'LISTENING'
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : voiceState === 'PROCESSING'
                        ? 'bg-purple-500/15 border-purple-500/40 text-purple-300'
                        : voiceState === 'SPEAKING'
                          ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                          : 'bg-slate-800/80 border-slate-700 text-slate-300'
                  }`}
                >
                  {voiceState === 'LISTENING'
                    ? 'Listening to Microphone...'
                    : voiceState === 'PROCESSING'
                      ? 'Querying CareerTrack & Gemini...'
                      : voiceState === 'SPEAKING'
                        ? 'Speaking Response...'
                        : 'Ready for Voice or Text'}
                </span>
              </div>

              {/* Animated Waveform */}
              <div className="h-16 flex items-center justify-center gap-1.5" aria-hidden="true">
                {WAVE_BARS.map((baseHeight, idx) => {
                  const active = voiceState === 'LISTENING' || voiceState === 'SPEAKING';
                  const processing = voiceState === 'PROCESSING';
                  return (
                    <motion.span
                      key={idx}
                      className={`w-1.5 rounded-full ${
                        voiceState === 'LISTENING'
                          ? 'bg-gradient-to-t from-emerald-500 to-cyan-400'
                          : voiceState === 'SPEAKING'
                            ? 'bg-gradient-to-t from-purple-500 to-cyan-400'
                            : processing
                              ? 'bg-purple-400/80'
                              : 'bg-slate-700'
                      }`}
                      animate={{
                        height: active
                          ? [12, baseHeight, 16, Math.max(14, baseHeight * 0.75)]
                          : processing
                            ? [14, 30, 14]
                            : 10,
                      }}
                      transition={{
                        duration: active ? 0.65 : 1.1,
                        repeat: active || processing ? Infinity : 0,
                        delay: idx * 0.05,
                        ease: 'easeInOut',
                      }}
                    />
                  );
                })}
              </div>

              {/* Primary Mic + Stop Speaking Controls */}
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={toggleListening}
                  disabled={voiceState === 'PROCESSING'}
                  aria-label={voiceState === 'LISTENING' ? 'Stop listening' : 'Start microphone'}
                  className={`w-16 h-16 rounded-full flex items-center justify-center transition-all shadow-lg ${
                    voiceState === 'LISTENING'
                      ? 'bg-rose-500 hover:bg-rose-600 text-white animate-pulse'
                      : 'bg-gradient-to-br from-purple-600 via-indigo-600 to-cyan-500 hover:scale-105 text-white shadow-glow-purple'
                  }`}
                >
                  {voiceState === 'LISTENING' ? <MicOff className="w-7 h-7" /> : <Mic className="w-7 h-7" />}
                </button>

                {voiceState === 'SPEAKING' && (
                  <button
                    type="button"
                    onClick={stopSpeaking}
                    className="btn-secondary text-rose-400 border-rose-500/30"
                  >
                    <Square className="w-4 h-4 fill-current" />
                    Stop Speaking
                  </button>
                )}
              </div>

              {interimTranscript && (
                <p className="text-xs italic text-cyan-300">“{interimTranscript}”</p>
              )}

              {(!speechSupported || micPermissionMsg) && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-2 text-xs text-amber-200 max-w-xl">
                  {micPermissionMsg ||
                    'Web Speech API microphone capture is unavailable in this browser context. Text conversation fallback is ready below.'}
                </div>
              )}

              {/* Quick Voice Prompts */}
              <div className="flex flex-wrap justify-center gap-1.5 pt-2">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={voiceState === 'PROCESSING'}
                    onClick={() => void sendQuestion(q, 'TEXT')}
                    className="rounded-full border border-slate-700/80 bg-obsidian-950/60 hover:border-purple-500/50 hover:text-cyan-300 px-3 py-1 text-[11px] text-slate-300 transition"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Conversation Transcript */}
          <div className="card-surface p-5 flex flex-col h-[420px]">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-3">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Bot className="w-4 h-4 text-cyan-400" />
                Voice & Text Transcript
              </h2>
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                Confirmations required before saving actions
              </span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 px-6">
                  <Sparkles className="w-8 h-8 text-purple-400 mb-2" />
                  <p className="text-sm font-medium text-slate-200">
                    Ask CareerTrack AI by Voice or Text
                  </p>
                  <p className="text-xs text-slate-400 mt-1 max-w-md">
                    Try asking about submitted applications, open campus placement drives, upcoming interviews, pending assessments, or interview prep.
                  </p>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.role === 'USER' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                        msg.role === 'USER'
                          ? 'bg-gradient-to-r from-purple-600 to-blue-600 text-white'
                          : 'bg-obsidian-950/80 border border-slate-800 text-slate-100'
                      }`}
                    >
                      <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                      <div className="flex flex-wrap items-center gap-2 mt-2 text-[10px] opacity-75">
                        <span>{new Date(msg.createdAt).toLocaleTimeString()}</span>
                        <span>· {msg.inputMode}</span>
                        {msg.modelUsed && <span>· {msg.modelUsed}</span>}
                        {msg.role === 'ASSISTANT' && ttsSupported && (
                          <button
                            type="button"
                            onClick={() => speakText(msg.content)}
                            className="underline hover:text-cyan-300"
                          >
                            Speak
                          </button>
                        )}
                      </div>

                      {msg.suggestedAction && (
                        <div className="mt-3 rounded-xl bg-purple-500/10 border border-purple-500/30 p-3 space-y-2">
                          <p className="text-xs font-semibold text-purple-200">
                            Suggested Draft Action: {msg.suggestedAction.label}
                          </p>
                          <p className="text-xs text-slate-300">{msg.suggestedAction.summary}</p>
                          {msg.suggestedAction.status === 'PENDING_CONFIRMATION' ? (
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => handleConfirmAction(msg.id, 'CONFIRM')}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1 text-xs font-semibold text-white"
                              >
                                <Check className="w-3.5 h-3.5" /> Confirm & Save
                              </button>
                              <button
                                type="button"
                                onClick={() => handleConfirmAction(msg.id, 'DISMISS')}
                                className="inline-flex items-center gap-1 rounded-lg bg-slate-700 hover:bg-slate-600 px-3 py-1 text-xs font-semibold text-slate-200"
                              >
                                <X className="w-3.5 h-3.5" /> Dismiss
                              </button>
                            </div>
                          ) : (
                            <span className="inline-block text-[11px] font-semibold text-cyan-300">
                              Status: {msg.suggestedAction.status}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Text Fallback Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendQuestion(textInput, 'TEXT');
              }}
              className="pt-3 border-t border-slate-800 flex gap-2 mt-2"
            >
              <input
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Type a question or follow-up (text fallback)..."
                disabled={voiceState === 'PROCESSING'}
                className="input-field flex-1"
              />
              <button
                type="submit"
                disabled={voiceState === 'PROCESSING' || !textInput.trim()}
                className="btn-primary shrink-0"
                aria-label="Send voice assistant prompt"
              >
                <Send className="w-4 h-4" />
                Ask
              </button>
            </form>
          </div>
        </div>

        {/* Saved Conversation History Sidebar */}
        <div className="xl:col-span-4 card-surface p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <History className="w-4 h-4 text-purple-400" />
              Saved Voice Sessions ({conversations.length})
            </h2>
          </div>

          {conversations.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              Your voice and text conversations are automatically saved here per user account.
            </p>
          ) : (
            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {conversations.map((conv) => (
                <div
                  key={conv.id}
                  className={`rounded-xl border p-3 transition flex items-start justify-between gap-2 ${
                    activeConversationId === conv.id
                      ? 'bg-purple-500/15 border-purple-500/40'
                      : 'bg-obsidian-950/60 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleOpenConversation(conv.id)}
                    className="text-left flex-1 min-w-0"
                  >
                    <p className="text-xs font-semibold text-white truncate">{conv.title}</p>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                      {conv.messages?.[0]?.content || 'Open transcript'}
                    </p>
                    <p className="text-[10px] text-slate-500 mt-1">
                      {new Date(conv.updatedAt).toLocaleString()} · {conv._count?.messages ?? 0} msgs
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteConversation(conv.id)}
                    className="text-rose-400 p-1 hover:bg-rose-500/10 rounded-lg shrink-0"
                    aria-label="Delete session"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
