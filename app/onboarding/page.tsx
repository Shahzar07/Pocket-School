'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ArrowRight, BookOpen, Eye, Headphones, Layers } from 'lucide-react';
import { db } from '@/lib/firebase';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { useAuthSTORE } from '@/hooks/use-auth';
import { toast } from 'sonner';
import { linkChildToParent, createParentVerification, enrollInProgrammeModules, awardSparks, getUser, updateUser, UserProfile } from '@/lib/db';
import { NEUTRAL_LINK } from '@/lib/parent-controls';
import { landingPath, readActiveMode } from '@/lib/account-modes';
import { SIGNUP_GRANT } from '@/lib/sparks';
import { LanguageSwitcher } from '@/components/language-switcher';
import { Timestamp } from 'firebase/firestore';
import { FlowNav } from '@/components/flow/flow-nav';
import { FlowTrail } from '@/components/flow/flow-trail';
import { flowCopy } from '@/lib/flow/copy';
import { LevelMenu } from '@/components/level-menu';
import { levelLabel, placementForLevel, resolveLevel } from '@/lib/levels';
import { PROGRAMMES, NOT_APPLICABLE, assertPlacement, levelsForProgramme, toNamedLevel } from '@/lib/programmes';
import { canonicalLevel } from '@/lib/year-groups';
import { authedFetch } from '@/lib/api-client';

