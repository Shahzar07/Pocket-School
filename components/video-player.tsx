'use client';
import { browserVoice } from '@/lib/speech/browser-voice';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchWithBackoff } from '@/lib/net-retry';
import { motion, AnimatePresence } from 'motion/react';
import {
  Captions, CaptionsOff, Globe, Image as ImageIcon, Loader2, Maximize, Minimize, Pause, Play,
  SkipBack, SkipForward, Sparkles, Video, Volume2,
} from 'lucide-react';
import { toast } from 'sonner';
import { cleanNarration, parseScenes, type Scene } from '@/components/video-storyboard';
import { LANGUAGES, readLanguage } from '@/lib/languages';

const SCENE_THEMES = [
  'from-[#1E6A83] via-blue-900 to-slate-950',
  'from-[#1E6A83] via-[#3FE0D0] to-slate-950',
  'from-teal-950 via-cyan-900 to-slate-950',
  'from-[#1E6A83] via-[#3FE0D0] to-slate-950',
  'from-[#0B1417] via-[#17282D] to-slate-950',
  'from-success via-success to-slate-950',
];

/** Rough speech duration estimate for caption timing (words ÷ 2.6/s). */
function estimateSeconds(text: string) {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(3, words / 2.6);
}

function fmtTime(s: number) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

/**
 * Playable video lesson. Renders the AI storyboard as an animated,
 * narrated scene player: each scene shows its title + visual direction on a
 * themed stage while the narration is spoken aloud via /api/ai/audio. Scenes advance
 * automatically; the timeline scrubber, captions toggle and fullscreen all
 * work like a normal video player.
 */
