'use client';

import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft, BookOpen, Camera, ClipboardList, Globe, Lightbulb, Loader2, Lock, MessageSquare,
  Mic, PenSquare, Phone, PhoneOff, Play, RotateCcw, Send, StickyNote, Video, Volume2, VolumeX, X,
} from 'lucide-react';
import type { LiveVoiceSessionProps } from '@/components/live-voice-session';
import { LEVEL_GROUPS, levelsInGroup, resolveLevel, levelLabel } from '@/lib/levels';
import { MathMarkdown } from '@/components/math-markdown';
import { ProblemCard, QuizCard } from '@/components/teacher-board';
import { useAuthSTORE } from '@/hooks/use-auth';
import { usePricing } from '@/hooks/use-pricing';
import './teacher-conversation.css';
import { authedFetch } from '@/lib/authed-fetch';
import { auth } from '@/lib/firebase';
import type { AiTeacher } from '@/lib/ai-teachers';
import { portraitAlt } from '@/lib/teacher-portrait';
import { coachingForTeacher } from '@/lib/essays/coaching';
import { addOn, hasAddOn, permissionsFor } from '@/lib/entitlements';
import { applyAppLanguage } from '@/lib/i18n/apply';
import { hashFields } from '@/lib/i18n/content-translation';
import { useContentTranslation } from '@/hooks/use-content-translation';
import { LANGUAGES, RECOGNITION_LANG, readLanguage, textDirection } from '@/lib/languages';
import { tutorModeFor } from '@/lib/learner-level';
import { formatMoney, quoteAddon } from '@/lib/pricing';
import type { Speaker } from '@/lib/speech';
import { correctIndex } from '@/lib/quiz-answer';
import { optionIndex } from '@/lib/quiz';
import {
  extractBoardItems, TEACHER_QUICK_PROMPTS, transcriptText,
  type BoardItem, type ChatMessage, type ProblemItem, type QuizItem,
} from '@/lib/teacher-chat';

type Variant = 'session' | 'studio' | 'dock';
type Tab = 'chat' | 'board' | 'notes' | 'transcript';
type ReplyMode = 'text' | 'voice';

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: { resultIndex: number; results: { length: number; [index: number]: { isFinal: boolean; 0: { transcript: string } } } }) => void) | null;
  onend: (() => void) | null;
}

function browserRecognition(): SpeechRecognitionLike | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return Ctor ? new Ctor() : null;
}

async function fileToDataUrl(file: Blob): Promise<string> {
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read that file.'));
    reader.readAsDataURL(file);
  });
}

export function TeacherConversation(props: Parameters<typeof TeacherSession>[0]) {
  const uid = useAuthSTORE(state => state.user?.uid);
  return <TeacherSession key={JSON.stringify([uid, props.teacher.id])} {...props} />;
}