export default function OnboardingPage() {
  const router = useRouter();
  const { user, profile, loading: authLoading } = useAuthSTORE();
  const [step, setStep] = useState(1);
  const [programme, setProgramme] = useState('');
  const [yearGroup, setYearGroup] = useState('');
  const [prefilled, setPrefilled] = useState(false);
  const [learningStyle, setLearningStyle] = useState('');
  const [childEmail, setChildEmail] = useState('');
  const [studentIdField, setStudentIdField] = useState('');
  const [linkLoading, setLinkLoading] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!profile || prefilled) return;
    const next = canonicalLevel(profile.level);
    if (next) {
      const years = levelsForProgramme(next);
      const stored = toNamedLevel(profile.yearGroup ?? '');
      setProgramme(next);
      setYearGroup(years.includes(stored) ? stored : '');
    }
    setPrefilled(true);
  }, [profile, prefilled]);

  if (authLoading) return null;
  if (!user || !profile) {
    if (typeof window !== 'undefined') router.push('/login');
    return null;
  }

  const isParent = profile.role === 'parent';
  const isStudent = profile.role === 'student';

  if (!isStudent && !isParent) {
    if (typeof window !== 'undefined') router.push(landingPath(profile, readActiveMode()));
    return null;
  }

  const yearChoices = levelsForProgramme(programme);

  const completeStudentOnboarding = async () => {
    const resolved = resolveLevel(yearGroup);
    const mapped = resolved ? placementForLevel(resolved) : null;
    if (!resolved) {
      toast.error('Choose a level.');
      return;
    }
    let placement: { level: string; yearGroup: string } | null = null;
    if (mapped) {
      try {
        placement = assertPlacement(programme, mapped.year);
      } catch {
        try {
          placement = assertPlacement(mapped.programme, mapped.year);
        } catch (error) {
          toast.error(error instanceof Error ? error.message : 'Choose a programme and level.');
          return;
        }
      }
    }
    try {
      setLoading(true);
      if (placement) {
        await authedFetch('/api/account/placement', {
          method: 'POST',
          body: JSON.stringify({ programme: placement.level, year: placement.yearGroup }),
        });
      }
      await updateDoc(doc(db, 'users', user.uid), {
        level: placement?.level ?? levelLabel(resolved),
        learningStyle: learningStyle || null,
        yearGroup: placement?.yearGroup ?? levelLabel(resolved),
        updatedAt: serverTimestamp(),
      });
      // The welcome Sparks grant and module enrolment are one-time only:
      // guard on the user doc's onboardedAt so re-running onboarding can't
      // farm the signup grant.
      const freshProfile = await getUser(user.uid);
      const alreadyOnboarded = !!(freshProfile as (UserProfile & { onboardedAt?: unknown }) | null)?.onboardedAt;
      if (!alreadyOnboarded) {
        if (placement?.yearGroup) {
          await enrollInProgrammeModules(user.uid, placement.yearGroup);
        }
        // Every student gets the welcome grant. This used to sit inside the
        // year-group branch, so anyone on GCSE, A-Level or any other pathway
        // started with a zero balance and could not open a single paid format.
        await awardSparks(user.uid, SIGNUP_GRANT, 'admin_grant', 'Welcome bonus');
        const onboardedStamp: Partial<UserProfile> & { onboardedAt: Timestamp } = { onboardedAt: Timestamp.now() };
        await updateUser(user.uid, onboardedStamp);
      }
      toast.success('Welcome to Poket School! 🎉');
      router.push('/dashboard/student');
    } catch {
      toast.error('Failed to save preferences');
    } finally {
      setLoading(false);
    }
  };

  const handleLinkChild = async () => {
    if (!childEmail.trim()) { toast.error("Enter your child's email address"); return; }
    setLinkLoading(true);
    try {
      const result = await linkChildToParent(user.uid, childEmail.trim().toLowerCase(), {
        name: profile.name,
        email: user.email ?? '',
      });
      try {
        await createParentVerification({
          parentId: user.uid,
          parentName: profile.name ?? 'Parent',
          parentEmail: user.email ?? '',
          studentEmail: childEmail.trim().toLowerCase(),
          studentId: studentIdField.trim(),
          status: 'pending',
          createdAt: Timestamp.now(),
        });
      } catch {
        /* Admin review is extra. The child still approves the link. */
      }
      toast.success(result.message || NEUTRAL_LINK);
      setChildEmail('');
      setStudentIdField('');
    } catch {
      toast.error('Could not link account — please try again');
    } finally {
      setLinkLoading(false);
    }
  };

  const completeParentOnboarding = () => {
    toast.success('Your account is ready');
    router.push('/dashboard/parent');
  };

  // ── Parent onboarding ──────────────────────────────────────
  if (isParent) {
    return (
      <div className="relative min-h-screen bg-background flex flex-col items-center justify-center p-4">
        <div className="absolute top-4 end-4 z-20"><LanguageSwitcher /></div>
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-lg"
        >
          <div className="mb-8">
            <h1 className="text-2xl sm:text-[28px] font-medium text-foreground tracking-[-0.02em]">Link your child's account</h1>
            <p className="text-muted-foreground mt-2 text-sm">Ask your child to approve a link, or share an invite code from settings.</p>
          </div>

          <div className="bg-card border border-border rounded-xl p-5 space-y-3 mb-4">
            <Label className="text-[13px] font-medium text-foreground">Child's email address</Label>
            <Input
              type="email"
              placeholder="child@example.com"
              value={childEmail}
              onChange={e => setChildEmail(e.target.value)}
              className="h-10 rounded-lg"
              disabled={linkLoading}
            />
            <Label className="text-[13px] font-medium text-foreground">Child's student ID <span className="text-muted-foreground font-normal">(optional)</span></Label>
            <div className="flex gap-2">
              <Input
                type="text"
                placeholder="STU-2026-001"
                value={studentIdField}
                onChange={e => setStudentIdField(e.target.value)}
                className="h-10 rounded-lg flex-1"
                disabled={linkLoading}
                onKeyDown={e => e.key === 'Enter' && handleLinkChild()}
              />
              <Button onClick={handleLinkChild} disabled={linkLoading} className="rounded-lg h-10 px-4">
                {linkLoading ? '…' : 'Ask them to approve'}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">{NEUTRAL_LINK}</p>
          </div>

          <div className="flex gap-3">
            <Button
              variant="outline"
              className="flex-1 rounded-lg h-10"
              onClick={completeParentOnboarding}
            >
              Skip for now
            </Button>
            <Button
              className="flex-1 rounded-lg h-10 bg-foreground text-background hover:bg-foreground/90"
              onClick={completeParentOnboarding}
            >
              Go to dashboard <ArrowRight className="ml-2 w-4 h-4" />
            </Button>
          </div>
        </motion.div>
      </div>
    );
  }

  // ── Student onboarding ─────────────────────────────────────
  return (
    <div className="relative min-h-screen bg-background flex flex-col items-center px-4">
      <div className="absolute top-4 end-4 z-20"><LanguageSwitcher /></div>
      <div className="flex w-full max-w-2xl flex-1 flex-col pt-12">
        <FlowTrail
          steps={[
            { id: '1', label: flowCopy.programme },
            { id: '2', label: flowCopy.level },
            { id: '3', label: flowCopy.style },
          ]}
          currentId={String(step)}
          onSelect={(id) => setStep(Number(id))}
        />

        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div key="step1" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
              <div className="mb-8 mt-10">
                <h1 className="text-2xl sm:text-[28px] font-medium text-foreground tracking-[-0.02em]">Which programme are you on?</h1>
                <p className="text-muted-foreground mt-2 text-sm">Your year or level depends on the programme.</p>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {PROGRAMMES.map(item => (
                  <button
                    key={item.value}
                    onClick={() => {
                      setProgramme(item.value);
                      setYearGroup('');
                    }}
                    aria-pressed={programme === item.value}
                    className={`h-12 rounded-lg border bg-card px-4 text-left text-sm font-medium text-foreground transition-colors ${
                      programme === item.value
                        ? 'border-foreground shadow-[inset_0_0_0_1px_var(--foreground)]'
                        : 'border-border hover:bg-muted'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div key="step2" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
              <div className="mb-8 mt-10">
                <h1 className="text-2xl sm:text-[28px] font-medium text-foreground tracking-[-0.02em]">Which level are you on?</h1>
                <p className="text-muted-foreground mt-2 text-sm">Your level depends on {programme}.</p>
              </div>
              <LevelMenu ariaLabel="Level" value={yearGroup} onChange={setYearGroup} />
            </motion.div>
          )}

          {step === 3 && (
            <motion.div key="step3" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
              <div className="mb-8 mt-10">
                <h1 className="text-2xl sm:text-[28px] font-medium text-foreground tracking-[-0.02em]">How do you learn best?</h1>
                <p className="text-muted-foreground mt-2 text-sm">Lessons open in the format you pick first. You can change this in settings</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[
                  { id: 'visual', label: 'Visual', desc: 'Mind maps, infographics, slides', icon: Eye },
                  { id: 'auditory', label: 'Auditory', desc: 'Podcasts, audio summaries, discussions', icon: Headphones },
                  { id: 'reading', label: 'Reading and writing', desc: 'Detailed notes, text summaries, glossaries', icon: BookOpen },
                  { id: 'kinesthetic', label: 'Kinesthetic', desc: 'Flashcards, quizzes, practice problems', icon: Layers },
                ].map(ls => (
                  <button
                    key={ls.id}
                    onClick={() => setLearningStyle(ls.id)}
                    aria-pressed={learningStyle === ls.id}
                    className={`flex gap-3 rounded-lg border bg-card p-4 text-left transition-colors ${
                      learningStyle === ls.id
                        ? 'border-foreground shadow-[inset_0_0_0_1px_var(--foreground)]'
                        : 'border-border hover:bg-muted'
                    }`}
                  >
                    <ls.icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden />
                    <span>
                      <span className="block text-sm font-medium text-foreground">{ls.label}</span>
                      <span className="mt-0.5 block text-[13px] text-muted-foreground">{ls.desc}</span>
                    </span>
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <FlowNav
          backDisabled={step <= 1}
          nextDisabled={(step === 1 && !programme) || (step === 2 && !yearGroup) || (step === 3 && (!learningStyle || loading))}
          nextLabel={step === 3 ? (loading ? 'Setting up…' : 'Start learning') : flowCopy.next}
          onBack={() => setStep(step === 3 && yearChoices.length === 1 && yearChoices[0] === NOT_APPLICABLE ? 1 : Math.max(1, step - 1))}
          onNext={() => {
            if (step === 1) setStep(yearChoices.length === 1 && yearChoices[0] === NOT_APPLICABLE ? 3 : 2);
            else if (step === 2) setStep(3);
            else void completeStudentOnboarding();
          }}
        />
      </div>
    </div>
  );
}