export function VideoPlayer({
  script, title, autoGenerate = true, initialImages, onSceneImage,
}: {
  script: string;
  title?: string;
  /** Builder passes false so opening a lesson never starts a new job. */
  autoGenerate?: boolean;
  initialImages?: (string | null)[];
  onSceneImage?: (index: number, dataUrl: string) => void | Promise<void>;
}) {
  // The script actually played — starts as the prop, swapped when translated.
  const [activeScript, setActiveScript] = useState(script);
  const scenes = useMemo(() => parseScenes(activeScript), [activeScript]);

  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [sceneProgress, setSceneProgress] = useState(0); // 0..1 within scene

  // Generate neural clips ahead of playback. Missing scenes retain captions.
  const [voiceState, setVoiceState] = useState<'idle' | 'generating' | 'on' | 'unavailable'>('idle');
  const [voiceProgress, setVoiceProgress] = useState(0);
  const [voiceName, setVoiceName] = useState('Kore');

  // Language / translation
  const initialLang = readLanguage();
  const [lang, setLang] = useState(initialLang);
  const [langOpen, setLangOpen] = useState(false);
  const [translating, setTranslating] = useState(false);
  const translationCache = useRef<Record<string, string>>({ en: script });

  // AI-generated scene visuals
  const [images, setImages] = useState<(string | null)[]>([]);
  const frameCache = useRef<(string | null)[]>([]);
  const savedFrames = useRef(initialImages);
  const visualJob = useRef(0);
  const running = useRef(false);
  const [painting, setPainting] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const readyCount = images.filter(Boolean).length;
  const missing = scenes.length - readyCount;
  const visualsProgress = scenes.length ? readyCount / scenes.length : 0;
  const visualsState = painting ? 'generating' : !missing ? 'done'
    : attempted || readyCount ? 'error' : 'idle';

  const stageRef = useRef<HTMLDivElement>(null);
  const playbackId = useRef(0);
  const [fallback, setFallback] = useState('');
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hdClips = useRef<(string | null)[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const playingRef = useRef(false);
  const currentRef = useRef(0);
  const voiceGenId = useRef(0); // cancels stale voice generation on lang change

  /**
   * The exact text that is spoken and captioned for each scene — always run
   * back through cleanNarration() so no speaker label, stage direction,
   * `[VISUAL: …]` note or markdown ever reaches TTS or the caption track.
   */
  const spokenText = useMemo(
    () => scenes.map(s => cleanNarration(s.narration) || cleanNarration(s.title) || s.title),
    [scenes]
  );

  const durations = useMemo(() => spokenText.map(t => estimateSeconds(t)), [spokenText]);
  const totalDuration = useMemo(() => durations.reduce((a, b) => a + b, 0), [durations]);
  const elapsedBefore = useMemo(() => {
    const arr: number[] = [];
    let acc = 0;
    for (const d of durations) { arr.push(acc); acc += d; }
    return arr;
  }, [durations]);

  const stopNarration = useCallback(() => {
    playbackId.current++;
    if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; }
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
  }, []);

  // Keep uploaded URLs in sync without restarting a running batch on each autosave.
  const onSceneImageRef = useRef(onSceneImage);
  useEffect(() => { onSceneImageRef.current = onSceneImage; }, [onSceneImage]);
  useEffect(() => {
    const previous = savedFrames.current;
    savedFrames.current = initialImages;
    const next = frameCache.current.map((frame, i) =>
      previous?.[i] === initialImages?.[i] ? frame : initialImages?.[i]?.trim() || null);
    frameCache.current = next;
    setImages(next);
  }, [initialImages]);

  const generateVisuals = useCallback(async () => {
    if (running.current) return;
    const job = ++visualJob.current;
    running.current = true;
    setPainting(true);
    setAttempted(true);
    try {
      for (const [index, scene] of scenes.entries()) {
        if (job !== visualJob.current) return;
        if (frameCache.current[index]) continue;
        try {
          const response = await fetchWithBackoff('/api/ai/scene-image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ visual: scene.visual || scene.narration.slice(0, 200), title: scene.title }),
          });
          if (!response.ok) continue;
          const data = await response.json();
          if (job !== visualJob.current || frameCache.current[index] || !data.image) continue;
          await onSceneImageRef.current?.(index, data.image);
          if (job !== visualJob.current || frameCache.current[index]) continue;
          const next = [...frameCache.current];
          next[index] = data.image;
          frameCache.current = next;
          setImages(next);
        } catch {
          // Keep the slot empty for a targeted retry, including failed uploads.
        }
      }
    } finally {
      if (job === visualJob.current) {
        running.current = false;
        setPainting(false);
      }
    }
  }, [scenes]);

  useEffect(() => {
    const saved = scenes.map((_, i) => savedFrames.current?.[i]?.trim() || null);
    frameCache.current = saved;
    setImages(saved);
    setAttempted(false);
    setPainting(false);
    const timer = autoGenerate && saved.some(frame => !frame)
      ? setTimeout(() => { void generateVisuals(); }, 400) : undefined;
    return () => {
      clearTimeout(timer);
      visualJob.current++;
      running.current = false;
    };
  }, [scenes, generateVisuals, autoGenerate]);

  // When the incoming script prop changes, reset language + translation cache.
  useEffect(() => {
    playingRef.current = false;
    stopNarration();
    setPlaying(false);
    setCurrent(0);
    currentRef.current = 0;
    setSceneProgress(0);
    translationCache.current = { en: script };
    setActiveScript(script);
    setLang(initialLang);
  }, [script]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onFsChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      stopNarration();
    };
  }, [stopNarration]);

  const playScene = useCallback((index: number) => {
    stopNarration();
    if (index >= scenes.length) {
      setPlaying(false);
      playingRef.current = false;
      setCurrent(0);
      currentRef.current = 0;
      setSceneProgress(0);
      return;
    }
    setCurrent(index);
    currentRef.current = index;
    setSceneProgress(0);

    const narration = spokenText[index] || scenes[index].title;
    const id = playbackId.current;
    const active = () => playingRef.current && playbackId.current === id;
    const advance = () => { if (active()) playScene(index + 1); };
    setFallback('');
    let started = false;
    const showCaptions = () => {
      if (!active() || started) return;
      started = true;
      const est = estimateSeconds(narration);
      const startAt = Date.now();
      setCaptionsOn(true);
      setFallback('Audio unavailable · captions only');
      timerRef.current = setInterval(() => {
        if (!active()) return;
        const progress = (Date.now() - startAt) / 1000 / est;
        setSceneProgress(Math.min(1, progress));
        if (progress >= 1) advance();
      }, 200);
    };
    const clip = hdClips.current[index];
    if (!clip) return showCaptions();
    const audio = new Audio(clip);
    audioRef.current = audio;
    audio.onended = () => { if (!started) advance(); };
    audio.ontimeupdate = () => {
      if (active() && !started && audio.duration) setSceneProgress(audio.currentTime / audio.duration);
    };
    const failed = () => {
      if (!active() || started) return;
      audio.pause();
      if (hdClips.current[index] === clip) {
        URL.revokeObjectURL(clip);
        hdClips.current[index] = null;
        setVoiceState('unavailable');
      }
      showCaptions();
    };
    audio.onerror = failed;
    audio.play().catch(failed);
  }, [scenes, spokenText, stopNarration]);

  const togglePlay = () => {
    if (playing) {
      playingRef.current = false;
      setPlaying(false);
      stopNarration();
    } else {
      playingRef.current = true;
      setPlaying(true);
      playScene(currentRef.current);
    }
  };

  const jumpTo = (index: number) => {
    const target = Math.max(0, Math.min(scenes.length - 1, index));
    setCurrent(target);
    currentRef.current = target;
    setSceneProgress(0);
    if (playingRef.current) playScene(target);
    else stopNarration();
  };

  const toggleFullscreen = () => {
    if (!stageRef.current) return;
    if (document.fullscreenElement) document.exitFullscreen();
    else stageRef.current.requestFullscreen().catch(() => {});
  };

  // Prepare neural narration for each scene.
  // Runs automatically so the video is voiced without any button press.
  const requestedVoice = useRef(false);
  const generateVoices = useCallback(async (texts: string[], voice: string, retry = false) => {
    requestedVoice.current = true;
    playingRef.current = false;
    setPlaying(false);
    stopNarration();
    setFallback('');
    const genId = ++voiceGenId.current;
    if (!retry) {
      hdClips.current.forEach(c => { if (c) URL.revokeObjectURL(c); });
      hdClips.current = texts.map(() => null);
    }
    setVoiceState('generating');
    setVoiceProgress(0);

    for (let i = 0; i < texts.length; i++) {
      if (voiceGenId.current !== genId) return; // superseded (language changed)
      if (hdClips.current[i]) continue;
      try {
        // Always narrate the cleaned prose — never stage directions.
        const script = cleanNarration(texts[i]);
        if (!script) { setVoiceProgress((i + 1) / texts.length); continue; }
        const local = await browserVoice(script, voice, lang);
        const res = local ? new Response(local) : await fetchWithBackoff('/api/ai/audio', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ script, voice, language: lang }),
        });
        const type = res.headers.get('content-type') ?? '';
        if (res.ok && type.includes('audio')) {
          if (voiceGenId.current !== genId) return;
          const blob = await res.blob();
          if (voiceGenId.current !== genId) return;
          if (blob.size) hdClips.current[i] = URL.createObjectURL(blob);
        }
      } catch {
        if (voiceGenId.current !== genId) return;
        setVoiceState('unavailable');
        return;
      }
      if (voiceGenId.current !== genId) return;
      setVoiceProgress((p) => Math.max(p, (i + 1) / texts.length));
    }
    setVoiceState(hdClips.current.every(Boolean) ? 'on' : 'unavailable');
  }, [stopNarration, lang]);

  const changeVoice = (voice: string) => {
    setVoiceName(voice);
    generateVoices(spokenText, voice);
  };

  // Only regenerate translated scenes after the listener has opted in.
  const voiceNameRef = useRef(voiceName);
  voiceNameRef.current = voiceName;
  useEffect(() => {
    setVoiceState('idle');
    if (!translating && requestedVoice.current && spokenText.length) generateVoices(spokenText, voiceNameRef.current);
    return () => {
      voiceGenId.current++;
      hdClips.current.forEach(c => { if (c) URL.revokeObjectURL(c); });
      hdClips.current = [];
    };
  }, [spokenText, generateVoices, autoGenerate, translating]);

  // Switch language: translate the storyboard, then re-voice + re-render.
  const switchLanguage = async (code: string) => {
    setLangOpen(false);
    if (code === lang) return;
    setLang(code);
    // Cancel any narration in flight and reset to the top.
    playingRef.current = false; setPlaying(false); stopNarration();
    setCurrent(0); currentRef.current = 0; setSceneProgress(0);

    if (translationCache.current[code]) {
      setActiveScript(translationCache.current[code]);
      return;
    }
    setTranslating(true);
    try {
      const res = await fetch('/api/ai/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: script, language: code }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.result) {
        translationCache.current[code] = data.result;
        setActiveScript(data.result);
      } else {
        toast.error(data.error || 'Translation failed — showing English.');
        setLang('en');
        setActiveScript(script);
      }
    } catch (e: any) {
      toast.error(e?.message || 'Translation failed.');
      setLang('en');
      setActiveScript(script);
    } finally {
      setTranslating(false);
    }
  };

  const voiceOptions = (
    <>
      <option value="Kore">Kore · warm</option>
      <option value="Puck">Puck · upbeat</option>
      <option value="Aoede">Aoede · breezy</option>
      <option value="Charon">Charon · deep</option>
      <option value="Leda">Leda · youthful</option>
      <option value="Zephyr">Zephyr · bright</option>
    </>
  );
  const theme = SCENE_THEMES[current % SCENE_THEMES.length];
  const scene: Scene | undefined = scenes[current];
  // Captions mirror exactly what is spoken — cleaned prose, never directions.
  const words = (spokenText[current] ?? '').trim().split(/\s+/);
  const chunk = Math.min(Math.ceil(words.length / 10) - 1, Math.floor(sceneProgress * words.length / 10));
  const caption = words.slice(chunk * 10, chunk * 10 + 10).join(' ');
  const elapsed = (elapsedBefore[current] ?? 0) + (durations[current] ?? 0) * sceneProgress;

  if (!scene) return null;

  return (
    <div className="space-y-3">
      {/* Stage */}
      <div
        ref={stageRef}
        className="relative w-full aspect-video rounded-2xl overflow-hidden bg-slate-950 select-none group"
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={current}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5 }}
            className={`absolute inset-0 bg-gradient-to-br ${theme}`}
          >
            {images[current] ? (
              <>
                {/* AI-generated scene visual with a slow Ken Burns zoom/pan */}
                <motion.img
                  src={images[current]!}
                  onError={() => {
                    if (frameCache.current[current] !== images[current]) return;
                    const next = [...frameCache.current];
                    next[current] = null;
                    frameCache.current = next;
                    setImages(next);
                    setAttempted(true);
                  }}
                  alt={scene.title}
                  className="absolute inset-0 w-full h-full object-cover"
                  initial={{ scale: 1.04, x: 0, y: 0 }}
                  animate={{ scale: 1.16, x: current % 2 ? -18 : 18, y: current % 2 ? 12 : -12 }}
                  transition={{ duration: (durations[current] ?? 8) + 2, ease: 'linear' }}
                />
                {/* Legibility gradient for the caption + title zone */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-black/40" />
                <div className="absolute top-4 left-1/2 -translate-x-1/2">
                  <span className="text-[12px] sm:text-xs font-medium text-white/70 px-3 py-1 rounded-full bg-black/40 backdrop-blur-sm">
                    Scene {current + 1} of {scenes.length}
                  </span>
                </div>
                <div className="absolute top-14 sm:top-16 left-0 right-0 px-6 text-center">
                  <motion.h3
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                    className="font-heading text-lg sm:text-2xl lg:text-3xl text-white leading-tight drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]"
                  >
                    {scene.title}
                  </motion.h3>
                </div>
              </>
            ) : (
              <>
                {/* Fallback: animated gradient stage (visual still generating / unavailable) */}
                <motion.div className="absolute -top-16 -left-16 w-64 h-64 rounded-full bg-white/5 blur-3xl"
                  animate={{ x: [0, 40, 0], y: [0, 24, 0] }} transition={{ repeat: Infinity, duration: 14, ease: 'easeInOut' }} />
                <motion.div className="absolute -bottom-20 -right-10 w-80 h-80 rounded-full bg-white/5 blur-3xl"
                  animate={{ x: [0, -30, 0], y: [0, -20, 0] }} transition={{ repeat: Infinity, duration: 18, ease: 'easeInOut' }} />
                <div className="absolute inset-0 flex flex-col items-center justify-center px-8 sm:px-16 text-center">
                  <p className="text-[12px] sm:text-xs font-medium text-white/50 mb-3">
                    Scene {current + 1} of {scenes.length}
                  </p>
                  <h3 className="font-heading text-xl sm:text-3xl lg:text-4xl text-white leading-tight max-w-3xl">
                    {scene.title}
                  </h3>
                  {visualsState === 'generating' && (
                    <span className="mt-5 inline-flex items-center gap-1.5 text-[11px] text-white/60">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Painting this scene…
                    </span>
                  )}
                </div>
              </>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Big play overlay when paused */}
        {!playing && (
          <button
            onClick={togglePlay}
            className="absolute inset-0 z-10 flex items-center justify-center bg-black/30 transition-opacity"
            aria-label="Play video"
          >
            <span className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[var(--ps-cyan)] flex items-center justify-center shadow-2xl hover:scale-105 transition-transform">
              <Play className="w-7 h-7 sm:w-9 sm:h-9 text-slate-950 ml-1" />
            </span>
          </button>
        )}

        {/* Captions */}
        {captionsOn && playing && caption && (
          <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-10 w-fit max-w-[85%] px-4 py-2 rounded-lg bg-black/70 backdrop-blur-sm">
            <p className="text-xs sm:text-sm text-white text-center leading-relaxed line-clamp-3">
              {caption}
            </p>
          </div>
        )}

        {/* Control bar */}
        <div className="absolute bottom-0 inset-x-0 z-20 px-4 pb-3 pt-8 bg-gradient-to-t from-black/80 to-transparent">
          {/* Segmented scrubber — one segment per scene */}
          <div className="flex items-center gap-1 mb-2.5">
            {scenes.map((_, i) => (
              <button
                key={i}
                onClick={() => jumpTo(i)}
                className="flex-1 h-1.5 rounded-full bg-white/20 overflow-hidden"
                title={`Scene ${i + 1}: ${scenes[i].title}`}
              >
                <div
                  className="h-full bg-[var(--ps-cyan)] rounded-full transition-[width] duration-200"
                  style={{ width: i < current ? '100%' : i === current ? `${sceneProgress * 100}%` : '0%' }}
                />
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <button onClick={() => jumpTo(current - 1)} className="text-white/80 hover:text-white" aria-label="Previous scene">
              <SkipBack className="w-4 h-4" />
            </button>
            <button onClick={togglePlay} className="text-white hover:text-[var(--ps-cyan)]" aria-label={playing ? 'Pause' : 'Play'}>
              {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
            </button>
            <button onClick={() => jumpTo(current + 1)} className="text-white/80 hover:text-white" aria-label="Next scene">
              <SkipForward className="w-4 h-4" />
            </button>
            <span className="text-[11px] text-white/70 tabular-nums">
              {fmtTime(elapsed)} / {fmtTime(totalDuration)}
            </span>
            <span className="flex-1" />
            {visualsState === 'generating' && (
              <span className="hidden sm:flex items-center gap-1.5 text-[11px] text-white/70" title="Generating scene visuals">
                <ImageIcon className="w-3.5 h-3.5" /> {Math.round(visualsProgress * 100)}%
              </span>
            )}
            {/* Voice status */}
            {voiceState === 'generating' && (
              <span className="hidden sm:flex items-center gap-1.5 text-[11px] text-white/70" title="Generating human AI voice">
                <Volume2 className="w-3.5 h-3.5" /> {Math.round(voiceProgress * 100)}%
              </span>
            )}
            {voiceState === 'on' && !(playing && fallback) && (
              <span className="hidden sm:flex items-center gap-1 text-[11px] font-semibold text-success" title="Human AI narration">
                <Sparkles className="w-3.5 h-3.5" /> AI Voice
              </span>
            )}
            {voiceState === 'unavailable' && (
              <button onClick={() => generateVoices(spokenText, voiceName, true)} className="hidden sm:flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ps-cyan)] hover:text-[var(--ps-cyan)]" title="Retry AI voice">
                <Volume2 className="w-3.5 h-3.5" /> Retry voice
              </button>
            )}

            {/* Voice picker */}
            <select
              value={voiceName}
              onChange={e => changeVoice(e.target.value)}
              className="hidden sm:block bg-black/40 text-white/80 text-[11px] rounded-md px-1.5 py-1 border border-white/15 outline-none cursor-pointer"
              title="Narrator voice"
            >
              {voiceOptions}
            </select>

            {/* Language selector */}
            <div className="relative">
              <button
                onClick={() => setLangOpen(o => !o)}
                className="flex items-center gap-1 text-white/80 hover:text-white text-[11px] font-semibold"
                title="Translate video"
              >
                {translating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Globe className="w-4 h-4" />}
                <span className="hidden sm:inline">{LANGUAGES.find(l => l.code === lang)?.flag}</span>
              </button>
              {langOpen && (
                <div className="absolute bottom-full right-0 mb-2 w-40 max-h-60 overflow-y-auto rounded-xl bg-[#15161c] border border-white/10 shadow-2xl py-1 z-30">
                  {LANGUAGES.map(l => (
                    <button
                      key={l.code}
                      onClick={() => switchLanguage(l.code)}
                      className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs text-left transition-colors ${l.code === lang ? 'bg-white/10 text-white font-semibold' : 'text-white/70 hover:bg-white/5'}`}
                    >
                      <span>{l.flag}</span> {l.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button onClick={() => setCaptionsOn(c => !c)} className="text-white/80 hover:text-white" aria-label="Toggle captions">
              {captionsOn ? <Captions className="w-4 h-4" /> : <CaptionsOff className="w-4 h-4" />}
            </button>
            <button onClick={toggleFullscreen} className="text-white/80 hover:text-white" aria-label="Fullscreen">
              {fullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-border bg-card px-3 py-2 text-xs text-muted-foreground">
        <div className="flex min-w-0 flex-auto flex-wrap items-center gap-2">
          <Video className="size-4 shrink-0 text-primary" aria-hidden />
          <span className="min-w-0 break-words font-semibold text-foreground">{title || 'Video lesson'}</span>
          <span className="shrink-0 tabular-nums">{scenes.length} {scenes.length === 1 ? 'scene' : 'scenes'} · ~{fmtTime(totalDuration)}</span>
        </div>
        <span aria-live="polite" className="inline-flex items-center gap-1.5 font-medium">
          {voiceState === 'generating' ? <Loader2 aria-hidden className="size-3.5 animate-spin" /> : <Volume2 aria-hidden className="size-3.5" />}
          {playing && fallback ? fallback : voiceState === 'on' ? 'AI narration ready' : voiceState === 'generating' ? `Voicing… ${Math.round(voiceProgress * 100)}%` : voiceState === 'unavailable' ? 'AI narration incomplete' : lang === 'en' ? 'First voice download ≈112 MB' : 'Not voiced'}
        </span>
        {(voiceState === 'unavailable' || voiceState === 'idle') && (
          <button type="button" className="min-h-11 rounded-lg bg-primary px-3 font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring" onClick={() => generateVoices(spokenText, voiceName, voiceState === 'unavailable')}>
            {voiceState === 'unavailable' ? 'Retry voice' : 'Generate voice'}
          </button>
        )}
        <select className="min-h-11 rounded-lg border bg-background px-2 text-foreground sm:hidden"
          aria-label="Lesson voice" value={voiceName} onChange={e => changeVoice(e.target.value)}>
          {voiceOptions}
        </select>
        <span role="status">{readyCount} of {scenes.length} visuals ready</span>
        {missing > 0 && !painting && (
          <button type="button" onClick={generateVisuals} className="min-h-10 font-semibold text-primary underline">
            {visualsState === 'error' ? 'Retry missing visuals' : 'Paint scenes'}
          </button>
        )}
        {lang !== 'en' && <><span>·</span><span>{LANGUAGES.find(l => l.code === lang)?.label}</span></>}
      </div>
      <details onToggle={event => setDetailsOpen(event.currentTarget.open)} className="rounded-xl border bg-card text-card-foreground">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">
          Scene {current + 1} · Full image and transcript
        </summary>
        <div className="space-y-3 border-t p-4">
          {detailsOpen && images[current] && (
            <img src={images[current]!} alt={scene.title} className="mx-auto h-auto max-w-full rounded-lg" />
          )}
          <h3 className="font-semibold">{scene.title}</h3>
          <p className="text-sm leading-relaxed [overflow-wrap:anywhere]">{spokenText[current]}</p>
        </div>
      </details>
    </div>
  );
}