function TeacherSession({
  teacher,
  variant = 'session',
  lessonContext,
  tutorMode,
  onClose,
}: {
  teacher: AiTeacher;
  variant?: Variant;
  lessonContext?: string;
  tutorMode?: string;
  onClose?: () => void;
}) {
  const router = useRouter();
  const { user, profile, loading } = useAuthSTORE();
  const liveUnlocked = hasAddOn(permissionsFor(profile), 'et_ai_live');
  const liveAddon = addOn('et_ai_live');
  const { config, currency } = usePricing();
  const liveQuote = quoteAddon(config, 'et_ai_live', currency);
  const requireAuth = variant !== 'dock';
  const backHref = variant === 'studio' ? '/dashboard/studio/teachers' : '/ai-teachers';

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [board, setBoard] = useState<BoardItem[]>([]);
  const [tab, setTab] = useState<Tab>('chat');
  const [input, setInput] = useState('');
  const [pendingImage, setPendingImage] = useState('');
  const [thinking, setThinking] = useState(false);
  const [streamingText, setStreamingText] = useState<string | null>(null);
  const [replyMode, setReplyMode] = useState<ReplyMode>('text');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [autoPlay, setAutoPlay] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const [liveVoice, setLiveVoice] = useState(false);
  const [LiveSession, setLiveSession] = useState<ComponentType<LiveVoiceSessionProps> | null>(null);
  const [videoOn, setVideoOn] = useState(false);
  const [livePrompt, setLivePrompt] = useState(false);
  const [recording, setRecording] = useState(false);
  const [noteStatus, setNoteStatus] = useState('');
  const [lang, setLang] = useState('en');
  const [langOpen, setLangOpen] = useState(false);
  const [notes, setNotes] = useState('');
  const [score, setScore] = useState({ right: 0, total: 0 });
  const [unseenBoard, setUnseenBoard] = useState(0);
  const [notices, setNotices] = useState<string[]>([]);
  const [skill, setSkill] = useState('');
  const [skillsOpen, setSkillsOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [level, setLevel] = useState('');
  const [modeChoice, setModeChoice] = useState('');
  const { resolvedTheme } = useTheme();

  const endRef = useRef<HTMLDivElement>(null);
  const speakerRef = useRef<Speaker | null>(null);
  const liveRequest = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false);
  const langRef = useRef(lang);
  const tabRef = useRef(tab);
  const speakRef = useRef(false);
  const messagesRef = useRef<ChatMessage[]>([]);
  const idCounter = useRef(0);
  const boardBadge = useRef(0);
  const noteChain = useRef(Promise.resolve());
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const micSession = useRef(0);
  const requestingMic = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const transcriptKey = 'ps-session-' + JSON.stringify([user?.uid, teacher.id]);
  const notesKey = 'ps-notes-' + JSON.stringify([user?.uid, teacher.id]);
  const [historyReady, setHistoryReady] = useState(false);
  const mode = tutorMode || tutorModeFor(profile?.level);

  useEffect(() => { langRef.current = lang; }, [lang]);
  useEffect(() => { tabRef.current = tab; }, [tab]);
  useEffect(() => { speakRef.current = replyMode === 'voice' && autoPlay; }, [replyMode, autoPlay]);
  useEffect(() => { messagesRef.current = messages; }, [messages]);
  useEffect(() => {
    speakerRef.current?.setOptions({ voice: teacher.voice, style: teacher.voiceStyle, lang: RECOGNITION_LANG[lang] ?? 'en-GB' });
  }, [teacher.voice, teacher.voiceStyle, lang]);

  useEffect(() => {
    if (requireAuth && !loading && !user) {
      const next = variant === 'studio' ? `/dashboard/studio/teachers/${teacher.id}` : `/ai-teachers/${teacher.id}/session`;
      router.replace(`/login?next=${encodeURIComponent(next)}`);
    }
  }, [loading, requireAuth, router, teacher.id, user, variant]);

  useEffect(() => {
    setLang(readLanguage());
    const savedReply = localStorage.getItem('poket-teacher-reply');
    if (savedReply === 'voice' || savedReply === 'text') setReplyMode(savedReply);
    const savedPlay = localStorage.getItem('poket-teacher-autoplay');
    if (savedPlay === '0') setAutoPlay(false);
    try {
      if (!user?.uid) return;
      const savedNotes = localStorage.getItem(notesKey);
      if (savedNotes) setNotes(savedNotes);
      const saved = JSON.parse(localStorage.getItem(transcriptKey) ?? 'null') as { messages?: ChatMessage[]; board?: BoardItem[] } | null;
      if (saved?.messages?.length) {
        setMessages(saved.messages);
        if (Array.isArray(saved.board)) {
          setBoard(saved.board);
          idCounter.current = saved.board.reduce((max, item) => Math.max(max, item.id), 0);
        }
      }
    } catch { /* start fresh */ }
    setHistoryReady(true);
    const onLang = () => setLang(readLanguage());
    window.addEventListener('pocket-school-lang-change', onLang);
    return () => window.removeEventListener('pocket-school-lang-change', onLang);
  }, [teacher.id, transcriptKey, notesKey, user?.uid]);

  useEffect(() => {
    fetch('/api/ai/capabilities').then(res => res.json()).then(data => {
      if (Array.isArray(data.notices)) setNotices(data.notices.filter((note: unknown) => typeof note === 'string'));
    }).catch(() => { /* the chat still explains a failed reply */ });
  }, []);

  useEffect(() => {
    setRecording(false);
    setNoteStatus('');
    return () => {
      micSession.current++;
      requestingMic.current = false;
      recognitionRef.current?.stop();
      recognitionRef.current = null;
      abortRef.current?.abort();
      speakerRef.current?.stop();
      const recorder = recorderRef.current;
      recorderRef.current = null;
      if (recorder) recorder.onstop = null;
      if (recorder && recorder.state !== 'inactive') recorder.stop();
      recorder?.stream.getTracks().forEach(track => track.stop());
    };
  }, [transcriptKey]);

  useEffect(() => { if (messages.length || thinking) endRef.current?.scrollIntoView({ block: 'end' }); }, [messages, thinking, streamingText]);
  useEffect(() => {
    if (!historyReady || !messages.length) return;
    try { localStorage.setItem(transcriptKey, JSON.stringify({ messages: messages.slice(-60), board: board.slice(-30) })); } catch { /* full */ }
  }, [board, messages, transcriptKey, historyReady]);
  useEffect(() => {
    if (!historyReady) return;
    try { localStorage.setItem(notesKey, notes); } catch { /* unavailable on private devices */ }
  }, [historyReady, notes, notesKey]);

  const nextId = () => ++idCounter.current;

  const ensureSpeaker = useCallback(async () => {
    const { Speaker: SpeakerCtor } = await import('@/lib/speech');
    if (!speakerRef.current) {
      speakerRef.current = new SpeakerCtor({
        request: authedFetch,
        serverFirst: true,
        onSpeakingChange: setSpeaking,
        onUnavailable: () => setNoteStatus('Teacher audio is unavailable. Press Play on the reply to try again.'),
      });
    }
    setNoteStatus('');
    speakerRef.current.setOptions({
      voice: teacher.voice,
      style: teacher.voiceStyle,
      lang: RECOGNITION_LANG[langRef.current] ?? 'en-GB',
    });
    return speakerRef.current;
  }, [teacher.voice, teacher.voiceStyle]);

  const ask = useCallback(async (
    text: string,
    history: ChatMessage[],
    opts: { say?: (sentence: string) => void; signal?: AbortSignal; image?: string } = {},
  ): Promise<string> => {
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    opts.signal?.addEventListener('abort', () => ctrl.abort(), {once:true});
    busyRef.current = true;
    setThinking(true);
    setStreamingText('');
    const ownVoice = !opts.say && speakRef.current;
    let sentences: { push: (delta: string) => void; flush: () => void } | null = null;
    if (ownVoice || opts.say) {
      const { SentenceStream } = await import('@/lib/speech');
      const speaker = ownVoice ? await ensureSpeaker() : null;
      const turn = speaker ? speaker.begin() : -1;
      const say = opts.say ?? (speaker ? (sentence: string) => speaker.enqueue(sentence, turn) : null);
      sentences = say ? new SentenceStream(say) : null;
    }
    if (abortRef.current !== ctrl) return '';
    let full = '';
    try {
      const token = await auth.currentUser?.getIdToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch('/api/ai/tutor', {
        method: 'POST',
        headers,
        signal: ctrl.signal,
        body: JSON.stringify({
          message: text,
          image: opts.image,
          mode,
          persona: `${teacher.name}, ${teacher.title}. You teach for Poket School. Call yourself ${teacher.name}.`,
          lessonContext: lessonContext || `Subjects: ${teacher.subjects.join(', ')}`,
          language: langRef.current,
          workboard: variant !== 'dock',
          stream: true,
          coaching: coachingForTeacher(teacher.id) ?? undefined,
          history: history.map(item => ({ role: item.role, text: item.text })),
        }),
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({} as { error?: string }));
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      const contentType = res.headers.get('content-type') ?? '';
      if (contentType.includes('application/json')) {
        const data = await res.json().catch(() => ({} as { error?: string }));
        throw new Error(data.error || 'ET AI could not reply.');
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const delta = decoder.decode(value, { stream: true });
        full += delta;
        sentences?.push(delta);
        setStreamingText(full.replace(/```(QUIZ|PROBLEM)[\s\S]*?(```|$)/g, '\nAdding that to your board.\n'));
      }
      sentences?.flush();
      const { prose, items } = extractBoardItems(full, nextId);
      if (items.length) {
        setBoard(prev => [...prev, ...items]);
        if (tabRef.current !== 'board') {
          boardBadge.current += items.length;
          setUnseenBoard(boardBadge.current);
        }
      }
      const finalText = prose || (items.length ? 'I put something on your board.' : '…');
      setMessages(prev => [...prev, { role: 'model', text: finalText }]);
      return prose || finalText;
    } catch (error) {
      if (abortRef.current !== ctrl) return '';
      const name = error instanceof Error ? error.name : '';
      if (name === 'AbortError') {
        const { prose } = extractBoardItems(full, nextId);
        if (prose.trim()) setMessages(prev => [...prev, { role: 'model', text: `${prose.trim()} …` }]);
        return prose;
      }
      const message = error instanceof Error ? error.message : 'connection error';
      const shown = `Sorry — ${message}`;
      setMessages(prev => [...prev, { role: 'model', text: shown }]);
      return shown;
    } finally {
      if (abortRef.current === ctrl) {
        abortRef.current = null;
        busyRef.current = false;
        setThinking(false);
        setStreamingText(null);
      }
    }
  }, [ensureSpeaker, lessonContext, mode, teacher.id, teacher.name, teacher.subjects, teacher.title, variant]);

  const askRef = useRef(ask);
  askRef.current = ask;

  const askByVoice = useCallback(async (spoken: string, say: (sentence: string) => void, signal: AbortSignal) => {
    const next = [...messagesRef.current, { role: 'user' as const, text: spoken, voice: true }];
    setMessages(next);
    messagesRef.current = next;
    return askRef.current(`${spoken}\n\n(Reply conversationally in 2-4 sentences — this is spoken aloud.)`, next, { say, signal });
  }, []);

  const send = useCallback((text?: string, extra?: { voice?: boolean; image?: string }) => {
    const value = (text ?? input).trim();
    const image = extra?.image ?? pendingImage;
    if ((!value && !image) || busyRef.current) return;
    const context = [
      skill ? `Skill: ${skill}` : '',
      subject ? `Subject: ${subject}` : '',
      level ? `Level: ${level}` : '',
      modeChoice ? `Mode: ${modeChoice}` : '',
    ].filter(Boolean).join('. ');
    const next = [...messagesRef.current, { role: 'user' as const, text: value || 'Please look at this photo.', image: image || undefined, voice: extra?.voice }];
    setMessages(next);
    messagesRef.current = next;
    setInput('');
    setPendingImage('');
    setTab('chat');
    const asked = value || 'Please look at this photo and help me with it.';
    void askRef.current(context ? `${asked}\n\n${context}` : asked, next, { image: image || undefined });
  }, [input, level, modeChoice, pendingImage, skill, subject]);
  const sendRef = useRef(send);
  sendRef.current = send;

  const newSession = () => {
    abortRef.current?.abort();
    speakerRef.current?.stop();
    try { localStorage.removeItem(transcriptKey); } catch { /* noop */ }
    setMessages([]);
    setBoard([]);
    setScore({ right: 0, total: 0 });
    messagesRef.current = [];
    idCounter.current = 0;
    abortRef.current = null;
    busyRef.current = false;
    boardBadge.current = 0;
    setUnseenBoard(0);
    setInput('');
    setPendingImage('');
    setThinking(false);
    setStreamingText(null);
    setTab('chat');
    setNoteStatus('');
  };

  const answerQuiz = (id: number, choice: string) => {
    setBoard(prev => prev.map(item => (item.kind === 'quiz' && item.id === id && !item.chosen ? { ...item, chosen: choice } : item)));
    const item = board.find(entry => entry.id === id) as QuizItem | undefined;
    if (!item || item.chosen) return;
    const selected = optionIndex(choice, item.options.length);
    const answerIdx = correctIndex(item.options, item.answer);
    const correct = selected >= 0 ? selected === answerIdx : item.options.indexOf(choice) === answerIdx;
    setScore(current => ({ right: current.right + (correct ? 1 : 0), total: current.total + 1 }));
    if (!correct && !busyRef.current) {
      const chosenWords = selected >= 0 ? (item.options[selected] ?? choice) : choice;
      const answerWords = answerIdx >= 0 ? (item.options[answerIdx] ?? item.answer) : item.answer;
      sendRef.current(`On the quiz "${item.question}" I chose "${chosenWords}" but the correct answer was "${answerWords}". Briefly explain why my choice is wrong.`);
    }
  };

  const checkProblem = (id: number, answer: string) => {
    const item = board.find(entry => entry.id === id) as ProblemItem | undefined;
    if (!item || !answer.trim() || busyRef.current) return;
    setBoard(prev => prev.map(entry => entry.id === id ? { ...entry, submitted: true } : entry));
    sendRef.current(`Please check my answer.\nProblem: "${item.prompt}"\nMy answer: "${answer}"\nMark it and show the step I should revisit.`);
  };

  const playReply = (text: string) => {
    void (async () => {
      const speaker = await ensureSpeaker();
      const { SentenceStream } = await import('@/lib/speech');
      const turn = speaker.begin();
      const sentences = new SentenceStream(sentence => speaker.enqueue(sentence, turn));
      sentences.push(text);
      sentences.flush();
    })();
  };

  const stopRecording = () => {
    recognitionRef.current?.stop();
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    setRecording(false);
  };

  const startRecording = async () => {
    if (recording) {
      stopRecording();
      return;
    }
    if (requestingMic.current) return;
    requestingMic.current = true;
    const session = micSession.current;
    let pending: MediaStream | undefined;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      pending = stream;
      if (session !== micSession.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      let browserTranscript = '';
      const recognition = browserRecognition();
      if (recognition) {
        recognition.lang = RECOGNITION_LANG[langRef.current] ?? 'en-GB';
        recognition.continuous = true;
        recognition.interimResults = false;
        recognition.onresult = (event) => {
          for (let index = event.resultIndex; index < event.results.length; index += 1) {
            if (event.results[index].isFinal) browserTranscript += ` ${event.results[index][0].transcript}`;
          }
        };
        recognition.onend = null;
        try { recognition.start(); } catch { /* the server transcript can still run */ }
        recognitionRef.current = recognition;
      }
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = () => {
        stream.getTracks().forEach(track => track.stop());
        if (session !== micSession.current) return;
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        const heard = browserTranscript.trim();
        noteChain.current = noteChain.current.then(() => transcribeNote(blob, heard, session)).catch(() => undefined);
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setNoteStatus(recognition ? 'Recording. Stop to send, then you can record another.' : 'Recording. This browser cannot draft a transcript, so the speech key will be used.');
    } catch {
      pending?.getTracks().forEach(track => track.stop());
      if (session !== micSession.current) return;
      recognitionRef.current?.stop();
      recorderRef.current = null;
      setNoteStatus('Microphone access was blocked. Allow it to send a voice note, or type instead.');
    } finally {
      if (session === micSession.current) requestingMic.current = false;
    }
  };

  const transcribeNote = async (blob: Blob, heard: string, session: number) => {
    if (session !== micSession.current) return;
    setNoteStatus('Transcribing your voice note…');
    let transcript = '';
    let reason = '';
    try {
      const dataUrl = await fileToDataUrl(blob);
      const audio = dataUrl.split(',')[1] ?? '';
      const token = await auth.currentUser?.getIdToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      if (session !== micSession.current) return;
      const res = await fetch('/api/ai/transcribe', {
        method: 'POST',
        headers,
        body: JSON.stringify({ audio, mime: blob.type || 'audio/webm', language: langRef.current }),
      });
      const data = await res.json().catch(() => ({} as { transcript?: string; fallback?: boolean; reason?: string; error?: string }));
      if (typeof data.transcript === 'string' && data.transcript.trim()) transcript = data.transcript.trim();
      else if (heard) transcript = heard;
      reason = data.reason || data.error || '';
    } catch {
      if (heard) transcript = heard;
      else reason = 'That voice note could not be transcribed.';
    }
    if (session !== micSession.current) return;
    if (!transcript) {
      setNoteStatus(reason || 'That voice note could not be transcribed. Type it instead.');
      return;
    }
    setNoteStatus('');
    sendRef.current(transcript, { voice: true, image: '' });
  };

  const onPhoto = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setNoteStatus('Choose a photo.');
      return;
    }
    if (file.size > 1_500_000) {
      setNoteStatus('That photo is too large. Use one under 1.5 MB.');
      return;
    }
    void fileToDataUrl(file).then(setPendingImage);
  };

  const openLive = (withCamera: boolean) => {
    if (!liveUnlocked) {
      setLivePrompt(true);
      return;
    }
    abortRef.current?.abort();
    speakerRef.current?.stop();
    const request = ++liveRequest.current;
    void import('@/components/live-voice-session').then((mod) => {
      if (liveRequest.current !== request) return;
      setLiveSession(() => mod.LiveVoiceSession);
      setVideoOn(withCamera);
      setLiveVoice(true);
    });
  };

  const downloadTranscript = () => {
    const blob = new Blob([transcriptText(teacher.name, messages)], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${teacher.id}-transcript.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (!teacher) return null;
  if (requireAuth && (loading || !user)) {
    return (
      <div className="h-full min-h-[240px] grid place-items-center bg-card text-foreground">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  const accent = '#0a64b0';
  const lightChat = variant !== 'dock' && resolvedTheme === 'light';
  const frame = 'relative h-full min-h-0';
  const quickIcons = {
    quiz: <ClipboardList className="w-3.5 h-3.5" />,
    problem: <PenSquare className="w-3.5 h-3.5" />,
    simpler: <Lightbulb className="w-3.5 h-3.5" />,
    topic: <BookOpen className="w-3.5 h-3.5" />,
  };

  return (
    <div className={`${frame} overflow-hidden flex flex-col bg-card text-foreground`} data-teacher-chat={variant} data-teacher-theme={lightChat ? 'light' : 'dark'} dir={textDirection(lang)}>
      <AnimatePresence>
        {livePrompt && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 z-50 bg-black/70 grid place-items-center p-4" onClick={() => setLivePrompt(false)}>
            <div onClick={event => event.stopPropagation()} className="bg-popover border border-border rounded-3xl p-7 max-w-sm w-full text-center">
              <Phone className="w-6 h-6 mx-auto mb-3" />
              <h3 className="font-semibold text-lg">{liveAddon?.name ?? 'ET AI Live'}</h3>
              <p className="text-muted-foreground text-sm mt-2">{liveAddon?.blurb ?? 'Live voice and video with your teacher are part of ET AI Live.'}</p>
              <p className="text-2xl font-semibold mt-4">{liveQuote ? formatMoney(liveQuote.amount, liveQuote.currency) : ''}<span className="text-sm font-medium text-muted-foreground">/month</span></p>
              <p className="text-muted-foreground text-[11px] mt-1">Text, voice notes, and photos stay available. Live voice and video need ET AI Live.</p>
              <Link href="/pricing#addons" className="mt-5 block w-full h-11 rounded-full font-semibold text-white grid place-items-center" style={{ background: accent }}>See ET AI Live</Link>
              <button type="button" onClick={() => setLivePrompt(false)} className="mt-3 text-muted-foreground text-xs font-semibold">Keep chatting</button>
            </div>
          </motion.div>
        )}
        {liveVoice && LiveSession && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 z-40">
            <LiveSession teacher={teacher} lang={lang} camera={videoOn} onAsk={askByVoice} request={authedFetch} lesson={lessonContext}
              onTranscript={(student,reply) => {
                const next = [...messagesRef.current];
                if (student) next.push({role:'user',text:student,voice:true});
                if (reply) next.push({role:'model',text:reply});
                messagesRef.current = next;
                setMessages(next);
              }} onClose={() => { liveRequest.current += 1; setLiveVoice(false); setVideoOn(false); }} />
          </motion.div>
        )}
      </AnimatePresence>

      <header className="teacher-chat-bar min-h-12 px-2 py-1 flex flex-wrap items-center justify-between gap-1 border-b border-border shrink-0 bg-card">
        {variant === 'dock' ? <span className="text-sm font-semibold">{teacher.name}</span> : (
          <Link aria-label="Back to AI Teachers" href={backHref} className="min-h-11 px-2 inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring rounded-full">
            <Image src={teacher.avatarUrl} alt={portraitAlt(teacher.name)} width={32} height={32} className="h-8 w-8 rounded-full object-cover" />
            <ArrowLeft className="w-4 h-4" /><span className="hidden sm:inline">AI Teachers</span>
          </Link>
        )}
        <span className="text-[12px] font-medium truncate max-w-[40vw]">{teacher.name}</span>
        <div className="flex items-center gap-1 flex-wrap justify-end">
          <div className="relative">
            <button type="button" onClick={() => setLangOpen(open => !open)} className="text-foreground/80 min-w-11 min-h-11 grid place-items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring" aria-label="Content language" aria-expanded={langOpen} aria-haspopup="listbox"><Globe className="w-4 h-4" /></button>
            {langOpen && (
              <div role="listbox" aria-label="Languages" className="absolute top-full right-0 mt-1 w-52 max-h-64 overflow-y-auto rounded-xl bg-popover border border-border py-1 z-40">
                {LANGUAGES.map(language => (
                  <button key={language.code} type="button" role="option" aria-selected={language.code === lang} onClick={() => { applyAppLanguage(language.code, { explicit: true }); setLang(language.code); setLangOpen(false); }}
                    className={`w-full text-start min-h-11 px-3 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring ${language.code === lang ? 'bg-muted' : 'text-foreground/80'}`}>
                    {language.flag} {language.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button type="button" onClick={() => openLive(false)} className="min-h-11 min-w-11 text-xs font-semibold px-2 rounded-full text-white inline-flex items-center justify-center gap-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring" style={{ background: accent }} aria-label="Call teacher" title="Call teacher · live audio processed by Google">
            <Phone className="w-4 h-4" /><span className="hidden sm:inline">Call</span>{!liveUnlocked && <Lock className="w-3 h-3" aria-hidden />}
          </button>
          <button type="button" onClick={() => openLive(true)} className="min-h-11 min-w-11 text-xs font-semibold px-2 rounded-full border border-border inline-flex items-center justify-center gap-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring" aria-label="Video session">
            <Video className="w-4 h-4" />{!liveUnlocked && <Lock className="w-3 h-3" aria-hidden />}
          </button>
          <button type="button" onClick={newSession} className="min-w-11 min-h-11 grid place-items-center text-foreground/80 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring" aria-label="New session"><RotateCcw className="w-4 h-4" /></button>
          <button type="button" onClick={() => { setAutoPlay(value => { const next = !value; localStorage.setItem('poket-teacher-autoplay', next ? '1' : '0'); if (!next) speakerRef.current?.stop(); return next; }); }} className="min-w-11 min-h-11 grid place-items-center text-foreground/80 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring" aria-pressed={autoPlay} aria-label={autoPlay ? 'Auto-play voice replies on' : 'Auto-play voice replies off'}>
            {autoPlay && replyMode === 'voice' ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          {variant === 'session' && <Link href={backHref} className="min-w-11 min-h-11 grid place-items-center text-muted-foreground rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring" aria-label="End session"><X className="w-4 h-4" /></Link>}
          {variant === 'dock' && onClose && <button type="button" onClick={onClose} className="min-w-11 min-h-11 grid place-items-center text-muted-foreground rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring" aria-label="Close chat"><X className="w-4 h-4" /></button>}
        </div>
      </header>

      {notices.length > 0 && (
        <div role="status" className="px-3 py-2 bg-[var(--ps-cyan-soft)] text-[var(--ps-cyan-text)] text-xs space-y-1 shrink-0">
          {notices.map(note => <p key={note}>{note}</p>)}
        </div>
      )}

      <main className="flex-1 min-h-0 flex flex-col lg:flex-row">
        {variant !== 'dock' && (
          <div className="teacher-chat-profile relative shrink-0 hidden lg:grid place-items-center border-b lg:border-b-0 lg:border-r border-border">
            <div className="text-center">
              <motion.div animate={speaking ? { scale: [1, 1.05, 1] } : { scale: 1 }} transition={{ repeat: speaking ? Infinity : 0, duration: 0.7 }}
                className="mx-auto w-20 h-20 lg:w-36 lg:h-36">
                <Image src={teacher.avatarUrl} alt={portraitAlt(teacher.name)} width={144} height={144} className="h-full w-full rounded-full object-cover" />
              </motion.div>
              <h2 className="mt-2 font-heading text-lg">{teacher.name}</h2>
              <p className="text-xs text-muted-foreground">{speaking ? 'Speaking' : thinking ? 'Thinking' : teacher.title}</p>
            </div>
          </div>
        )}
        <div className="min-w-0 flex-1 flex flex-col min-h-0">
          <div role="tablist" aria-label="Conversation" className="flex border-b border-border text-xs font-semibold shrink-0 overflow-x-auto">
            {([
              ['chat', 'Chat', <MessageSquare key="c" className="w-3.5 h-3.5" />],
              ['board', 'Workboard', <ClipboardList key="b" className="w-3.5 h-3.5" />],
              ['notes', 'Notes', <StickyNote key="n" className="w-3.5 h-3.5" />],
              ['transcript', 'Transcript', <BookOpen key="t" className="w-3.5 h-3.5" />],
            ] as const).map(([id, label, icon]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); if (id === 'board') { boardBadge.current = 0; setUnseenBoard(0); } }}
                className={`min-h-11 px-3 py-2 inline-flex items-center gap-1 border-b-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring ${tab === id ? 'text-foreground' : 'text-muted-foreground border-transparent'}`}
                style={tab === id ? { borderColor: accent } : undefined}>
                {icon} {label}
                {id === 'board' && unseenBoard > 0 ? <span className="text-[9px] text-white px-1 rounded-full" style={{ background: accent }}>{unseenBoard}</span> : null}
              </button>
            ))}
            {score.total > 0 && <span className="ml-auto self-center pr-3 text-success">{score.right}/{score.total}</span>}
          </div>
          <div className="teacher-messages flex-1 overflow-y-auto min-h-0 px-3 py-3 space-y-3">
            {tab === 'chat' && !messages.length && !thinking && (
              <section className="teacher-start">
                <h2>What would you like to learn?</h2>
                <p>Ask {teacher.name} a question or start with one of these.</p>
                {(teacher.sampleQuestions?.length ? teacher.sampleQuestions : [`Help me revise ${teacher.subjects[0] || teacher.name}.`]).slice(0,3).map(prompt => (
                  <button key={prompt} type="button" onClick={() => send(prompt)}>
                    {prompt}<ArrowLeft size={16} className="rotate-180 shrink-0" aria-hidden />
                  </button>
                ))}
              </section>
            )}
            {tab === 'chat' && messages.map((message, index) => (
              <div key={`${index}-${message.text.slice(0, 12)}`} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                {message.role === 'model'
                  ? <TeacherBubble teacher={teacher} text={message.text} lang={lang} accent={accent} onPlay={() => playReply(message.text)} />
                  : (
                    <div className="max-w-[85%] rounded-2xl bg-muted px-3 py-2 text-sm">
                      {message.voice && <p className="text-[12px] text-muted-foreground mb-1">Voice note</p>}
                      {message.image && <img src={message.image} alt="Uploaded" className="max-h-40 rounded-lg mb-2" />}
                      <p className="whitespace-pre-wrap">{message.text}</p>
                    </div>
                  )}
              </div>
            ))}
            {tab === 'chat' && streamingText !== null && (
              <div className="max-w-[85%] rounded-2xl border border-border px-3 py-2 text-sm">
                {streamingText ? <MathMarkdown>{streamingText}</MathMarkdown> : <Loader2 className="w-4 h-4 animate-spin" />}
              </div>
            )}
            {tab === 'board' && (board.length === 0 ? <p className="text-sm text-muted-foreground text-center py-8">Ask {teacher.name} for a quiz or a practice problem.</p> : board.map(item => (
              <div key={item.id} className="rounded-2xl border border-border">
                {item.kind === 'quiz' ? <QuizCard item={item} accent={accent} onAnswer={answerQuiz} /> : <ProblemCard item={item} accent={accent} onCheck={checkProblem} />}
              </div>
            )))}
            {tab === 'notes' && (
              <textarea value={notes} onChange={event => setNotes(event.target.value)} aria-label="Notes" placeholder="Notes stay on this device." className="w-full min-h-[220px] rounded-2xl bg-muted border border-border p-3 text-sm outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring" />
            )}
            {tab === 'transcript' && (
              <div>
                <button type="button" onClick={downloadTranscript} className="text-xs font-semibold mb-3 underline">Download transcript</button>
                <pre className="whitespace-pre-wrap text-sm text-foreground/80 font-sans">{transcriptText(teacher.name, messages) || 'The transcript appears as you talk.'}</pre>
              </div>
            )}
            <div ref={endRef} />
          </div>
          <div className="teacher-composer border-t border-border p-2 shrink-0">
            {noteStatus && <p role="status" className="text-xs text-[var(--ps-cyan-text)] px-2 pb-1">{noteStatus}</p>}
            <div className="flex gap-1 overflow-x-auto pb-2" hidden={!messages.length}>
              {TEACHER_QUICK_PROMPTS.map(action => (
                <button key={action.id} type="button" disabled={thinking} onClick={() => send(action.prompt)} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 text-[12px] text-foreground transition-colors hover:bg-muted disabled:opacity-50">
                  {quickIcons[action.id]} {action.label}
                </button>
              ))}
            </div>
            {pendingImage && <img src={pendingImage} alt="Ready to send" className="h-16 rounded-lg mb-2" data-photo-pending="1" />}
            <div className="teacher-settings mb-2 flex flex-wrap items-center gap-1" data-expanded={settingsOpen}>
              <button type="button" aria-expanded={settingsOpen} className="teacher-more" onClick={() => setSettingsOpen(open => !open)}>{settingsOpen ? 'Done' : 'Options'}</button>
              <button type="button" data-camera="1" onClick={() => cameraRef.current?.click()} className="inline-flex h-8 items-center rounded-lg px-2.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground" aria-label="Camera">Camera</button>
              <button type="button" onClick={() => setSkillsOpen(open => !open)} className="inline-flex h-8 items-center rounded-lg px-2.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground" aria-expanded={skillsOpen}>Skills</button>
              <button type="button" aria-label="Read aloud" disabled={!messages.some(m=>m.role === 'model')} className="inline-flex h-8 items-center rounded-lg px-2.5 text-[12px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground" onClick={() => { const last = [...messages].reverse().find(message => message.role === 'model'); if (last) playReply(last.text); }}>Read aloud</button>
              <label htmlFor={`teacher-reply-${teacher.id}`} className="text-[11px] text-muted-foreground self-center shrink-0">
                Reply
                <select id={`teacher-reply-${teacher.id}`} value={replyMode} onChange={event => { const next = event.target.value === 'voice' ? 'voice' : 'text'; setReplyMode(next); localStorage.setItem('poket-teacher-reply', next); }} className="ml-1 bg-transparent min-h-11 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
                  <option value="text">Text</option>
                  <option value="voice">Voice</option>
                </select>
              </label>
              <input value={subject} onChange={event => setSubject(event.target.value)} aria-label="Subject" placeholder="Subject" className="h-8 w-28 rounded-lg border border-border bg-transparent px-2.5 text-[12px]" />
              <select aria-label="Level" className="h-8 max-w-40 rounded-lg border border-border bg-card px-2 text-xs"
                value={resolveLevel(level) ? levelLabel(resolveLevel(level)!) : level} onChange={e => setLevel(e.target.value)}>
                <option value="">Level</option>
                {level && !resolveLevel(level) && <option>{level}</option>}
                {LEVEL_GROUPS.map(group => <optgroup key={group.id} label={group.label}>
                  {levelsInGroup(group.id).map(item => <option key={item.id}>{item.label}</option>)}
                </optgroup>)}
              </select>
              <select value={modeChoice} onChange={event => setModeChoice(event.target.value)} aria-label="Mode" className="h-8 rounded-lg border border-border bg-transparent px-2 text-[12px]">
                <option value="">Mode</option>
                <option value="k12">School</option>
                <option value="college">College</option>
                <option value="professional">Professional</option>
                <option value="legal">Law</option>
              </select>
            </div>
            {skillsOpen ? (
              <div className="mb-2 flex flex-wrap gap-1">
                {['Tutor chat', 'Flashcards', 'Quiz', 'Lesson', 'Worksheet'].map(name => (
                  <button key={name} type="button" onClick={() => { setSkill(name === 'Tutor chat' ? '' : name); setSkillsOpen(false); }} className="inline-flex h-8 items-center rounded-lg border border-border px-3 text-[12px] transition-colors hover:bg-muted">
                    {name}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="flex items-end gap-2">
              <button type="button" onClick={() => fileRef.current?.click()} className="w-11 h-11 rounded-lg border border-border grid place-items-center shrink-0 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring" data-file="1" data-attach="1" title="Upload photo" aria-label="Upload photo"><Camera className="w-4 h-4" /></button>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" aria-label="Photo upload" data-photo-file="1" onChange={event => { onPhoto(event.target.files?.[0]); event.target.value = ''; }} />
              <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" aria-label="Camera photo" data-camera-file="1" onChange={event => { onPhoto(event.target.files?.[0]); event.target.value = ''; }} />
              <button type="button" data-mic="1" onClick={() => void startRecording()} aria-pressed={recording} className={`w-11 h-11 rounded-lg grid place-items-center shrink-0 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring ${recording ? 'bg-primary text-primary-foreground' : 'border border-border text-muted-foreground hover:bg-muted hover:text-foreground'}`} aria-label={recording ? 'Stop and send voice note' : 'Record a voice note'}>
                {recording ? <PhoneOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              <textarea value={input} onChange={event => setInput(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send(); } }}
                aria-label={`Message ${teacher.name}`} placeholder="Message…" rows={1} className="flex-1 min-w-0 min-h-11 resize-none max-h-28 rounded-xl bg-background border border-border px-3 py-2.5 text-sm outline-none focus:border-ring focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring" />
              <button type="button" onClick={() => send()} disabled={thinking || (!input.trim() && !pendingImage)} aria-label="Send message" className="w-11 h-11 rounded-lg grid place-items-center text-white disabled:opacity-30 shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" style={{ background: accent }}>
                {thinking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

function TeacherBubble({
  teacher, text, lang, accent, onPlay,
}: {
  teacher: AiTeacher;
  text: string;
  lang: string;
  accent: string;
  onPlay: () => void;
}) {
  const [wantEnglish, setWantEnglish] = useState(false);
  const english = useContentTranslation(
    `teacher-reply:${teacher.id}:${hashFields({ text })}`,
    { text },
    'en',
    wantEnglish && lang !== 'en',
    { intoEnglish: true, sourceDirection: textDirection(lang) },
  );
  const shown = wantEnglish && english.status === 'ready' ? english.values.text : text;
  const dir = wantEnglish && english.status === 'ready' ? 'ltr' : textDirection(lang);
  return (
    <div className="max-w-[85%] rounded-2xl border border-border bg-muted/60 px-3 py-2 text-sm" dir={dir}>
      <div className="prose prose-sm dark:prose-invert max-w-none"><MathMarkdown>{shown}</MathMarkdown></div>
      <div className="mt-2 flex items-center gap-3 text-[11px] text-muted-foreground">
        <button type="button" onClick={onPlay} className="min-h-11 inline-flex items-center gap-1 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring" aria-label="Play this reply"><Play className="w-3 h-3" style={{ color: accent }} /> Play</button>
        {lang !== 'en' && (
          <button type="button" aria-pressed={wantEnglish} onClick={() => setWantEnglish(value => !value)} className="min-h-11 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
            {english.status === 'loading' ? 'Translating…' : wantEnglish ? `Show ${teacher.name}` : 'Show English'}
          </button>
        )}
        {english.status === 'unavailable' && wantEnglish && <span>{english.notice || 'English is unavailable right now.'}</span>}
      </div>
    </div>
  );
}
