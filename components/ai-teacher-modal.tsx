'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
  Atom,
  Calculator,
  PenTool,
  Globe,
  Languages,
  Code2,
  Briefcase,
  Palette,
  ScrollText,
  Heart,
  Scale,
  Brain,
  Mic,
  MessageSquare,
  ArrowRight,
  GraduationCap,
  Clock,
} from 'lucide-react';
import { useAuthSTORE } from '@/hooks/use-auth';
import { subscribeTeacherNotification } from '@/lib/db';
import { toast } from 'sonner';
import { accentOnLight, type AiTeacher, type TeacherIconKey } from '@/lib/ai-teachers';
import { TeacherPortrait } from '@/components/teachers/portrait';

const ICONS: Record<TeacherIconKey, typeof Atom> = {
  atom: Atom,
  calculator: Calculator,
  pen: PenTool,
  globe: Globe,
  languages: Languages,
  code: Code2,
  briefcase: Briefcase,
  palette: Palette,
  history: ScrollText,
  heart: Heart,
  scale: Scale,
  brain: Brain,
};

interface Props {
  teacher: AiTeacher | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AiTeacherModal({ teacher, open, onOpenChange }: Props) {
  const router = useRouter();
  const user = useAuthSTORE((s) => s.user);
  const [notifyEmail, setNotifyEmail] = useState('');
  const [notifySubmitted, setNotifySubmitted] = useState(false);
  const [notifyLoading, setNotifyLoading] = useState(false);

  // Reset state whenever a new teacher is loaded or the modal closes.
  useEffect(() => {
    if (!open) {
      setNotifyEmail('');
      setNotifySubmitted(false);
    }
  }, [open, teacher?.id]);

  if (!teacher) return null;
  const Icon = ICONS[teacher.iconKey];
  // Every teacher is now backed by our own conversational AI tutor, so all are
  // launchable — no more waiting on an external avatar service.
  const isLive = true;

  const sessionPath = `/ai-teachers/${teacher.id}/session`;

  const handleStart = () => {
    if (!isLive) return; // coming-soon uses inline email form
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(sessionPath)}`);
      return;
    }
    onOpenChange(false);
    router.push(sessionPath);
  };

  const handleNotify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifyEmail.trim() || !teacher) return;
    setNotifyLoading(true);
    try {
      await subscribeTeacherNotification(teacher.id, notifyEmail.trim());
      setNotifySubmitted(true);
    } catch {
      // Keep the form so the user can retry — don't fake success.
      toast.error("Couldn't sign you up for notifications — please try again.");
    } finally {
      setNotifyLoading(false);
    }
  };

  const primaryCtaLabel = !isLive
    ? 'Get notified when live'
    : !user
    ? 'Sign in to start session'
    : 'Open full-screen session';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="!max-w-6xl sm:!max-w-6xl w-[calc(100%-1rem)] max-h-[92vh] overflow-hidden p-0 bg-card">
        <DialogTitle className="sr-only">{teacher.name}</DialogTitle>
        <DialogDescription className="sr-only">{teacher.tagline}</DialogDescription>

        <div className="grid lg:grid-cols-[1.4fr_1fr] max-h-[92vh] overflow-hidden">
          {/* LEFT — iframe or preview */}
          <div className="relative bg-muted lg:min-h-[560px] flex items-center justify-center p-4 lg:p-6">

            <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-card border border-border">
              <AnimatePresence mode="wait">
                  <motion.div
                    key="preview"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 flex flex-col items-center justify-center text-center px-6"
                  >
                    <div className="relative">
                      <TeacherPortrait teacher={teacher} size={160} className="mx-auto mb-5 h-32 w-32 rounded-2xl object-cover lg:h-40 lg:w-40" />
                      {isLive && (
                        <button
                          onClick={handleStart}
                          className="inline-flex h-11 items-center gap-2.5 rounded-lg bg-foreground px-5 text-sm font-medium text-background transition-opacity hover:opacity-90"
                        >
                          <Mic className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                          {user ? `Click to talk to ${teacher.name}` : 'Sign in to talk live'}
                        </button>
                      )}
                      {!isLive && (
                        <div className="max-w-xs mx-auto text-center">
                          <p className="text-white/80 text-sm font-medium mb-4">
                            Launching soon — be first to know when this AI educator goes live.
                          </p>
                          {!notifySubmitted ? (
                            <form onSubmit={handleNotify} className="flex gap-2">
                              <input
                                type="email"
                                required
                                placeholder="your@email.com"
                                value={notifyEmail}
                                onChange={e => setNotifyEmail(e.target.value)}
                                className="flex-1 px-3 py-2 rounded-lg border border-white/20 bg-white/10 text-white placeholder-white/50 text-sm focus:outline-none focus:ring-2 focus:ring-white/40 backdrop-blur-sm"
                              />
                              <button
                                type="submit"
                                disabled={notifyLoading}
                                className="px-4 py-2 rounded-lg bg-white text-slate-900 text-sm font-semibold hover:bg-slate-100 transition-colors disabled:opacity-60 whitespace-nowrap"
                              >
                                {notifyLoading ? '...' : 'Notify me'}
                              </button>
                            </form>
                          ) : (
                            <p className="text-white font-semibold text-sm bg-white/20 rounded-lg px-4 py-3 backdrop-blur-sm">
                              You&apos;re on the list
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </motion.div>
              </AnimatePresence>

              {isLive && (
                <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5 rounded-md border border-border bg-card px-2 py-1 text-[12px] font-medium text-foreground">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden />
                  Available now
                </div>
              )}

              {/* Interaction modes */}
              {isLive && (
                <div className="absolute bottom-3 right-3 z-10 flex items-center gap-2">
                  <span className="flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-[12px] text-muted-foreground">
                    <Mic className="w-3 h-3" /> Voice
                  </span>
                  <span className="flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-[12px] text-muted-foreground">
                    <MessageSquare className="w-3 h-3" /> Text
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT — bio panel */}
          <div className="relative overflow-y-auto max-h-[92vh] p-6 lg:p-8 bg-card">
            <div className="flex items-start gap-4 mb-5">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-muted text-foreground">
                <Icon className="h-5 w-5" strokeWidth={1.5} />
              </div>
              <div className="min-w-0">
                <h2 className="text-2xl font-medium tracking-[-0.02em] text-foreground leading-tight">{teacher.name}</h2>
                <p className="text-sm text-muted-foreground leading-snug mt-1">{teacher.title}</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 mb-5">
              {teacher.subjects.map((s) => (
                <span key={s} className="rounded-md border border-border px-2 py-0.5 text-[12px] text-muted-foreground">
                  {s}
                </span>
              ))}
            </div>

            {isLive ? (
              <Button
                onClick={handleStart}
                className="h-11 w-full rounded-lg bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                {primaryCtaLabel}
                <ArrowRight className="ml-2 w-4 h-4" />
              </Button>
            ) : (
              <div className="w-full rounded-full h-12 text-sm font-semibold flex items-center justify-center gap-2 border-2 border-dashed"
                style={{ borderColor: teacher.accentColor, color: accentOnLight(teacher.accentColor) }}
              >
                <span className="w-2 h-2 rounded-full bg-muted-foreground" />
                Coming Soon
              </div>
            )}

            {teacher.trainedOn && teacher.trainedOn.length > 0 && (
              <div className="mt-5 flex items-center gap-2 flex-wrap">
                <span className="text-[12px] font-medium text-muted-foreground">Trained on</span>
                {teacher.trainedOn.map((t) => (
                  <span key={t} className="text-[10px] font-semibold px-2 py-0.5 rounded border border-border text-foreground/80">
                    {t}
                  </span>
                ))}
              </div>
            )}

            <hr className="my-6 border-border" />

            <div className="space-y-3 text-sm text-foreground/80 leading-relaxed">
              {teacher.bio.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>

            {teacher.sampleQuestions && teacher.sampleQuestions.length > 0 && (
              <div className="mt-6">
                <p className="text-[12px] font-medium text-muted-foreground mb-3 flex items-center gap-1.5">
                  Try asking
                </p>
                <div className="flex flex-wrap gap-2">
                  {teacher.sampleQuestions.map((q) => (
                    <span
                      key={q}
                      className="rounded-lg border border-border px-3 py-1.5 text-[13px] text-foreground"
                    >
                      “{q}”
                    </span>
                  ))}
                </div>
              </div>
            )}

            {teacher.specialties && teacher.specialties.length > 0 && (
              <div className="mt-6">
                <p className="text-[12px] font-medium text-muted-foreground mb-3">Specialties</p>
                <div className="flex flex-wrap gap-1.5">
                  {teacher.specialties.map((s) => (
                    <span key={s} className="rounded-md bg-muted px-2 py-0.5 text-[12px] text-foreground">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-6 grid grid-cols-2 gap-4 text-xs">
              {teacher.yearsExperience !== undefined && (
                <div>
                  <p className="text-[12px] font-medium text-muted-foreground mb-1 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> Experience
                  </p>
                  <p className="font-semibold text-foreground">{teacher.yearsExperience}+ years modelled</p>
                </div>
              )}
              {teacher.languages && teacher.languages.length > 0 && (
                <div>
                  <p className="text-[12px] font-medium text-muted-foreground mb-1 flex items-center gap-1">
                    <Languages className="w-3 h-3" /> Languages
                  </p>
                  <p className="font-semibold text-foreground">{teacher.languages.join(' · ')}</p>
                </div>
              )}
            </div>

            {teacher.education && teacher.education.length > 0 && (
              <div className="mt-6">
                <p className="text-[12px] font-medium text-muted-foreground mb-3 flex items-center gap-1">
                  <GraduationCap className="w-3 h-3" /> Pedagogy
                </p>
                <ul className="space-y-1.5 text-xs text-foreground/80">
                  {teacher.education.map((e) => (
                    <li key={e} className="flex items-start gap-2">
                      <span className="w-1 h-1 rounded-full bg-muted-foreground mt-2 shrink-0" />
                      {e}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {teacher.teachingStyle && (
              <div className="mt-6 rounded-xl bg-muted p-4">
                <p className="text-[12px] font-medium text-muted-foreground mb-2">Teaching style</p>
                <p className="text-sm text-foreground/80 leading-relaxed">{teacher.teachingStyle}</p>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
