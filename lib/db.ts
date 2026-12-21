import {
  collection, doc, getDoc, getDocs, setDoc, updateDoc, addDoc,
  deleteDoc, query, where, orderBy, limit, serverTimestamp, onSnapshot,
  increment, arrayUnion, arrayRemove, Timestamp, writeBatch, runTransaction, deleteField,
} from 'firebase/firestore';
import { db } from './firebase';
import { ACADEMIC_MONTHLY_ALLOWANCE, UNIT_PASS_REWARD } from './sparks';
import { computeGoalStreak as streakFromGoals } from './insights/goals';
import { authedFetch } from './api-client';
import { isTransientError, sleep } from './net-retry';
import type { Role } from './roles';
import type { OemLicence } from './oem';
import type { AccessPolicy } from './access-policy';
import { coerceDailyGoal } from './goals';
import { escalationFor, limitsForAge } from './study/planner';
import type { InstitutionType } from './enterprise';
import { stripUnitPrefix } from './unit-title';
import { omitUndefined } from './course-builder';
import type { DeletionRequest, InstructorProfile, NotificationPrefs, PayoutDetails, PrivacySettings } from './account-settings';
import {
  NEUTRAL_LINK,
  childPhotoPath,
  defaultChildControls,
  inviteCodeFromBytes,
  normaliseChildControls,
  normalisePaymentMethod,
  parentLinkId,
  pendingLink,
  purchaseNeedsParent,
  withinSparksLimit,
  type ChildControls,
  type PaymentMethod,
} from './parent-controls';
import { requestPush } from './push-client';
import type { PushCategory } from './push';
import type { CertificateAward } from './certificates';
import { isReservedSubdomain, normaliseSubdomain } from './tenant-host';
import { reportContentChange } from './audit/report';

export { isReservedSubdomain, normaliseSubdomain };

export type { Role };

// ─── Types ────────────────────────────────────────────────────

export interface UserProfile {
  name: string;
  email: string;
  /** Name shown in class lists when it differs from the legal name. */
  displayName?: string;
  bio?: string;
  role: Role;
  /** Every role this login holds. The open dashboard is stored in the browser, not here. */
  roles?: Role[];
  /** Set for institution_admin (and optionally members) — scopes what they see. */
  institutionId?: string;
  avatarUrl?: string;
  /** Level name assigned by the academy, such as IGCSE or Primary. */
  academyLevel?: string;
  /** active while the academy pays, grace after leaving, ended when the seat is free. */
  institutionAccess?: 'active' | 'grace' | 'ended';
  /** Academy this person graduated or left. The account stays. */
  alumniOf?: string;
  alumniName?: string;
  alumniGraceEnds?: string;
  /** Day the academy seat was freed. */
  alumniLeftOn?: string;
  /** Fraction off the individual plan, for example 0.15. */
  alumniDiscount?: number;
  alumniPublic?: boolean;
  /** Children linked from a parent account, including children at other academies. */
  parentLinks?: { studentNumber: string; institutionId: string; name: string }[];
  /** Storage path for the profile photo, under media/{uid}/. */
  photoStoragePath?: string;
  level?: string;
  learningStyle?: string;
  interests?: string[];
  xp: number;
  childIds?: string[];
  phone?: string;
  phoneVerified?: boolean;
  yearGroup?: string;
  /** Programme chosen at sign-up. Same value as `level` for students. */
  pathway?: string;
  subscriptionTier?: 'free' | 'academic';
  /** Entitlement tier 0-6. Absent falls back to subscriptionTier via accessTierFor(). */
  accessTier?: number;
  /** Manual allocation strings (alloc:free:*, alloc:marketplace:* and friends). */
  permissions?: string[];
  /** Account lifecycle. Absent means active — existing accounts predate this
   * field and must not be treated as suspended. */
  accountStatus?: 'active' | 'suspended' | 'pending' | 'inactive' | 'banned' | 'deleted';
  /** Why an admin suspended, banned, or deleted the account. */
  statusReason?: string;
  /** Set when an admin soft-deletes the account. Cleared on restore. */
  deletedAt?: number | null;
  /** Staff console role. Custom claims mirror this field. */
  adminRole?: 'super_admin' | 'admin' | 'content_editor' | 'support' | 'finance';
  country?: string;
  timezone?: string;
  /** Display currency code from the pricing table, for example USD or MYR. */
  currency?: string;
  notificationPrefs?: NotificationPrefs;
  privacy?: PrivacySettings;
  /** Teacher public profile. Payout details live in users/{uid}/private/payout. */
  instructor?: InstructorProfile;
  /** Email code at sign-in. Admin MFA is separate and still required for staff. */
  twoFactorEnabled?: boolean;
  /** Milliseconds. Devices whose session started earlier must sign in again. */
  sessionsRevokedAt?: number;
  /** Set by the person. Removal waits until scheduledFor. */
  deletionRequest?: DeletionRequest | null;
  /** Server-set from dateOfBirth. Clients cannot write it. */
  ageTier?: 'under13' | 'teen' | 'adult';
  /** YYYY-MM-DD. Server-set. Clients cannot write it. */
  dateOfBirth?: string;
  /** Male or female. Written through the insights sync so rules can stay unchanged. */
  gender?: 'male' | 'female';
  /** Job title collected when someone registers an academy. */
  jobTitle?: string;
  /** State or region the person chose. Coarse place only. */
  region?: string;
  /** When the person agreed to grouped demographic statistics. */
  demographicConsentAt?: number;
  /** pending until the school approves a join request. Absent means no request. */
  membershipStatus?: 'pending' | 'approved' | 'rejected';
  pendingInstitutionId?: string;
  pendingInstitutionName?: string;
  /** Form teacher notified by "I'm in danger now". Server reads it. */
  formTeacherUid?: string;
  /** Class used to find a form teacher when formTeacherUid is empty. */
  classId?: string;
  lastActiveAt?: Timestamp;
  sparksBalance?: number;
  sparksMonthlyAllowance?: number;
  sparksGrantedAt?: Timestamp;
  /** Preferred UI and lesson language. A short code from `lib/languages.ts`. */
  language?: string;
  /** ISO-like code for where the person is now. */
  currentCountry?: string;
  /** ISO-like code used for alert targeting when they are away. */
  homeCountry?: string;
  /** Server-written. Clients cannot change it. */
  verification?: { tier: number; method: string; verifiedAt: number; verifiedBy: string };
  /** Set with a tier 4 partner review. */
  partnerKind?: 'police' | 'ngo';
  /** YYYY-MM-DD days a lesson was opened, used for the study streak. */
  studyDates?: string[];
  /**
   * Server-issued student number. `PSM-` is a Poket School member with no school.
   * `PS-` is the institution student number, also shown on the staff card.
   * Clients cannot write it.
   */
  studentNumber?: string;
  /** Server-issued code for `referrals/{code}`. Not a coupon and not a reward. */
  referralCode?: string;
  /** Current public card id. Empty after revoke. Server-only. */
  cardShareId?: string;
  /** Adult choice for search indexing. Under-18 cards stay noindex. */
  cardIndexed?: boolean;
  /** Verified parent switch required before an under-13 card can be shared. */
  cardSharing?: boolean;
  /** Server-only standing for the student ID. Clients cannot write it. */
  studentStatus?: { status: 'verified' | 'member'; verifiedAt: number | null; validUntil: number };
  /** Set when an admin approves a partner merchant application. */
  partnerId?: string;
  /** When false, the privacy-safe leaderboard omits this student. */
  shareBoard?: boolean;
  /**
   * School the student typed because it is not a registered institution.
   * This is not a membership and does not set institutionId.
   */
  selfReportedSchool?: {
    name: string;
    key: string;
    country: string;
    state: string;
  };
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type CourseType = 'course' | 'ebook' | 'exam' | 'solutions' | 'paper' | 'bundle';

export interface Course {
  id: string;
  title: string;
  /** Short line under the title on the course page. */
  subtitle?: string;
  description: string;
  ownerId: string;
  ownerName?: string;
  thumbnailUrl?: string;
  status: 'draft' | 'pending_approval' | 'published';
  /** CMS review. Students only see the course once this is published. */
  reviewStatus?: 'draft' | 'in_review' | 'approved' | 'published';
  /** Compact copy of lessons at the last publish, used for the review diff. */
  publishedSnapshot?: {
    at: number;
    lessons: { id: string; moduleTitle: string; title: string; body: string; quizCount: number; imageCount: number }[];
  };
  subject?: string;
  type?: CourseType;
  price?: number;
  currency?: string;
  level?: string;
  category?: string;
  /** Language code for the course, for example `en` or `ms`. */
  language?: string;
  isPublic?: boolean;
  whatYouLearn?: string[];
  requirements?: string[];
  tags?: string[];
  workbookUrl?: string;
  sowDocUrl?: string;
  enrollmentCount?: number;
  durationHours?: number;
  previewUrl?: string;
  /** Immutable copyright_signatures document for this course. */
  copyrightSignatureId?: string;
  /** Entitlement gate 1 — minimum access tier (0-6). Absent values are derived
   * from `level` and `kind` by courseMinTier(), so existing courses keep working. */
  minTier?: number;
  /** Entitlement gate 2 — how this course is paid for. Derived by
   * coursePriceType() when absent. */
  priceType?: 'FREE' | 'FREE_PREVIEW' | 'SUBSCRIPTION_INCLUDED' | 'MARKETPLACE_PURCHASE' | 'INSTITUTION_ALLOCATED' | 'COUPON_SCHOLARSHIP' | 'SPARKS_UNLOCK';
  /** Opening lessons that are free to everyone. Defaults to 1 on paid courses. */
  freePreviewCount?: number;
  /** Content type used by checkEntitlement(). */
  contentType?: string;
  /** Content format template id — the shape AI generation follows for this
   * course. See lib/content-templates.ts. Lessons may override it. */
  contentTemplateId?: string;
  /** Curriculum tier for AI generation (tier1-tier4). Absent = auto-detect
   * from subject and year level. See lib/curriculum-tiers.ts. */
  curriculumTier?: string;
  /** Tier 2 subject type, Tier 3 assessment style, Tier 4 law stage. */
  tierSubjectType?: string;
  tierLawStage?: string;
  tierAssessmentStyle?: string;
  /** True when an admin overrode the auto-detected tier. */
  tierOverridden?: boolean;
  /** Marketplace revenue split, when teacher-created. */
  revenueSplit?: { teacher: number; platform: number };
  /** Discriminator: absent or 'marketplace' = teacher/marketplace course. 'curriculum' = a
   * Programme Module (one subject for one academic year), organised into Units (the
   * `modules` subcollection) and Lessons. */
  kind?: 'marketplace' | 'curriculum';
  programmeId?: string;
  yearGroup?: string;
  academicYear?: string;
  // ── Content Builder publish & allocation controls ──
  publishScope?: 'institution' | 'public' | 'marketplace';
  institutionId?: string;
  marketplaceApproved?: boolean;
  /** Super admin placement. Featured spots are a subset of an approved marketplace listing. */
  featured?: boolean;
  placement?: {
    marketplace: 'hidden' | 'pending' | 'approved' | 'rejected';
    featured: boolean;
    core: boolean;
    levels: string[];
    institutionIds: string[];
    /** Higher numbers lead the featured carousel. */
    priority?: number;
    featuredFrom?: string;
    featuredUntil?: string;
    /** Set when an admin merges this course into another. The document stays. */
    mergedInto?: string;
  };
  /** Mean of real course reviews. Absent until a review exists. */
  ratingAverage?: number;
  ratingCount?: number;
  libraryApproved?: boolean;
  /** subscription, a_la_carte, or both. Absent keeps the older catalogue rules. */
  accessMode?: 'subscription' | 'a_la_carte' | 'both';
  visibility?: 'core' | 'institution' | 'marketplace' | 'legacy' | '';
  allocatedInstitutionIds?: string[];
  allocatedGroups?: string[];
  allowComments?: boolean;
  /** Stored course switch. Older documents use this field name. */
  enableLyra?: boolean;
  enableEtLive?: boolean;
  notifyOnPublish?: boolean;
  timedAssessmentMode?: boolean;
  accessOverride?: { pricePerInstitution?: number; expiryDate?: string; sparksOverride?: number };
  /** Who may see this product. Absent means the older public/signed-in rules. */
  audiences?: ('students' | 'teachers' | 'parents' | 'institutions' | 'all' | 'marketplace')[];
  /** Richer include, exclude, schedule and quota. When set, it decides access. */
  accessPolicy?: AccessPolicy;
  /** Every chosen audience, person, class, parent, and institution. Any match can see this. */
  targets?: string[];
  /** Class ids copied from `class:` targets so security rules can match a cohort. */
  classIds?: string[];
  viewCount?: number;
  completionCount?: number;
  /** Sum of recorded purchase amounts, in the product currency. */
  revenueTotal?: number;
  /** Manual order in the CMS. Absent sorts after numbered rows. */
  order?: number;
  /**
   * Download switch for this product.
   * Absent follows tier and allocation. true forces downloads on. false forces them off.
   */
  downloadsEnabled?: boolean;
  /** Unit test pass mark for every module in this course. Default 70. A module can override it. */
  unitTestPassMark?: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

/** When `Course.kind === 'curriculum'`, each Module doc represents a curriculum "Unit"
 * (one term block, ~10 hours, 7 lessons + 1 mastery quiz). */
export interface Module {
  id: string;
  title: string;
  description?: string;
  courseId: string;
  order: number;
  unitNumber?: number;
  term?: string;
  masteryThreshold?: number;
  /** Overrides the course unit-test pass mark for this module only. */
  unitTestPassMark?: number;
  estimatedHours?: number;
  sparkBudget?: number;
}

/** A localized title and lesson body. English stays on `title` and `aiOutputs.text`. */
export interface LessonLocalization {
  title?: string;
  text?: string;
  source?: 'manual' | 'ai';
}

export interface Lesson {
  id: string;
  title: string;
  moduleId: string;
  courseId: string;
  order: number;
  contentSources?: { type: 'text' | 'url'; value: string }[];
  aiOutputs?: AiOutputs;
  status?: 'draft' | 'in_review' | 'approved' | 'published' | 'archived';
  lessonNumber?: number;
  objectiveCodes?: string[];
  isUnitQuiz?: boolean;
  briefPrompt?: string;
  teacherNotes?: string;
  reviewedBy?: string;
  reviewedAt?: Timestamp;
  createdAt?: Timestamp;
  // ── Content Builder fields (all optional; older docs unaffected) ──
  lessonType?: 'lesson' | 'video' | 'assignment' | 'assessment' | 'live' | 'resource' | 'unit_test';
  /** Course final assessment. A pass here can award a certificate only when every unit is also passed. */
  finalAssessment?: boolean;
  bloomsLevel?: string;
  durationMinutes?: number;
  marks?: number;
  objectives?: { text: string; bloom: string }[];
  activity?: {
    title?: string; type?: string; instructions?: string;
    marks?: number; bloom?: string; modelAnswer?: string;
    /** Optional multiple-intelligence tag. */
    intelligence?: string;
  };
  /** Version A and Version B papers for a unit test lesson. */
  unitTest?: import('./unit-test').UnitTestContent;
  /** Mind map, comic, infographic, revision poster, gallery, and audio chant blocks. */
  visualBlocks?: import('./visual-blocks').VisualBlock[];
  assignmentConfig?: {
    title?: string; submissionType?: string; dueInDays?: number;
    totalMarks?: number; passMark?: number; latePolicy?: string; brief?: string;
    bloom?: string;
    rubric?: { criterion: string; descriptor: string; marks: number; bloom?: string }[];
  };
  assessmentConfig?: {
    kind?: 'chapter_test' | 'unit_assessment' | 'mock_exam';
    title?: string; totalMarks?: number; timeAllowedMinutes?: number;
    passThreshold?: number; attempts?: number; certificateOnPass?: boolean;
    sections?: {
      bloom: string; description: string; marks: number;
      markScheme?: string; level3?: string; level2?: string; level1?: string;
    }[];
  };
  videoConfig?: {
    type?: 'ai' | 'voiceover' | 'embed';
    embedUrl?: string;
    prompt?: string;
    /** Download URLs for scene pictures, in scene order. Never data-URLs. */
    sceneImages?: string[];
  };
  visibility?: 'all' | 'teacher_only' | 'scheduled';
  releaseDate?: Timestamp;
  prerequisite?: 'none' | 'previous_lesson' | 'pass_chapter_quiz' | 'teacher_approval';
  accessibility?: {
    captions?: boolean; audioDescription?: boolean; mobileOptimised?: boolean;
    offlineAvailable?: boolean; dyslexicFont?: boolean;
  };
  /** Which builder blocks this lesson shows, in order. */
  blocksOrder?: string[];
  /** Overrides the course's content template for this lesson only. */
  contentTemplateId?: string;
  /** Overrides the course's curriculum tier for this lesson only. */
  curriculumTier?: string;
  tierSubjectType?: string;
  tierLawStage?: string;
  tierAssessmentStyle?: string;
  tierOverridden?: boolean;
  /** Audit trail of builder actions, newest first (capped client-side). */
  history?: { label: string; actor: string; at: Timestamp; action?: string }[];
  /** Localized copies of the lesson title and body, keyed by language code. */
  localizations?: Record<string, LessonLocalization>;
  /** Pictures staged on this lesson. Alt text is required before one is placed in the body. */
  mediaLibrary?: LessonMediaAsset[];
  /** Per-block generator state. A queued or generating job older than three minutes is shown as failed. */
  generationJobs?: Record<string, { status: 'queued' | 'generating' | 'done' | 'failed'; error?: string; updatedAt: number }>;
}

/** A picture waiting in the lesson Image or Illustration block. */
export interface LessonMediaAsset {
  id: string;
  src: string;
  alt: string;
  caption?: string;
  width: number;
  height: number;
  fullBleed?: boolean;
  storagePath?: string;
}

export interface AiOutputs {
  text?: string;
  flashcards?: { question: string; answer: string; bloom?: string }[];
  quiz?: {
    question: string; options: string[]; answer: string; explanation?: string;
    objectiveCode?: string; sourceLessonId?: string; bloom?: string;
  }[];
  slides?: { title: string; bullets: string[] }[];
  notes?: string;
  summary?: string;
  problems?: string;
  glossary?: { term: string; definition: string }[];
  /** Hand-authored terms. Glossary generation must not replace these. */
  vocabulary?: { term: string; definition: string }[];
  mindmap?: string;
  infographic?: string;
  videoScript?: string;
  audioScript?: string;
  image?: LessonVisual;
  illustration?: LessonVisual;
}

/** A picture placed with the lesson text. Stored on the lesson, shown to students with the text. */
export interface LessonVisual {
  url: string;
  caption?: string;
  alt?: string;
  placement?: 'before' | 'after';
  source?: 'upload' | 'ai';
}

export interface Enrollment {
  studentId: string;
  courseId: string;
  progress: number;
  completedLessons: string[];
  /** Published lessons in the course. Set on the parent overview, not stored on the enrollment. */
  publishedLessons?: number;
  /** lessonId -> list of unlocked AiOutputs format keys (curriculum Sparks economy) */
  unlockedFormats?: Record<string, string[]>;
  enrolledAt?: Timestamp;
  /** Set when this enrolment is a timed trial rather than a purchase. */
  trial?: boolean;
  /** Last lesson the learner opened, so My Courses can resume it. */
  lastLessonId?: string;
  bookmarkedLessons?: string[];
  /** lessonId -> millis when the learner last completed that lesson, including a review. */
  lessonCompletedAt?: Record<string, number>;
  /** unitId -> pass recorded by the server after a unit test. */
  unitProgress?: Record<string, { passed: boolean; score: number; lessonId: string; passedAt: number }>;
  /** Next module ids unlocked by a passed unit test. */
  unlockedUnitIds?: string[];
}

export interface Badge {
  id: string;
  userId: string;
  type: string;
  name: string;
  description: string;
  icon: string;
  awardedAt?: Timestamp;
}

export interface Message {
  id: string;
  fromId: string;
  fromName: string;
  fromRole: string;
  toId: string;
  subject: string;
  body: string;
  read: boolean;
  studentId?: string;
  sentAt?: Timestamp;
}

export interface Institution {
  id: string;
  name: string;
  domain?: string;
  adminId?: string;
  studentCount: number;
  teacherCount: number;
  status: 'active' | 'pending' | 'suspended';
  createdAt?: Timestamp;
  type?: InstitutionType;
  /** ISO 3166-1 alpha-2. */
  country?: string;
  /** Subdivision used by the self-join dropdown. */
  state?: string;
  /** Super admin lists the academy for Independent vs institution signup. */
  listedForSelfJoin?: boolean;
  /** Academy admin opts this name onto the public homepage school strip. */
  showOnSchoolStrip?: boolean;
  plan?: 'starter' | 'team' | 'enterprise' | 'oem';
  /** Set on a sub-academy. Data stays in this institution's own subcollections. */
  parentInstitutionId?: string;
  isolateData?: boolean;

  /** White-label: the host label this institution is served under, e.g.
   * "kolej-utama" for kolej-utama.poketschool.ai. Lowercase, unique. */
  subdomain?: string;
  /** White-label branding. Absent values fall back to Poket School's own. */
  branding?: {
    displayName?: string;
    logoUrl?: string;
    /** CSS colour applied to the accent, e.g. "#f5c451". */
    primaryColor?: string;
    secondaryColor?: string;
    tagline?: string;
    /** Footer line on the student ID. Falls back to certificateFooter. */
    motto?: string;
    /** Letters in the ID seal, such as PS. */
    monogram?: string;
    /** Hide "Powered by Poket School" for institutions on a plan that allows it. */
    hidePoweredBy?: boolean;
    /** Name on invitation emails. Falls back to the academy name. */
    emailFromName?: string;
    /** Name printed on certificates. Falls back to the academy name. */
    certificateIssuer?: string;
    certificateFooter?: string;
    fontId?: string;
    faviconUrl?: string;
    loginHeadline?: string;
    loginBody?: string;
    /**
     * Public branded login. False hides it. True shows it.
     * Absent keeps academies that already have a subdomain on their login page.
     */
    loginPublished?: boolean;
    inviteSubject?: string;
    inviteBody?: string;
    mobileAppName?: string;
    mobileIconUrl?: string;
    splashColor?: string;
  };
  /** A hostname the school owns, such as learn.kolej.example. */
  customDomain?: string;
  customDomainStatus?: 'manual' | 'pending' | 'verified' | 'active' | 'error';
  customDomainMessage?: string;
  /** Older host labels that redirect to `subdomain`. */
  previousSubdomains?: string[];
  signupPolicy?: 'open' | 'invite' | 'domain';
  allowedEmailDomains?: string[];
  /** Hosts that match an email for domain join. A leading @ is stripped. */
  domains?: string[];
  /** Single verification mode. Absent keeps the combined roster, code, and domain checks. */
  joinPolicy?: 'open' | 'invite' | 'domain' | 'code' | 'roster' | 'manual';
  catalogueVisibility?: 'private' | 'curated' | 'public';
  publicCatalogueIds?: string[];
  defaultLocale?: string;
  require2fa?: boolean;
  passwordMinLength?: number;
  passwordRequireSymbol?: boolean;
  sessionTimeoutMinutes?: number;
  features?: Record<string, boolean>;
  /**
   * False while a newly approved admin is still on the setup checklist.
   * Absent means an academy that predates the checklist and opens the dashboard.
   */
  setupComplete?: boolean;
  /** pending_payment sends a new admin back to checkout until the academy is paid or held. */
  billingPhase?: 'pending_payment' | 'active' | 'grace' | 'suspended';
  reviewHold?: boolean;
  reviewReasons?: string[];
  organisationSize?: string;
  planId?: string;
  accessMode?: 'subscription' | 'a_la_carte';
  programmeIds?: string[];
  leaderboardVisible?: 'academy' | 'group' | 'off';
  leaderboard?: { rank: number; name: string; points: number }[];
  publishedPages?: { slug: string; title: string; body: string }[];
}

export interface LiveClass {
  id: string;
  title: string;
  teacherId: string;
  teacherName?: string;
  courseId: string;
  scheduledAt: Timestamp;
  joinUrl?: string;
  status: 'scheduled' | 'live' | 'ended';
}

export interface LessonNote {
  userId: string;
  lessonId: string;
  content: string;
  updatedAt?: Timestamp;
}

// ─── Curriculum / Sparks / Mastery ─────────────────────────────

export interface Programme {
  id: string;
  name: string;
  description?: string;
  yearGroups: string[];
  subjects: string[];
  requiredTier: 'free' | 'academic';
  status: 'active' | 'draft';
  /** Manual order in the CMS. Absent sorts after numbered rows. */
  order?: number;
  createdAt?: Timestamp;
}

export interface SparkTransaction {
  id: string;
  amount: number;
  type: 'allowance' | 'unlock' | 'earn' | 'admin_grant' | 'ai_studio' | 'study';
  format?: string;
  courseId?: string;
  lessonId?: string;
  balanceAfter: number;
  note?: string;
  createdAt?: Timestamp;
}

export interface UnitQuizAttempt {
  id: string;
  studentId: string;
  studentName?: string;
  courseId: string;
  unitId: string;
  lessonId: string;
  attemptNumber: number;
  score: number;
  total: number;
  /** Marks available. Same value as `marksMax` and `total` on a unit test. */
  maxScore?: number;
  percentage: number;
  passed: boolean;
  timeTakenSeconds: number;
  /** Set on a unit test attempt. Mastery quizzes omit it. */
  kind?: 'unit_test';
  /** A on attempt 1, B on attempt 2, then alternating. */
  version?: 'A' | 'B';
  marksAwarded?: number;
  marksMax?: number;
  responses: {
    questionIndex: number;
    question: string;
    objectiveCode?: string;
    sourceLessonId?: string;
    lessonId?: string;
    selected: string;
    correct: boolean;
    marks?: number;
    marksAwarded?: number;
    bloom?: string;
  }[];
  weakestObjective?: string;
  recommendedLessonIds?: string[];
  startedAt?: Timestamp;
  completedAt?: Timestamp;
  /** Present when the server counted this pass toward the module. */
  counted?: boolean;
  certificate?: CertificateAward | null;
}

// ─── User ─────────────────────────────────────────────────────

export async function getUser(uid: string): Promise<UserProfile | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? (snap.data() as UserProfile) : null;
}

export async function updateUser(uid: string, data: Partial<UserProfile>) {
  await updateDoc(doc(db, 'users', uid), { ...omitUndefined(data), updatedAt: serverTimestamp() });
}

const CLEARABLE_PROFILE_FIELDS = ['avatarUrl', 'photoStoragePath', 'deletionRequest'] as const;

export async function clearUserFields(uid: string, fields: readonly (typeof CLEARABLE_PROFILE_FIELDS)[number][]) {
  const patch: Record<string, ReturnType<typeof deleteField>> = {};
  for (const field of fields) {
    if (CLEARABLE_PROFILE_FIELDS.includes(field)) patch[field] = deleteField();
  }
  await updateDoc(doc(db, 'users', uid), { ...patch, updatedAt: serverTimestamp() });
}

export async function savePayoutDetails(uid: string, payout: PayoutDetails): Promise<void> {
  await setDoc(doc(db, 'users', uid, 'private', 'payout'), { ...payout, updatedAt: serverTimestamp() });
}

export async function getPayoutDetails(uid: string): Promise<PayoutDetails | null> {
  const snap = await getDoc(doc(db, 'users', uid, 'private', 'payout'));
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    method: data.method === 'paypal' || data.method === 'bank' ? data.method : 'none',
    email: typeof data.email === 'string' ? data.email : '',
    accountName: typeof data.accountName === 'string' ? data.accountName : '',
    bankName: typeof data.bankName === 'string' ? data.bankName : '',
    accountLast4: typeof data.accountLast4 === 'string' ? data.accountLast4 : '',
  };
}

export async function getUserByEmail(email: string): Promise<{ id: string; data: UserProfile } | null> {
  const q = query(collection(db, 'users'), where('email', '==', email), limit(1));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const d = snap.docs[0];
  return { id: d.id, data: d.data() as UserProfile };
}

export async function getTopStudentsByXp(count = 10): Promise<{ id: string; data: UserProfile }[]> {
  const q = query(collection(db, 'users'), where('role', '==', 'student'), orderBy('xp', 'desc'), limit(count));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, data: d.data() as UserProfile }));
}

// ─── Courses ──────────────────────────────────────────────────

export async function getAllPublishedCourses(): Promise<Course[]> {
  const q = query(collection(db, 'courses'), where('status', '==', 'published'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Course));
}

export async function getTeacherCourses(teacherId: string): Promise<Course[]> {
  const q = query(collection(db, 'courses'), where('ownerId', '==', teacherId));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Course));
}

export async function getCourse(courseId: string): Promise<Course | null> {
  const snap = await getDoc(doc(db, 'courses', courseId));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as Course) : null;
}

export async function createCourse(data: Omit<Course, 'id'> & { platformSeed?: boolean }): Promise<string> {
  const copyrightSignatureId = data.copyrightSignatureId?.trim() || '';
  const { platformSeed: _seed, copyrightSignatureId: _signature, ...rest } = data;
  const ref = await addDoc(collection(db, 'courses'), {
    ...omitUndefined(rest),
    ...(copyrightSignatureId ? { copyrightSignatureId } : {}),
    enrollmentCount: data.enrollmentCount ?? 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

// ─── Modules & Lessons ────────────────────────────────────────

async function readModulesWithLessons(courseId: string): Promise<{ module: Module; lessons: Lesson[] }[]> {
  const modSnap = await getDocs(
    query(collection(db, 'courses', courseId, 'modules'), orderBy('order'))
  );
  return Promise.all(modSnap.docs.map(async (modDoc) => {
    const module = { id: modDoc.id, ...modDoc.data() } as Module;
    const lesSnap = await getDocs(
      query(collection(db, 'courses', courseId, 'modules', modDoc.id, 'lessons'), orderBy('order'))
    );
    const lessons = lesSnap.docs.map(d => ({ id: d.id, ...d.data() } as Lesson));
    return { module, lessons };
  }));
}

export async function getModulesWithLessons(courseId: string): Promise<{ module: Module; lessons: Lesson[] }[]> {
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await readModulesWithLessons(courseId);
    } catch (error) {
      last = error;
      const code = String((error as { code?: string })?.code ?? '');
      // A rules denial or a missing index is not a dropped connection.
      // Students hit the denial whenever a lesson still stores aiOutputs.
      const structural = code.includes('permission-denied') || code.includes('failed-precondition');
      if (structural) break;
      if (!isTransientError(error) || attempt === 2) break;
      await sleep(400 * 2 ** attempt);
    }
  }
  const code = String((last as { code?: string })?.code ?? '');
  const structural = code.includes('permission-denied') || code.includes('failed-precondition');
  if (!structural) throw last;
  const data = await authedFetch(`/api/platform/course-outline?courseId=${encodeURIComponent(courseId)}`);
  return (data.modules as { module: Module; lessons: Lesson[] }[] | undefined) ?? [];
}

export async function getLesson(courseId: string, moduleId: string, lessonId: string): Promise<Lesson | null> {
  const snap = await getDoc(doc(db, 'courses', courseId, 'modules', moduleId, 'lessons', lessonId));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as Lesson) : null;
}

export async function getLessonByIds(courseId: string, lessonId: string): Promise<{ lesson: Lesson; moduleId: string } | null> {
  // Search across all modules for the lesson
  const modSnap = await getDocs(collection(db, 'courses', courseId, 'modules'));
  for (const modDoc of modSnap.docs) {
    const lesSnap = await getDoc(doc(db, 'courses', courseId, 'modules', modDoc.id, 'lessons', lessonId));
    if (lesSnap.exists()) {
      return { lesson: { id: lesSnap.id, ...lesSnap.data() } as Lesson, moduleId: modDoc.id };
    }
  }
  return null;
}

export async function saveAiOutputsToLesson(
  courseId: string, moduleId: string, lessonId: string, aiOutputs: AiOutputs
) {
  const { withBloomTags } = await import('./insights/analytics');
  await updateDoc(doc(db, 'courses', courseId, 'modules', moduleId, 'lessons', lessonId), {
    aiOutputs: withBloomTags(aiOutputs),
    status: 'published',
    updatedAt: serverTimestamp(),
  });
}

export async function createModule(courseId: string, data: Omit<Module, 'id'>): Promise<string> {
  const title = stripUnitPrefix(data.title, data.unitNumber);
  const ref = await addDoc(collection(db, 'courses', courseId, 'modules'), {
    ...omitUndefined(data),
    title,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function nextLessonOrder(courseId: string, moduleId: string): Promise<number> {
  const lessons = collection(db, 'courses', courseId, 'modules', moduleId, 'lessons');
  const last = await getDocs(query(lessons, orderBy('order', 'desc'), limit(1)));
  return (Number(last.docs[0]?.data().order) || 0) + 1;
}

export async function createLesson(courseId: string, moduleId: string, data: Omit<Lesson, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'courses', courseId, 'modules', moduleId, 'lessons'), {
    ...omitUndefined(data), createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  reportContentChange({
    action: 'content.edit',
    targetType: 'lesson',
    targetId: `${courseId}/${moduleId}/${ref.id}`,
    targetLabel: data.title,
    after: { title: data.title, status: data.status },
  });
  return ref.id;
}

export async function updateUnit(courseId: string, unitId: string, data: Partial<Module> | Record<string, unknown>): Promise<void> {
  await updateDoc(doc(db, 'courses', courseId, 'modules', unitId), omitUndefined(data as Record<string, unknown>) as Record<string, unknown>);
}

export async function updateLesson(courseId: string, moduleId: string, lessonId: string, data: Partial<Lesson>): Promise<void> {
  const clean = omitUndefined(data);
  await updateDoc(doc(db, 'courses', courseId, 'modules', moduleId, 'lessons', lessonId), {
    ...clean, updatedAt: serverTimestamp(),
  });
  const published = clean.status === 'published';
  reportContentChange({
    action: published ? 'content.publish' : 'content.edit',
    targetType: 'lesson',
    targetId: `${courseId}/${moduleId}/${lessonId}`,
    targetLabel: typeof clean.title === 'string' ? clean.title : lessonId,
    after: clean,
  });
}

/**
 * Move a lesson into another unit without changing its id, so progress and
 * bookmarks that point at the lesson keep working.
 */
export async function moveLessonToUnit(
  courseId: string,
  fromUnitId: string,
  toUnitId: string,
  lessonId: string,
  order: number,
  lessonNumber: number,
): Promise<void> {
  if (fromUnitId === toUnitId) {
    await updateLesson(courseId, fromUnitId, lessonId, { order, lessonNumber, moduleId: toUnitId });
    return;
  }
  const fromRef = doc(db, 'courses', courseId, 'modules', fromUnitId, 'lessons', lessonId);
  const snap = await getDoc(fromRef);
  if (!snap.exists()) throw new Error('Lesson not found');
  await setDoc(doc(db, 'courses', courseId, 'modules', toUnitId, 'lessons', lessonId), {
    ...snap.data(),
    moduleId: toUnitId,
    order,
    lessonNumber,
    updatedAt: serverTimestamp(),
  });
  await deleteDoc(fromRef);
}

export async function deleteLesson(courseId: string, moduleId: string, lessonId: string): Promise<void> {
  await deleteDoc(doc(db, 'courses', courseId, 'modules', moduleId, 'lessons', lessonId));
  reportContentChange({
    action: 'content.delete',
    targetType: 'lesson',
    targetId: `${courseId}/${moduleId}/${lessonId}`,
  });
}

/**
 * Delete a unit and every lesson inside it.
 *
 * Cascades rather than refusing, unlike deleteProgramme: a lesson is only ever
 * reachable through its unit, so deleting the unit alone would strand the
 * lesson documents in Firestore where nothing can list or remove them.
 * Returns how many lessons went with it, for the confirmation message.
 */
export async function deleteUnit(courseId: string, unitId: string): Promise<number> {
  const lessonsRef = collection(db, 'courses', courseId, 'modules', unitId, 'lessons');
  const snap = await getDocs(lessonsRef);
  const batch = writeBatch(db);
  snap.docs.forEach(d => batch.delete(d.ref));
  batch.delete(doc(db, 'courses', courseId, 'modules', unitId));
  await batch.commit();
  return snap.size;
}

/**
 * Delete a curriculum subject with all of its units and lessons.
 *
 * Same reasoning as deleteUnit — units and lessons live only inside the
 * subject. Batched in chunks because a Firestore write batch caps at 500
 * operations and a full subject can exceed that.
 */
export async function deleteCurriculumSubject(
  courseId: string,
): Promise<{ units: number; lessons: number }> {
  const unitsSnap = await getDocs(collection(db, 'courses', courseId, 'modules'));

  const refs: ReturnType<typeof doc>[] = [];
  let lessons = 0;
  for (const unit of unitsSnap.docs) {
    const lessonsSnap = await getDocs(collection(db, 'courses', courseId, 'modules', unit.id, 'lessons'));
    lessons += lessonsSnap.size;
    lessonsSnap.docs.forEach(l => refs.push(l.ref));
    refs.push(unit.ref);
  }
  refs.push(doc(db, 'courses', courseId));

  const CHUNK = 400; // under the 500-op batch limit, with headroom
  for (let i = 0; i < refs.length; i += CHUNK) {
    const batch = writeBatch(db);
    refs.slice(i, i + CHUNK).forEach(r => batch.delete(r));
    await batch.commit();
  }

  return { units: unitsSnap.size, lessons };
}

/** Unit and lesson counts for a subject — shown before a destructive delete. */
export async function getCurriculumSubjectSize(
  courseId: string,
): Promise<{ units: number; lessons: number }> {
  const unitsSnap = await getDocs(collection(db, 'courses', courseId, 'modules'));
  let lessons = 0;
  for (const unit of unitsSnap.docs) {
    const snap = await getDocs(collection(db, 'courses', courseId, 'modules', unit.id, 'lessons'));
    lessons += snap.size;
  }
  return { units: unitsSnap.size, lessons };
}

export async function duplicateLesson(courseId: string, moduleId: string, lesson: Lesson): Promise<string> {
  const { id: _id, ...rest } = lesson;
  const ref = await addDoc(collection(db, 'courses', courseId, 'modules', moduleId, 'lessons'), {
    ...rest,
    title: `${lesson.title} (copy)`,
    status: 'draft',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

// ─── Programmes & Curriculum Modules ───────────────────────────

export async function getProgrammes(): Promise<Programme[]> {
  const snap = await getDocs(query(collection(db, 'programmes'), orderBy('name')));
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Programme));
}

export async function createProgramme(data: Omit<Programme, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'programmes'), { ...data, createdAt: serverTimestamp() });
  return ref.id;
}

export async function updateProgramme(id: string, data: Partial<Programme>): Promise<void> {
  await updateDoc(doc(db, 'programmes', id), data as Record<string, unknown>);
}

/** How many curriculum subjects sit under a programme. */
export async function countProgrammeSubjects(programmeId: string): Promise<number> {
  const snap = await getDocs(query(collection(db, 'courses'), where('programmeId', '==', programmeId)));
  return snap.size;
}

/**
 * Delete a programme.
 *
 * Refuses while subjects still reference it — deleting anyway would leave
 * those subjects pointing at a programme that no longer exists, and they would
 * silently vanish from every level listing with no way to find them again.
 * Move or delete the subjects first.
 */
export class ProgrammeInUseError extends Error {
  readonly subjects: { id: string; title: string }[];
  constructor(subjects: { id: string; title: string }[]) {
    const names = subjects.map((s) => s.title).join(', ');
    super(
      `This programme still has ${subjects.length} subject${subjects.length === 1 ? '' : 's'}: ${names}. Reassign them before deleting.`,
    );
    this.name = 'ProgrammeInUseError';
    this.subjects = subjects;
  }
}

export async function listProgrammeSubjects(programmeId: string): Promise<{ id: string; title: string }[]> {
  const snap = await getDocs(query(collection(db, 'courses'), where('programmeId', '==', programmeId)));
  return snap.docs.map((d) => ({
    id: d.id,
    title: (d.data().title as string) || (d.data().subject as string) || 'Untitled subject',
  }));
}

export async function deleteProgramme(id: string): Promise<void> {
  const subjects = await listProgrammeSubjects(id);
  if (subjects.length > 0) throw new ProgrammeInUseError(subjects);
  await deleteDoc(doc(db, 'programmes', id));
}

/** Curriculum "Modules" are Course docs with kind === 'curriculum' (one subject for one
 * level). Optionally filter to a specific level for the student dashboard. */
export async function getCurriculumModules(yearGroup?: string): Promise<Course[]> {
  const clauses = [where('kind', '==', 'curriculum'), where('status', '==', 'published')];
  if (yearGroup) clauses.push(where('yearGroup', '==', yearGroup));
  const snap = await getDocs(query(collection(db, 'courses'), ...clauses));
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Course));
}

/** All curriculum modules regardless of status, for the admin CMS. */
export async function getAllCurriculumModules(): Promise<Course[]> {
  const snap = await getDocs(query(collection(db, 'courses'), where('kind', '==', 'curriculum')));
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Course));
}

export async function createCurriculumModule(data: Omit<Course, 'id' | 'kind'>): Promise<string> {
  return createCourse({ ...data, kind: 'curriculum' });
}

// ─── Enrollments ──────────────────────────────────────────────

export async function getEnrolledCourses(studentId: string): Promise<{ course: Course; enrollment: Enrollment }[]> {
  const allCourses = await getAllPublishedCourses();
  const results: { course: Course; enrollment: Enrollment }[] = [];
  for (const course of allCourses) {
    const snap = await getDoc(doc(db, 'courses', course.id, 'enrollments', studentId));
    if (snap.exists()) {
      results.push({ course, enrollment: snap.data() as Enrollment });
    }
  }
  return results;
}

export async function enrollStudent(studentId: string, courseId: string, opts?: { trial?: boolean }) {
  const ref = doc(db, 'courses', courseId, 'enrollments', studentId);
  const courseRef = doc(db, 'courses', courseId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists()) return;
    const courseSnap = await tx.get(courseRef);
    const policy = courseSnap.exists() ? courseSnap.data().accessPolicy as AccessPolicy | undefined : undefined;
    const limit = policy?.seatLimit ?? 0;
    const used = policy?.seatsUsed ?? 0;
    if (limit > 0 && used >= limit) throw new Error('No seats left');
    tx.set(ref, {
      studentId,
      courseId,
      progress: 0,
      completedLessons: [],
      enrolledAt: serverTimestamp(),
      ...(opts?.trial ? { trial: true } : {}),
    });
    if (limit > 0) {
      tx.update(courseRef, { 'accessPolicy.seatsUsed': used + 1 });
    }
  });
}

/** Enrols a student in every published curriculum module for their level. */
export async function getEnrollment(studentId: string, courseId: string): Promise<Enrollment | null> {
  const snap = await getDoc(doc(db, 'courses', courseId, 'enrollments', studentId));
  return snap.exists() ? (snap.data() as Enrollment) : null;
}

export async function enrollInProgrammeModules(studentId: string, yearGroup: string): Promise<void> {
  const modules = await getCurriculumModules(yearGroup);
  for (const m of modules) {
    await enrollStudent(studentId, m.id);
  }
}

export async function markLessonComplete(
  studentId: string, courseId: string, lessonId: string, xpReward = 50, _sparksReward = 0
): Promise<{ accepted?: boolean; already?: boolean; certificate?: CertificateAward | null }> {
  void studentId;
  void _sparksReward;
  const data = await authedFetch('/api/platform/progress-complete', {
    method: 'POST',
    body: JSON.stringify({ courseId, lessonId, xpReward }),
  });
  return data as { accepted?: boolean; already?: boolean; certificate?: CertificateAward | null };
}

// ─── Sparks Wallet ────────────────────────────────────────────

/**
 * Atomically spend Sparks to unlock one content format on a curriculum lesson.
 * Idempotent: if the format is already unlocked, no charge is made.
 * Throws Error('INSUFFICIENT_SPARKS') when the balance can't cover the cost.
 * Returns the balance after the transaction.
 */
export async function unlockLessonFormat(
  uid: string, courseId: string, lessonId: string, format: string, cost: number
): Promise<number> {
  await assertDailySparksLimit(uid, cost);
  const userRef = doc(db, 'users', uid);
  const enrollRef = doc(db, 'courses', courseId, 'enrollments', uid);
  const txRef = doc(collection(db, 'users', uid, 'spark_transactions'));

  return runTransaction(db, async (tx) => {
    const [userSnap, enrollSnap] = await Promise.all([tx.get(userRef), tx.get(enrollRef)]);
    if (!userSnap.exists()) throw new Error('USER_NOT_FOUND');
    if (!enrollSnap.exists()) throw new Error('NOT_ENROLLED');

    const balance = (userSnap.data().sparksBalance as number) ?? 0;
    const unlocked = (enrollSnap.data().unlockedFormats as Record<string, string[]>) ?? {};
    if (unlocked[lessonId]?.includes(format)) return balance;

    if (balance < cost) throw new Error('INSUFFICIENT_SPARKS');
    const balanceAfter = balance - cost;

    tx.update(userRef, { sparksBalance: balanceAfter, updatedAt: serverTimestamp() });
    tx.update(enrollRef, { [`unlockedFormats.${lessonId}`]: arrayUnion(format) });
    tx.set(txRef, {
      amount: -cost,
      type: 'unlock',
      format,
      courseId,
      lessonId,
      balanceAfter,
      createdAt: serverTimestamp(),
    });
    return balanceAfter;
  });
}

/** Grant (or deduct, with negative amount) Sparks and record a ledger entry. */
export async function awardSparks(
  uid: string,
  amount: number,
  type: SparkTransaction['type'],
  note?: string
): Promise<number> {
  const userRef = doc(db, 'users', uid);
  const txRef = doc(collection(db, 'users', uid, 'spark_transactions'));
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(userRef);
    if (!snap.exists()) throw new Error('USER_NOT_FOUND');
    const balanceAfter = ((snap.data().sparksBalance as number) ?? 0) + amount;
    tx.update(userRef, { sparksBalance: balanceAfter, updatedAt: serverTimestamp() });
    tx.set(txRef, {
      amount,
      type,
      balanceAfter,
      ...(note ? { note } : {}),
      createdAt: serverTimestamp(),
    });
    return balanceAfter;
  });
}

/** Everyone who has signed up, newest first — the admin user directory. */
export async function getAllUsers(max = 500): Promise<{ id: string; data: UserProfile }[]> {
  // Not every legacy user doc has createdAt, and ordering by a missing field
  // silently drops those rows, so sort client-side instead.
  const snap = await getDocs(query(collection(db, 'users'), limit(max)));
  return snap.docs
    .map(d => ({ id: d.id, data: d.data() as UserProfile }))
    .sort((a, b) => {
      const at = (a.data.createdAt as Timestamp | undefined)?.toMillis() ?? 0;
      const bt = (b.data.createdAt as Timestamp | undefined)?.toMillis() ?? 0;
      return bt - at;
    });
}

/**
 * Give an administrator a working Sparks balance, once.
 *
 * Admins need to exercise every paid surface while testing without draining a
 * student's allowance. Guarded on adminSparksGrantedAt so it tops up a new
 * admin but never re-grants on each sign-in.
 */
export async function ensureAdminSparks(uid: string, amount: number): Promise<boolean> {
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return false;
  const data = snap.data() as UserProfile & { adminSparksGrantedAt?: Timestamp };
  if (data.adminSparksGrantedAt) return false;
  await awardSparks(uid, amount, 'admin_grant', 'Administrator working balance');
  await updateDoc(doc(db, 'users', uid), { adminSparksGrantedAt: serverTimestamp() });
  return true;
}

/** Top up the monthly allowance for Academic subscribers, at most once per 30 days. */
export async function grantMonthlySparksIfDue(uid: string, profile: UserProfile): Promise<boolean> {
  if (profile.subscriptionTier !== 'academic') return false;
  const allowance = profile.sparksMonthlyAllowance ?? ACADEMIC_MONTHLY_ALLOWANCE;
  if (allowance <= 0) return false;

  const last = profile.sparksGrantedAt;
  if (last) {
    const elapsedDays = (Date.now() - last.toMillis()) / (1000 * 60 * 60 * 24);
    if (elapsedDays < 30) return false;
  }

  await awardSparks(uid, allowance, 'allowance', 'Monthly Academic allowance');
  await updateDoc(doc(db, 'users', uid), { sparksGrantedAt: serverTimestamp() });
  return true;
}

export async function getSparkTransactions(uid: string, count = 50): Promise<SparkTransaction[]> {
  try {
    const q = query(
      collection(db, 'users', uid, 'spark_transactions'),
      orderBy('createdAt', 'desc'),
      limit(count)
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as SparkTransaction));
  } catch {
    return [];
  }
}

/** Admin: switch a user's subscription tier. Granting 'academic' tops up immediately. */
export async function setUserSubscription(uid: string, tier: 'free' | 'academic'): Promise<void> {
  if (tier === 'academic') {
    await updateDoc(doc(db, 'users', uid), {
      subscriptionTier: 'academic',
      sparksMonthlyAllowance: ACADEMIC_MONTHLY_ALLOWANCE,
      sparksGrantedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await awardSparks(uid, ACADEMIC_MONTHLY_ALLOWANCE, 'allowance', 'Academic subscription activated');
  } else {
    await updateDoc(doc(db, 'users', uid), {
      subscriptionTier: 'free',
      sparksMonthlyAllowance: 0,
      updatedAt: serverTimestamp(),
    });
  }
}

// ─── Unit Quiz Attempts (Mastery) ─────────────────────────────

/**
 * Persist a unit mastery quiz attempt. Computes attemptNumber, weakestObjective
 * and recommendedLessonIds from the responses. On a pass, marks the quiz lesson
 * complete and awards UNIT_PASS_REWARD Sparks.
 */
export async function saveUnitQuizAttempt(
  data: Omit<UnitQuizAttempt, 'id' | 'attemptNumber' | 'weakestObjective' | 'recommendedLessonIds' | 'completedAt'>
): Promise<UnitQuizAttempt> {
  // attemptNumber = previous attempts on this quiz lesson + 1
  let attemptNumber = 1;
  let previous: UnitQuizAttempt[] = [];
  try {
    const prevQ = query(
      collection(db, 'unit_quiz_attempts'),
      where('studentId', '==', data.studentId),
      where('lessonId', '==', data.lessonId)
    );
    const prev = await getDocs(prevQ);
    attemptNumber = prev.size + 1;
    previous = prev.docs.map(d => ({ id: d.id, ...d.data() } as UnitQuizAttempt));
  } catch { /* first attempt */ }

  let version = data.version;
  if (data.kind === 'unit_test') {
    const { reviewGate, toAttemptSnapshot, versionForAttempt } = await import('./unit-test');
    const enrollment = await getEnrollment(data.studentId, data.courseId);
    const gate = reviewGate(previous.map(toAttemptSnapshot), enrollment?.lessonCompletedAt, data.lessonId);
    if (gate.locked) throw new Error('Review these lessons before the unit test unlocks.');
    version = versionForAttempt(attemptNumber);
  }

  // Tally wrong answers per objective, and collect source lessons to revisit
  const wrongByObjective: Record<string, number> = {};
  const reviewLessonIds = new Set<string>();
  for (const r of data.responses) {
    if (r.correct) continue;
    if (r.objectiveCode) {
      wrongByObjective[r.objectiveCode] = (wrongByObjective[r.objectiveCode] ?? 0) + 1;
    }
    if (r.sourceLessonId) reviewLessonIds.add(r.sourceLessonId);
  }
  let weakestObjective: string | undefined;
  let maxWrong = 0;
  for (const [code, wrong] of Object.entries(wrongByObjective)) {
    if (wrong > maxWrong) { maxWrong = wrong; weakestObjective = code; }
  }
  const recommendedLessonIds = Array.from(reviewLessonIds);

  const ref = await addDoc(collection(db, 'unit_quiz_attempts'), {
    ...data,
    ...(version ? { version } : {}),
    attemptNumber,
    ...(weakestObjective ? { weakestObjective } : {}),
    recommendedLessonIds,
    completedAt: serverTimestamp(),
  });

  if (data.passed) {
    await markLessonComplete(data.studentId, data.courseId, data.lessonId, 100);
    await awardSparks(data.studentId, UNIT_PASS_REWARD, 'earn', 'Unit mastery quiz passed');
  }

  return {
    ...data,
    id: ref.id,
    ...(version ? { version } : {}),
    attemptNumber,
    weakestObjective,
    recommendedLessonIds,
  } as UnitQuizAttempt;
}

export async function getUnitQuizAttempts(studentId: string, courseId?: string): Promise<UnitQuizAttempt[]> {
  try {
    const constraints = [where('studentId', '==', studentId)];
    if (courseId) constraints.push(where('courseId', '==', courseId));
    const snap = await getDocs(query(collection(db, 'unit_quiz_attempts'), ...constraints));
    const attempts = snap.docs.map(d => ({ id: d.id, ...d.data() } as UnitQuizAttempt));
    return attempts.sort((a, b) => (b.completedAt?.toMillis() ?? 0) - (a.completedAt?.toMillis() ?? 0));
  } catch {
    return [];
  }
}

export async function getAttemptsForCourse(courseId: string): Promise<UnitQuizAttempt[]> {
  try {
    const snap = await getDocs(query(collection(db, 'unit_quiz_attempts'), where('courseId', '==', courseId)));
    const attempts = snap.docs.map(d => ({ id: d.id, ...d.data() } as UnitQuizAttempt));
    return attempts.sort((a, b) => (b.completedAt?.toMillis() ?? 0) - (a.completedAt?.toMillis() ?? 0));
  } catch {
    return [];
  }
}

// ─── Notes ────────────────────────────────────────────────────

export async function getLessonNote(userId: string, lessonId: string): Promise<string> {
  const snap = await getDoc(doc(db, 'lesson_notes', `${userId}_${lessonId}`));
  return snap.exists() ? (snap.data().content as string) : '';
}

export async function saveLessonNote(userId: string, lessonId: string, content: string) {
  await setDoc(doc(db, 'lesson_notes', `${userId}_${lessonId}`), {
    userId, lessonId, content, updatedAt: serverTimestamp(),
  });
}

// ─── Badges ───────────────────────────────────────────────────

export async function getUserBadges(userId: string): Promise<Badge[]> {
  const q = query(collection(db, 'badges'), where('userId', '==', userId));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Badge));
}

// ─── Live Classes ─────────────────────────────────────────────

export async function getLiveClassesForStudent(courseIds: string[]): Promise<LiveClass[]> {
  if (!courseIds.length) return [];
  const q = query(
    collection(db, 'live_classes'),
    where('courseId', 'in', courseIds.slice(0, 10)),
    where('status', 'in', ['scheduled', 'live']),
    orderBy('scheduledAt'),
    limit(5)
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as LiveClass));
}

export async function getLiveClassesForTeacher(teacherId: string): Promise<LiveClass[]> {
  const q = query(
    collection(db, 'live_classes'),
    where('teacherId', '==', teacherId),
    orderBy('scheduledAt'),
    limit(10)
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as LiveClass));
}

export async function createLiveClass(data: Omit<LiveClass, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'live_classes'), data);
  return ref.id;
}

export async function updateLiveClassStatus(classId: string, status: 'scheduled' | 'live' | 'ended') {
  await updateDoc(doc(db, 'live_classes', classId), { status });
}

// ─── Platform settings (admin console, doc: platform_settings/main) ──

export interface PlatformSettings {
  platformName?: string;
  supportEmail?: string;
  maintenanceMode?: boolean;
  smtpHost?: string;
  smtpPort?: string;
  smtpUser?: string;
  /** Which host preset filled the fields. The password is never stored. */
  smtpPreset?: string;
  retentionDays?: number;
  updatedAt?: Timestamp;
}

export async function getPlatformSettings(): Promise<PlatformSettings> {
  const snap = await getDoc(doc(db, 'platform_settings', 'main'));
  return snap.exists() ? (snap.data() as PlatformSettings) : {};
}

export async function savePlatformSettings(data: Partial<PlatformSettings>) {
  await setDoc(doc(db, 'platform_settings', 'main'), { ...data, updatedAt: serverTimestamp() }, { merge: true });
}

export async function unlinkChildFromParent(parentId: string, childId: string) {
  await updateDoc(doc(db, 'users', parentId), {
    childIds: arrayRemove(childId),
    updatedAt: serverTimestamp(),
  });
  await deleteDoc(doc(db, 'users', parentId, 'child_controls', childId)).catch(() => undefined);
}

// ─── Messages ─────────────────────────────────────────────────

export async function getMessages(userId: string): Promise<Message[]> {
  const q = query(
    collection(db, 'messages'),
    where('toId', '==', userId),
    orderBy('sentAt', 'desc'),
    limit(20)
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Message));
}

export async function getSentMessages(userId: string): Promise<Message[]> {
  const q = query(
    collection(db, 'messages'),
    where('fromId', '==', userId),
    orderBy('sentAt', 'desc'),
    limit(20)
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Message));
}

export async function sendMessage(msg: Omit<Message, 'id' | 'sentAt' | 'read'>) {
  await addDoc(collection(db, 'messages'), { ...msg, read: false, sentAt: serverTimestamp() });
}

export async function markMessageRead(messageId: string) {
  await updateDoc(doc(db, 'messages', messageId), { read: true });
}

// ─── Realtime chat (Messenger-style, built on the messages collection) ──

/**
 * Live-subscribe to every message involving `userId` (sent or received),
 * merged and sorted oldest→newest. Uses two Firestore listeners because
 * Firestore has no OR query across fromId/toId.
 * Returns an unsubscribe function.
 */
export function subscribeUserMessages(userId: string, cb: (messages: Message[]) => void): () => void {
  const received: Message[] = [];
  const sent: Message[] = [];
  let gotReceived = false, gotSent = false;

  const emit = () => {
    if (!gotReceived || !gotSent) return;
    const byId = new Map<string, Message>();
    [...received, ...sent].forEach(m => byId.set(m.id, m));
    const all = [...byId.values()].sort(
      (a, b) => (a.sentAt?.toMillis?.() ?? 0) - (b.sentAt?.toMillis?.() ?? 0)
    );
    cb(all);
  };

  const unsubR = onSnapshot(
    query(collection(db, 'messages'), where('toId', '==', userId)),
    snap => { received.length = 0; snap.forEach(d => received.push({ id: d.id, ...d.data() } as Message)); gotReceived = true; emit(); },
    () => { gotReceived = true; emit(); }
  );
  const unsubS = onSnapshot(
    query(collection(db, 'messages'), where('fromId', '==', userId)),
    snap => { sent.length = 0; snap.forEach(d => sent.push({ id: d.id, ...d.data() } as Message)); gotSent = true; emit(); },
    () => { gotSent = true; emit(); }
  );
  return () => { unsubR(); unsubS(); };
}

/** Send one direct chat message (Messenger-style; on the messages collection). */
export async function sendDirectMessage(msg: {
  fromId: string; fromName: string; fromRole: string;
  toId: string; toName?: string; body: string; studentId?: string;
}) {
  await addDoc(collection(db, 'messages'), {
    ...msg,
    subject: 'chat',
    read: false,
    sentAt: serverTimestamp(),
  });
}

/**
 * People the given user is allowed to chat with.
 * - Parents: their children's teachers + all admins.
 * - Teachers: all admins + all parents/students who've messaged them (discovered
 *   from existing messages, merged in the UI) — plus admins for escalation.
 * - Students: their course teachers + admins.
 * - Admins: all teachers (staff directory).
 * Always includes anyone the user already has a thread with (handled in the UI).
 */
export async function getChatContacts(
  userId: string, role: string
): Promise<{ id: string; name: string; role: string }[]> {
  const contacts = new Map<string, { id: string; name: string; role: string }>();

  // Everyone can reach the admin team.
  try {
    const admins = await getDocs(query(collection(db, 'users'), where('role', '==', 'admin')));
    admins.forEach(d => { if (d.id !== userId) contacts.set(d.id, { id: d.id, name: (d.data().name as string) || 'Admin', role: 'admin' }); });
  } catch { /* ignore */ }

  if (role === 'parent') {
    try {
      const children = await getChildrenProfiles(userId);
      const enrollments = await Promise.all(children.map(c => getEnrolledCourses(c.id)));
      enrollments.flat().forEach(({ course }) => {
        if (course.ownerId && course.ownerId !== userId) {
          contacts.set(course.ownerId, { id: course.ownerId, name: course.ownerName || 'Teacher', role: 'teacher' });
        }
      });
    } catch { /* ignore */ }
  } else if (role === 'student') {
    try {
      const enrollments = await getEnrolledCourses(userId);
      enrollments.forEach(({ course }) => {
        if (course.ownerId && course.ownerId !== userId) {
          contacts.set(course.ownerId, { id: course.ownerId, name: course.ownerName || 'Teacher', role: 'teacher' });
        }
      });
    } catch { /* ignore */ }
  } else if (role === 'admin') {
    try {
      const teachers = await getDocs(query(collection(db, 'users'), where('role', '==', 'teacher')));
      teachers.forEach(d => { if (d.id !== userId) contacts.set(d.id, { id: d.id, name: (d.data().name as string) || 'Teacher', role: 'teacher' }); });
    } catch { /* ignore */ }
  }

  return [...contacts.values()];
}

// ─── Institutions ─────────────────────────────────────────────

export async function getInstitutions(): Promise<Institution[]> {
  const snap = await getDocs(query(collection(db, 'institutions'), orderBy('createdAt', 'desc')));
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Institution));
}

export async function createInstitution(data: Omit<Institution, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'institutions'), { ...data, createdAt: serverTimestamp() });
  return ref.id;
}

export async function deleteInstitution(id: string) {
  await deleteDoc(doc(db, 'institutions', id));
}

export async function getInstitution(id: string): Promise<Institution | null> {
  const snap = await getDoc(doc(db, 'institutions', id));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as Institution) : null;
}

/** Resolve a white-label host label to its institution, following a rename redirect. */
export async function getInstitutionBySubdomain(subdomain: string): Promise<Institution | null> {
  const s = subdomain.trim().toLowerCase();
  if (!s || isReservedSubdomain(s)) return null;
  const snap = await getDocs(query(collection(db, 'institutions'), where('subdomain', '==', s), limit(1)));
  const d = snap.docs[0];
  if (d) return { id: d.id, ...d.data() } as Institution;
  const redirect = await getDoc(doc(db, 'subdomain_redirects', s));
  if (!redirect.exists()) return null;
  const institutionId = String(redirect.data()?.institutionId ?? '');
  return institutionId ? getInstitution(institutionId) : null;
}

/** A school that claimed this exact hostname. */
export async function getInstitutionByDomain(hostname: string): Promise<Institution | null> {
  const host = hostname.trim().toLowerCase();
  if (!host) return null;
  const snap = await getDocs(query(collection(db, 'institutions'), where('customDomain', '==', host), limit(1)));
  const d = snap.docs[0];
  return d ? ({ id: d.id, ...d.data() } as Institution) : null;
}

export async function listOemLicences(institutionId: string): Promise<OemLicence[]> {
  const snap = await getDocs(collection(db, 'institutions', institutionId, 'licences'));
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as OemLicence));
}

export async function saveOemLicence(institutionId: string, licence: OemLicence): Promise<string> {
  const { id, ...data } = licence;
  if (id) {
    await setDoc(doc(db, 'institutions', institutionId, 'licences', id), data, { merge: true });
    return id;
  }
  const ref = await addDoc(collection(db, 'institutions', institutionId, 'licences'), data);
  return ref.id;
}

export interface AcademyClass {
  id: string;
  name: string;
  programmeIds: string[];
  memberIds: string[];
  kind?: 'class' | 'department' | 'campus' | 'group';
  /** When false, class and school leaderboards hide this class. Missing means on. */
  leaderboardEnabled?: boolean;
  /** House competitions stay off until a teacher or the school turns them on. */
  competitionsEnabled?: boolean;
}

export async function listAcademyClasses(institutionId: string): Promise<AcademyClass[]> {
  const snap = await getDocs(collection(db, 'institutions', institutionId, 'classes'));
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as AcademyClass));
}

export async function saveAcademyClass(institutionId: string, klass: Omit<AcademyClass, 'id'> & { id?: string }): Promise<string> {
  const { id, ...data } = klass;
  if (id) {
    await setDoc(doc(db, 'institutions', institutionId, 'classes', id), data, { merge: true });
    return id;
  }
  const ref = await addDoc(collection(db, 'institutions', institutionId, 'classes'), data);
  return ref.id;
}

export interface AcademyInvite {
  email: string;
  name: string;
  role: 'student' | 'teacher';
  academyRole?: string;
  gender?: 'male' | 'female';
  level?: string;
  country?: string;
  state?: string;
  dateOfBirth?: string;
}

export async function saveAcademyInvites(institutionId: string, rows: AcademyInvite[]): Promise<void> {
  const batch = writeBatch(db);
  for (const row of rows) {
    batch.set(doc(db, 'institutions', institutionId, 'invites', row.email), row);
  }
  await batch.commit();
}

export async function listAcademyInvites(institutionId: string): Promise<AcademyInvite[]> {
  const snap = await getDocs(collection(db, 'institutions', institutionId, 'invites'));
  return snap.docs.map(d => d.data() as AcademyInvite);
}

export interface AcademyMember {
  id: string;
  email?: string;
  name?: string;
  role?: string;
  academyRole?: string;
}

export async function listAcademyMembers(institutionId: string): Promise<AcademyMember[]> {
  const snap = await getDocs(collection(db, 'institutions', institutionId, 'members'));
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as AcademyMember));
}

export async function saveJoinCode(institutionId: string, code: string): Promise<void> {
  await setDoc(doc(db, 'join_codes', code), { code, institutionId, active: true });
}

/** Remember where this learner stopped, when they are enrolled. */
export async function rememberLesson(studentId: string, courseId: string, lessonId: string): Promise<void> {
  const ref = doc(db, 'courses', courseId, 'enrollments', studentId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  await updateDoc(ref, { lastLessonId: lessonId, lastOpenedAt: serverTimestamp() });
}

export async function setBookmarkedLessons(studentId: string, courseId: string, lessonIds: string[]): Promise<void> {
  const ref = doc(db, 'courses', courseId, 'enrollments', studentId);
  await updateDoc(ref, { bookmarkedLessons: lessonIds });
}

export interface CourseReview {
  id: string;
  userId: string;
  userName: string;
  rating: number;
  text: string;
}

export async function listCourseReviews(courseId: string): Promise<CourseReview[]> {
  const snap = await getDocs(query(collection(db, 'courses', courseId, 'reviews'), limit(40)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as CourseReview));
}

export async function saveCourseReview(
  courseId: string,
  review: { userId: string; userName: string; rating: number; text: string },
): Promise<void> {
  await setDoc(doc(db, 'courses', courseId, 'reviews', review.userId), {
    ...review,
    updatedAt: serverTimestamp(),
  });
}

export interface CourseQuestion {
  id: string;
  courseId: string;
  authorId: string;
  authorName: string;
  text: string;
  reply?: string;
  repliedBy?: string;
}

export async function listCourseQuestions(courseId: string): Promise<CourseQuestion[]> {
  const snap = await getDocs(query(collection(db, 'courses', courseId, 'questions'), limit(40)));
  return snap.docs.map(item => ({ id: item.id, courseId, ...item.data() } as CourseQuestion));
}

export async function askCourseQuestion(
  courseId: string,
  question: { authorId: string; authorName: string; text: string },
): Promise<void> {
  await addDoc(collection(db, 'courses', courseId, 'questions'), {
    ...question,
    text: question.text.trim(),
    createdAt: serverTimestamp(),
  });
}

export async function replyToCourseQuestion(courseId: string, questionId: string, reply: string, repliedBy: string): Promise<void> {
  await updateDoc(doc(db, 'courses', courseId, 'questions', questionId), {
    reply: reply.trim(),
    repliedBy,
    repliedAt: serverTimestamp(),
  });
}

export async function listInstructorActivity(courseIds: readonly string[]): Promise<{ reviews: CourseReview[]; questions: CourseQuestion[] }> {
  const reviews: CourseReview[] = [];
  const questions: CourseQuestion[] = [];
  for (const courseId of courseIds.slice(0, 12)) {
    try { reviews.push(...await listCourseReviews(courseId)); } catch { /* Reviews stay empty when the course cannot be read. */ }
    try { questions.push(...await listCourseQuestions(courseId)); } catch { /* Questions need the owner rules deployed. */ }
  }
  return { reviews, questions };
}

/**
 * Is a subdomain free? `exceptId` lets an institution keep its own value while
 * editing. Reserved labels are always taken.
 */
export async function isSubdomainAvailable(subdomain: string, exceptId?: string): Promise<boolean> {
  const s = normaliseSubdomain(subdomain);
  if (!s) return false;
  const snap = await getDocs(query(collection(db, 'institutions'), where('subdomain', '==', s), limit(2)));
  if (!snap.docs.every(d => d.id === exceptId)) return false;
  const redirect = await getDoc(doc(db, 'subdomain_redirects', s));
  return !redirect.exists();
}

/** Members of one institution — the listing an institution admin is scoped to. */
/* ── Coupon codes ────────────────────────────────────────────── */

export interface CouponCode {
  id: string;
  /** 6-character uppercase code. Stored uppercase; matched case-insensitively. */
  code: string;
  courseId: string;
  courseTitle?: string;
  /** 1-100. Only 100 grants access outright; lower values are a price discount. */
  discountPct: number;
  maxUses: number;
  usedCount: number;
  /** ISO date (YYYY-MM-DD). Access lasts through this day. */
  expiresAt: string;
  createdBy: string;
  createdByName?: string;
  /** Uids that have already redeemed, so nobody can redeem twice. */
  redeemedBy?: string[];
  active?: boolean;
  createdAt?: Timestamp;
}

/** Unambiguous alphabet — no O/0 or I/1, which get mistyped off a printed code. */
const COUPON_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateCouponCode(length = 6): string {
  let out = '';
  const bytes = typeof crypto !== 'undefined' && crypto.getRandomValues
    ? crypto.getRandomValues(new Uint8Array(length))
    : null;
  for (let i = 0; i < length; i++) {
    const n = bytes ? bytes[i] : Math.floor(Math.random() * 256);
    out += COUPON_ALPHABET[n % COUPON_ALPHABET.length];
  }
  return out;
}

export async function createCouponCode(
  data: Omit<CouponCode, 'id' | 'usedCount' | 'redeemedBy' | 'createdAt'>,
): Promise<string> {
  const code = data.code.trim().toUpperCase();
  if (!code || code.includes('/')) throw new Error('Enter a valid coupon code.');
  if (data.discountPct !== 100) throw new Error('Only full-access codes are available.');
  const ref = doc(db, 'coupon_codes', code);
  // Avoid replacing a code if two staff members submit the same one at once.
  await runTransaction(db, async tx => {
    if ((await tx.get(ref)).exists()) throw new Error(`Code "${code}" already exists.`);
    tx.set(ref, {
      ...data, code, usedCount: 0, redeemedBy: [], active: true, createdAt: serverTimestamp(),
    });
  });
  return code;
}

export async function getCouponCodes(): Promise<CouponCode[]> {
  const snap = await getDocs(query(collection(db, 'coupon_codes'), orderBy('createdAt', 'desc')));
  return snap.docs.map(d => ({ ...(d.data() as CouponCode), id: d.id }));
}

export async function setCouponActive(code: string, active: boolean): Promise<void> {
  await updateDoc(doc(db, 'coupon_codes', code.trim().toUpperCase()), { active });
}

export async function deleteCouponCode(code: string): Promise<void> {
  await deleteDoc(doc(db, 'coupon_codes', code.trim().toUpperCase()));
}

export interface CouponRedemption {
  courseId: string;
  courseTitle?: string;
  discountPct: number;
  expiresAt: string;
  /** True when the coupon granted access outright rather than a discount. */
  grantedAccess: boolean;
}

/**
 * Redeem a coupon for the signed-in user.
 *
 * Runs in a transaction so `usedCount` cannot exceed `maxUses` when several
 * students redeem the last remaining use at the same moment — the classic way
 * a scholarship code gets over-issued.
 *
 * The grant is written to `coupon_redemptions`, NOT as a permission string on
 * the profile. Users cannot be trusted to write their own permissions (that
 * would let anyone grant themselves alloc:free for any course), so security
 * rules re-read the real coupon and reject a redemption whose course, expiry
 * or discount does not match it. getCouponPermissions() turns these records
 * back into permission strings at read time.
 */
export async function redeemCouponCode(userId: string, rawCode: string, expectedCourseId: string): Promise<CouponRedemption> {
  const code = rawCode.trim().toUpperCase();
  if (!code) throw new Error('Enter a code.');

  const couponRef = doc(db, 'coupon_codes', code);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(couponRef);
    if (!snap.exists()) throw new Error('That code was not recognised.');
    const c = snap.data() as CouponCode;

    if (c.courseId !== expectedCourseId) throw new Error('That code is for a different course.');
    if (c.discountPct !== 100) throw new Error('Only full-access codes can be used here. Your code has not been used.');
    if (c.active === false) throw new Error('That code is no longer active.');
    const today = new Date().toISOString().slice(0, 10);
    if (c.expiresAt && c.expiresAt < today) throw new Error('That code has expired.');
    if ((c.redeemedBy ?? []).includes(userId)) throw new Error('You have already redeemed this code.');
    if (c.usedCount >= c.maxUses) throw new Error('That code has been fully redeemed.');

    tx.update(couponRef, {
      usedCount: c.usedCount + 1,
      redeemedBy: arrayUnion(userId),
    });

    const grantedAccess = c.discountPct >= 100;
    if (grantedAccess) {
      // One document per user per code, so a redemption can never be duplicated.
      tx.set(doc(db, 'coupon_redemptions', `${userId}_${code}`), {
        userId, code, courseId: c.courseId, courseTitle: c.courseTitle ?? '',
        expiresAt: c.expiresAt, discountPct: c.discountPct,
        redeemedAt: serverTimestamp(),
      });
      // Lesson rules can see one grant document. The same coupon checks apply.
      tx.set(doc(db, 'courses', c.courseId, 'grants', userId), {
        userId,
        active: true,
        kind: 'coupon',
        code,
        courseId: c.courseId,
        expiresOn: c.expiresAt,
        updatedAt: serverTimestamp(),
      });
    }
    return {
      courseId: c.courseId, courseTitle: c.courseTitle,
      discountPct: c.discountPct, expiresAt: c.expiresAt, grantedAccess,
    };
  });
}

/**
 * A user's live coupon grants as permission strings.
 *
 * Expired redemptions are filtered here rather than deleted, so the record of
 * who redeemed what survives for reporting while access ends on the day.
 */
export async function getCouponPermissions(userId: string): Promise<string[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'coupon_redemptions'), where('userId', '==', userId)),
    );
    const today = new Date().toISOString().slice(0, 10);
    return snap.docs
      .map(d => d.data() as { courseId: string; expiresAt: string })
      .filter(r => !r.expiresAt || r.expiresAt >= today)
      .map(r => `alloc:coupon:${r.courseId}:${r.expiresAt}`);
  } catch {
    // Entitlements must degrade to "no coupon" rather than failing the page.
    return [];
  }
}

/** Every redemption of a code, for the admin coupon list. */
export async function getCouponRedemptions(code: string): Promise<
  { userId: string; courseId: string; expiresAt: string; redeemedAt?: Timestamp }[]
> {
  const snap = await getDocs(
    query(collection(db, 'coupon_redemptions'), where('code', '==', code.trim().toUpperCase())),
  );
  return snap.docs.map(d => d.data() as { userId: string; courseId: string; expiresAt: string; redeemedAt?: Timestamp });
}

/* ── Entitlement allocations ─────────────────────────────────── */

/**
 * Grant an allocation permission to a user.
 *
 * Allocations are additive strings on the profile — scholarships, marketplace
 * purchases, institution contracts. arrayUnion keeps the write idempotent so
 * granting twice is harmless.
 */
export async function grantPermission(userId: string, permission: string): Promise<void> {
  await updateDoc(doc(db, 'users', userId), { permissions: arrayUnion(permission) });
}

export async function revokePermission(userId: string, permission: string): Promise<void> {
  await updateDoc(doc(db, 'users', userId), { permissions: arrayRemove(permission) });
}

export type AccountStatus = 'active' | 'suspended' | 'pending' | 'inactive' | 'banned' | 'deleted';

/** Absent status means active — accounts created before the field existed. */
export function accountStatusOf(p: { accountStatus?: string } | null | undefined): AccountStatus {
  const s = p?.accountStatus;
  if (s === 'suspended' || s === 'pending' || s === 'inactive' || s === 'banned' || s === 'deleted') return s;
  return 'active';
}

/**
 * Admin: change an account's status. Suspending blocks sign-in on the next
 * load — see the dashboard guard — rather than only greying out a row.
 */
export async function setAccountStatus(userId: string, status: AccountStatus, reason?: string): Promise<void> {
  await updateDoc(doc(db, 'users', userId), {
    accountStatus: status,
    ...(reason ? { statusReason: reason } : {}),
    deletedAt: status === 'deleted' ? Date.now() : null,
    updatedAt: serverTimestamp(),
  });
}

export async function setAccountStatusBulk(userIds: string[], status: AccountStatus): Promise<void> {
  // Chunked under Firestore's 500-operation batch limit.
  const CHUNK = 400;
  for (let i = 0; i < userIds.length; i += CHUNK) {
    const batch = writeBatch(db);
    for (const id of userIds.slice(i, i + CHUNK)) {
      batch.update(doc(db, 'users', id), { accountStatus: status, updatedAt: serverTimestamp() });
    }
    await batch.commit();
  }
}

/** Admin: remove a user profile. Auth record removal is a console action. */
export async function deleteUserProfile(userId: string): Promise<void> {
  await deleteDoc(doc(db, 'users', userId));
}

export async function deleteUserProfiles(userIds: string[]): Promise<void> {
  const CHUNK = 400;
  for (let i = 0; i < userIds.length; i += CHUNK) {
    const batch = writeBatch(db);
    for (const id of userIds.slice(i, i + CHUNK)) batch.delete(doc(db, 'users', id));
    await batch.commit();
  }
}

/** Set a user's access tier (0-6). */
export async function setAccessTier(userId: string, tier: number): Promise<void> {
  await updateDoc(doc(db, 'users', userId), {
    accessTier: Math.max(0, Math.min(6, Math.round(tier))),
    updatedAt: serverTimestamp(),
  });
}

export async function getInstitutionMembers(institutionId: string): Promise<{ id: string; data: UserProfile }[]> {
  const snap = await getDocs(query(collection(db, 'users'), where('institutionId', '==', institutionId)));
  return snap.docs.map(d => ({ id: d.id, data: d.data() as UserProfile }));
}

/**
 * Grant or revoke the institution-admin role. Passing a null institution
 * demotes the account back to teacher rather than leaving an admin with no
 * scope, which would be an admin who can manage nothing.
 */
export async function setInstitutionAdmin(userId: string, institutionId: string | null) {
  await updateDoc(doc(db, 'users', userId), institutionId
    ? { role: 'institution_admin', institutionId, twoFactorEnabled: true }
    : { role: 'teacher', institutionId: null });
}

export async function updateInstitution(id: string, data: Partial<Institution>) {
  await updateDoc(doc(db, 'institutions', id), data);
}

// ─── Teacher Grade/Submissions ────────────────────────────────

export interface Submission {
  id: string;
  studentId: string;
  studentName: string;
  courseId: string;
  lessonId: string;
  lessonTitle: string;
  type: 'quiz';
  score?: number;
  maxScore: number;
  answers: { question: string; answer: string; correct: boolean }[];
  gradedFeedback?: string;
  submittedAt?: Timestamp;
}

export async function getSubmissionsForTeacher(teacherId: string, loadedCourses?: readonly Course[]): Promise<Submission[]> {
  const courses = loadedCourses ?? await getTeacherCourses(teacherId);
  const results: Submission[] = [];
  // Limit parallel reads while avoiding a serial round trip for every course.
  for (let i = 0; i < courses.length; i += 4) {
    const batches = await Promise.all(courses.slice(i, i+4).map(async course => {
      const q = query(collection(db, 'submissions'), where('courseId', '==', course.id));
      const snap = await getDocs(q);
      return snap.docs.map(d => ({ id:d.id, ...d.data() } as Submission));
    }));
    batches.forEach(rows => results.push(...rows));
  }
  const millis = (row: Submission) => row.submittedAt?.toMillis?.() ?? 0;
  results.sort((a, b) => millis(b) - millis(a));
  return results;
}

export async function saveSubmission(data: Omit<Submission, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'submissions'), { ...data, submittedAt: serverTimestamp() });
  return ref.id;
}

export async function gradeSubmission(submission: Submission, score: number, feedback: string, gradedBy: string) {
  if (!Number.isFinite(score) || score < 0 || !Number.isFinite(submission.maxScore) || score > submission.maxScore) {
    throw new Error('Check the score and maximum marks before saving.');
  }
  const batch = writeBatch(db);
  batch.update(doc(db, 'submissions', submission.id), { score, gradedFeedback: feedback });
  batch.set(doc(db, 'grades', 'submission_' + submission.id), omitUndefined({
    studentId: submission.studentId,
    studentName: submission.studentName,
    courseId: submission.courseId,
    lessonId: submission.lessonId,
    type: submission.type,
    label: submission.lessonTitle,
    score, maxScore: submission.maxScore, gradedBy, gradedAt: serverTimestamp(),
  }));
  await batch.commit();
}

// ─── Admin Stats ──────────────────────────────────────────────

export async function getPlatformStats(): Promise<{ students: number; teachers: number; courses: number }> {
  const [sSnap, tSnap, cSnap] = await Promise.all([
    getDocs(query(collection(db, 'users'), where('role', '==', 'student'))),
    getDocs(query(collection(db, 'users'), where('role', '==', 'teacher'))),
    getDocs(collection(db, 'courses')),
  ]);
  return { students: sSnap.size, teachers: tSnap.size, courses: cSnap.size };
}

/** Sum of course counters the admin home can show without inventing a ledger. */
export async function getCourseRollup(): Promise<{ completions: number; revenue: number }> {
  const snap = await getDocs(collection(db, 'courses'));
  let completions = 0;
  let revenue = 0;
  snap.docs.forEach(item => {
    const data = item.data();
    completions += Number(data.completionCount ?? 0);
    revenue += Number(data.revenueTotal ?? 0);
  });
  return { completions, revenue };
}

export async function getPlatformHealth(): Promise<{ quotaErrors: number; generationFailures: number; sparksSpent: number }> {
  try {
    const snap = await getDoc(doc(db, 'platform_signals', 'health'));
    const data = snap.data() ?? {};
    return {
      quotaErrors: Number(data.quotaErrors ?? 0),
      generationFailures: Number(data.generationFailures ?? 0),
      sparksSpent: Number(data.sparksSpent ?? 0),
    };
  } catch {
    return { quotaErrors: 0, generationFailures: 0, sparksSpent: 0 };
  }
}

export interface AdminAuditRow {
  id: string;
  actorId: string;
  actorEmail: string;
  action: string;
  targetId: string;
  at: number;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
}

export async function getAdminAudit(max = 200): Promise<AdminAuditRow[]> {
  const snap = await getDocs(query(collection(db, 'admin_audit'), orderBy('at', 'desc'), limit(max)));
  return snap.docs.map(item => {
    const data = item.data();
    return {
      id: item.id,
      actorId: String(data.actorId ?? ''),
      actorEmail: String(data.actorEmail ?? ''),
      action: String(data.action ?? ''),
      targetId: String(data.targetId ?? ''),
      at: Number(data.at ?? 0),
      before: (data.before ?? {}) as Record<string, unknown>,
      after: (data.after ?? {}) as Record<string, unknown>,
    };
  });
}

// ─── Parent / Child ───────────────────────────────────────────

export async function linkChildToParent(
  parentId: string,
  childEmail: string,
  parent?: { name?: string; email?: string },
): Promise<{ success: boolean; message: string; error?: string }> {
  const email = childEmail.trim().toLowerCase();
  const child = await getUserByEmail(email);
  if (!child || child.data.role !== 'student') return { success: true, message: NEUTRAL_LINK };
  const linkRef = doc(db, 'parent_links', parentLinkId(parentId, child.id));
  const existing = await getDoc(linkRef);
  if (existing.exists()) return { success: true, message: NEUTRAL_LINK };
  const parentUser = parent ?? await getUser(parentId);
  await setDoc(linkRef, {
    ...pendingLink({
      parentId,
      parentName: parentUser?.name ?? 'Parent',
      parentEmail: parent?.email ?? parentUser?.email ?? '',
      studentId: child.id,
      studentEmail: email,
    }),
    createdAt: serverTimestamp(),
  });
  await addDoc(collection(db, 'notifications'), {
    userId: child.id,
    title: 'A parent wants to link to your account',
    message: 'A parent asked to follow your learning. Approve this in profile settings if you know them.',
    type: 'general',
    link: '/dashboard/profile',
    read: false,
    createdAt: serverTimestamp(),
  });
  return { success: true, message: NEUTRAL_LINK };
}

export async function createParentInvite(parentId: string, parentName: string): Promise<string> {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const code = inviteCodeFromBytes(bytes);
  await setDoc(doc(db, 'parent_invites', code), {
    parentId,
    parentName: parentName.trim() || 'Parent',
    code,
    status: 'open',
    createdAt: serverTimestamp(),
  });
  return code;
}

export async function listOpenParentInvites(parentId: string): Promise<{ code: string }[]> {
  const snap = await getDocs(query(collection(db, 'parent_invites'), where('parentId', '==', parentId)));
  return snap.docs
    .filter(item => item.data().status === 'open')
    .map(item => ({ code: String(item.data().code ?? item.id) }));
}

export async function revokeParentInvite(parentId: string, code: string): Promise<void> {
  const ref = doc(db, 'parent_invites', code);
  const snap = await getDoc(ref);
  if (!snap.exists() || snap.data().parentId !== parentId) return;
  await updateDoc(ref, { status: 'revoked' });
}

export async function acceptParentInvite(code: string, childId: string): Promise<void> {
  const normalised = code.trim().toUpperCase();
  const ref = doc(db, 'parent_invites', normalised);
  const snap = await getDoc(ref);
  if (!snap.exists() || snap.data().status !== 'open') throw new Error('That invite code is not open.');
  const parentId = String(snap.data().parentId ?? '');
  if (!parentId) throw new Error('That invite code is not open.');
  await updateDoc(ref, { status: 'accepted', childId, acceptedAt: serverTimestamp() });
  await setDoc(doc(db, 'parent_links', parentLinkId(parentId, childId)), {
    parentId,
    parentName: String(snap.data().parentName ?? 'Parent'),
    studentId: childId,
    status: 'approved',
    inviteCode: normalised,
    createdAt: serverTimestamp(),
  });
  await updateDoc(doc(db, 'users', parentId), {
    childIds: arrayUnion(childId),
    updatedAt: serverTimestamp(),
  });
}

export interface ParentLinkRecord {
  id: string;
  parentId: string;
  parentName: string;
  studentEmail: string;
  studentId: string;
  status: string;
}

export async function listParentLinkRequests(field: 'parentId' | 'studentId', id: string): Promise<ParentLinkRecord[]> {
  const snap = await getDocs(query(collection(db, 'parent_links'), where(field, '==', id)));
  return snap.docs.map(item => {
    const data = item.data();
    return {
      id: item.id,
      parentId: String(data.parentId ?? ''),
      parentName: String(data.parentName ?? 'Parent'),
      studentEmail: String(data.studentEmail ?? ''),
      studentId: String(data.studentId ?? ''),
      status: String(data.status ?? ''),
    };
  });
}

export async function respondToParentLink(linkId: string, studentId: string, approve: boolean): Promise<void> {
  const ref = doc(db, 'parent_links', linkId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('That request was not found.');
  const data = snap.data();
  if (data.studentId !== studentId || data.status !== 'pending') throw new Error('That request is no longer open.');
  await updateDoc(ref, approve
    ? { status: 'approved', approvedAt: serverTimestamp() }
    : { status: 'rejected' });
  if (!approve) return;
  await updateDoc(doc(db, 'users', String(data.parentId)), {
    childIds: arrayUnion(studentId),
    updatedAt: serverTimestamp(),
  });
}

export async function getChildControls(parentId: string, childId: string): Promise<ChildControls | null> {
  const snap = await getDoc(doc(db, 'users', parentId, 'child_controls', childId));
  if (!snap.exists()) return null;
  return normaliseChildControls({ childId, ...snap.data() } as Partial<ChildControls> & { childId: string });
}

export async function saveChildControls(parentId: string, controls: ChildControls): Promise<void> {
  const next = normaliseChildControls(controls);
  await setDoc(doc(db, 'users', parentId, 'child_controls', next.childId), {
    ...next,
    updatedAt: serverTimestamp(),
  });
}

export async function saveUnder13Profile(
  parentId: string,
  childId: string,
  input: { name: string; displayName: string; bio: string; avatarUrl?: string; photoStoragePath?: string },
): Promise<void> {
  const patch: Record<string, string> = {
    name: input.name.trim(),
    displayName: input.displayName.trim(),
    bio: input.bio.trim(),
  };
  if (input.avatarUrl) patch.avatarUrl = input.avatarUrl;
  if (input.photoStoragePath) patch.photoStoragePath = input.photoStoragePath || childPhotoPath(parentId, childId);
  await updateDoc(doc(db, 'users', childId), { ...patch, updatedAt: serverTimestamp() });
}

export async function savePaymentMethod(uid: string, method: PaymentMethod): Promise<PaymentMethod> {
  const next = normalisePaymentMethod(method);
  if (next.last4.length !== 4) throw new Error('Enter the last four digits of the card.');
  await setDoc(doc(db, 'users', uid, 'private', 'billing'), { ...next, updatedAt: serverTimestamp() });
  return next;
}

export async function getPaymentMethod(uid: string): Promise<PaymentMethod | null> {
  const snap = await getDoc(doc(db, 'users', uid, 'private', 'billing'));
  if (!snap.exists()) return null;
  const data = snap.data();
  return normalisePaymentMethod({
    brand: typeof data.brand === 'string' ? data.brand : '',
    last4: typeof data.last4 === 'string' ? data.last4 : '',
    expiry: typeof data.expiry === 'string' ? data.expiry : '',
    holder: typeof data.holder === 'string' ? data.holder : '',
  });
}

export interface PurchaseRequestRecord {
  id: string;
  studentId: string;
  parentId: string;
  title: string;
  amount: number;
  currency: string;
  status: string;
  kind: string;
  itemId: string;
}

export async function listPurchaseRequests(field: 'parentId' | 'studentId', id: string): Promise<PurchaseRequestRecord[]> {
  const snap = await getDocs(query(collection(db, 'purchase_requests'), where(field, '==', id)));
  return snap.docs.map(item => {
    const data = item.data();
    return {
      id: item.id,
      studentId: String(data.studentId ?? ''),
      parentId: String(data.parentId ?? ''),
      title: String(data.title ?? 'Purchase'),
      amount: Number(data.amount ?? 0),
      currency: String(data.currency ?? 'USD'),
      status: String(data.status ?? 'pending'),
      kind: String(data.kind ?? ''),
      itemId: String(data.itemId ?? ''),
    };
  });
}

export async function decidePurchaseRequest(requestId: string, approve: boolean): Promise<void> {
  await updateDoc(doc(db, 'purchase_requests', requestId), {
    status: approve ? 'approved' : 'rejected',
    decidedAt: serverTimestamp(),
  });
}

/** Returns clear when the child may buy. Otherwise a parent still has to approve. */
export async function requestPurchaseApproval(
  studentId: string,
  item: { title: string; amount: number; currency: string; kind: string; itemId: string },
): Promise<'clear' | 'asked' | 'waiting'> {
  const parents = await getParentsOfStudent(studentId);
  const blocking: string[] = [];
  for (const parent of parents) {
    const controls = await getChildControls(parent.id, studentId).catch(() => null);
    if (purchaseNeedsParent(controls)) blocking.push(parent.id);
  }
  if (!blocking.length) return 'clear';
  const existing = await listPurchaseRequests('studentId', studentId).catch(() => [] as PurchaseRequestRecord[]);
  const sameItem = existing.filter(row => row.itemId === item.itemId);
  const stillNeeded = blocking.filter(parentId => !sameItem.some(row => row.parentId === parentId && row.status === 'approved'));
  if (!stillNeeded.length) return 'clear';
  let created = false;
  for (const parentId of stillNeeded) {
    if (sameItem.some(row => row.parentId === parentId && row.status === 'pending')) continue;
    created = true;
    await addDoc(collection(db, 'purchase_requests'), {
      studentId,
      parentId,
      title: item.title,
      amount: item.amount,
      currency: item.currency,
      status: 'pending',
      kind: item.kind,
      itemId: item.itemId,
      createdAt: serverTimestamp(),
    });
  }
  return created ? 'asked' : 'waiting';
}

export async function assertDailySparksLimit(studentId: string, amount: number): Promise<void> {
  if (amount <= 0) return;
  const parents = await getParentsOfStudent(studentId).catch(() => []);
  let limit = Number.POSITIVE_INFINITY;
  for (const parent of parents) {
    const controls = await getChildControls(parent.id, studentId).catch(() => null);
    if (controls) limit = Math.min(limit, controls.sparksDailyLimit);
  }
  if (!Number.isFinite(limit)) return;
  const spent = await sparksSpentToday(studentId).catch(() => 0);
  if (!withinSparksLimit(spent, amount, limit)) {
    throw new Error('A parent limit stops this Sparks spend for today.');
  }
}

async function sparksSpentToday(studentId: string): Promise<number> {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const snap = await getDocs(query(
    collection(db, 'users', studentId, 'spark_transactions'),
    where('createdAt', '>=', Timestamp.fromDate(start)),
    limit(100),
  ));
  return snap.docs.reduce((sum, item) => {
    const amount = Number(item.data().amount ?? 0);
    return amount < 0 ? sum + Math.abs(amount) : sum;
  }, 0);
}

export { defaultChildControls };

export async function getParentsOfStudent(studentId: string): Promise<{ id: string; data: UserProfile }[]> {
  const snap = await getDocs(query(collection(db, 'users'), where('childIds', 'array-contains', studentId)));
  return snap.docs.map(item => ({ id: item.id, data: item.data() as UserProfile }));
}

export async function getChildrenProfiles(parentId: string): Promise<{ id: string; data: UserProfile }[]> {
  const parent = await getUser(parentId);
  if (!parent?.childIds?.length) return [];
  const results: { id: string; data: UserProfile }[] = [];
  for (const cid of parent.childIds) {
    const u = await getUser(cid);
    if (u) results.push({ id: cid, data: u });
  }
  return results;
}

export async function seedDemoData(adminId: string): Promise<{ coursesCreated: number; lessonsCreated: number }> {
  const { SEED_COURSES } = await import('./seed-data');
  let coursesCreated = 0;
  let lessonsCreated = 0;

  for (const seedCourse of SEED_COURSES) {
    const courseId = await createCourse({
      title: seedCourse.title,
      description: seedCourse.description,
      subject: seedCourse.subject,
      thumbnailUrl: seedCourse.thumbnailUrl,
      ownerId: adminId,
      ownerName: 'Demo Teacher',
      status: 'published',
      platformSeed: true,
    });
    coursesCreated++;

    for (const seedModule of seedCourse.modules) {
      const moduleId = await createModule(courseId, {
        title: seedModule.title,
        description: seedModule.description,
        courseId,
        order: seedModule.order,
      });

      for (const seedLesson of seedModule.lessons) {
        const lessonId = await createLesson(courseId, moduleId, {
          title: seedLesson.title,
          moduleId,
          courseId,
          order: seedLesson.order,
          contentSources: seedLesson.contentSources,
          status: 'published',
        });
        await saveAiOutputsToLesson(courseId, moduleId, lessonId, seedLesson.aiOutputs);
        lessonsCreated++;
      }
    }
  }

  return { coursesCreated, lessonsCreated };
}

export async function getModules(courseId: string): Promise<Module[]> {
  const snap = await getDocs(query(collection(db, 'courses', courseId, 'modules'), orderBy('order', 'asc')));
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Module));
}

/**
 * Course curriculum for the public course page.
 *
 * Chapters are readable without an account; lessons are not, because lesson
 * documents carry the generated content the paywall protects. Signed-out
 * visitors therefore get chapter titles and the page invites them to sign in
 * for the lesson list, rather than the whole request failing.
 */
export async function getPublicCurriculum(courseId: string): Promise<{
  module: Module; lessons: Lesson[]; lessonsHidden: boolean;
}[]> {
  const modSnap = await getDocs(
    query(collection(db, 'courses', courseId, 'modules'), orderBy('order', 'asc')),
  );
  const out: { module: Module; lessons: Lesson[]; lessonsHidden: boolean }[] = [];
  for (const m of modSnap.docs) {
    const module = { id: m.id, ...m.data() } as Module;
    try {
      const les = await getDocs(
        query(collection(db, 'courses', courseId, 'modules', m.id, 'lessons'), orderBy('order', 'asc')),
      );
      out.push({ module, lessons: les.docs.map(d => ({ id: d.id, ...d.data() } as Lesson)), lessonsHidden: false });
    } catch {
      out.push({ module, lessons: [], lessonsHidden: true });
    }
  }
  return out;
}

export async function getEnrollmentsForCourse(courseId: string): Promise<{ studentId: string; progress: number; completedLessons: string[] }[]> {
  const snap = await getDocs(collection(db, 'courses', courseId, 'enrollments'));
  return snap.docs.map(d => {
    const data = d.data();
    return { studentId: d.id, progress: data.progress ?? 0, completedLessons: data.completedLessons ?? [] };
  });
}

// ─── Grades ───────────────────────────────────────────────────

export interface Grade {
  id: string;
  studentId: string;
  studentName: string;
  courseId: string;
  lessonId?: string;
  assignmentId?: string;
  examId?: string;
  type: 'quiz' | 'assignment' | 'exam' | 'participation' | 'custom';
  label: string;
  score: number;
  maxScore: number;
  weight?: number;
  teacherNote?: string;
  gradedAt?: Timestamp;
  gradedBy?: string;
}

export interface GradeWeights {
  quiz: number;
  assignment: number;
  exam: number;
  participation: number;
}

const DEFAULT_WEIGHTS: GradeWeights = { quiz: 30, assignment: 40, exam: 20, participation: 10 };

export async function createGrade(grade: Omit<Grade, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'grades'), { ...grade, gradedAt: serverTimestamp() });
  return ref.id;
}

export async function updateGrade(gradeId: string, updates: Partial<Grade>) {
  await updateDoc(doc(db, 'grades', gradeId), updates);
}

export async function getGradesForCourse(courseId: string): Promise<Grade[]> {
  const q = query(collection(db, 'grades'), where('courseId', '==', courseId), orderBy('gradedAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Grade));
}

export async function getGradesForStudent(studentId: string): Promise<Grade[]> {
  const q = query(collection(db, 'grades'), where('studentId', '==', studentId), orderBy('gradedAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Grade));
}

export async function getGradeWeights(courseId: string): Promise<GradeWeights> {
  const snap = await getDoc(doc(db, 'grade_weights', courseId));
  return snap.exists() ? (snap.data() as GradeWeights) : DEFAULT_WEIGHTS;
}

export async function setGradeWeights(courseId: string, weights: GradeWeights) {
  await setDoc(doc(db, 'grade_weights', courseId), weights);
}

export async function deleteGrade(gradeId: string) {
  await deleteDoc(doc(db, 'grades', gradeId));
}

// ─── Assignments ──────────────────────────────────────────────

export interface Assignment {
  id: string;
  courseId: string;
  moduleId?: string;
  title: string;
  description: string;
  dueDate: Timestamp;
  maxScore: number;
  submissionType: 'text' | 'link' | 'any';
  status: 'draft' | 'published';
  allowLate: boolean;
  createdBy: string;
  bloom?: string;
  createdAt?: Timestamp;
  sendTo?: 'class' | 'student' | 'institution';
  studentId?: string;
  essay?: boolean;
  essayLevel?: string;
  essayType?: string;
  essayRubric?: string;
  essaySubject?: string;
  essayBoard?: string;
  essayWordTarget?: number;
  essayReferencing?: string;
  essayDegreeStyle?: 'uk' | 'cgpa';
}

export interface AssignmentSubmission {
  id: string;
  assignmentId: string;
  studentId: string;
  studentName: string;
  courseId: string;
  content?: string;
  linkUrl?: string;
  submittedAt?: Timestamp;
  isLate: boolean;
  score?: number;
  feedback?: string;
  gradedAt?: Timestamp;
  integrityScore?: number;
  integrityFlag?: boolean;
  integritySignals?: {
    pasteEvents?: number;
    largeInsertChars?: number;
    focusLosses?: number;
    secondsToAnswer?: number;
  };
}

export async function createAssignment(data: Omit<Assignment, 'id'>): Promise<string> {
  const { tagBloom } = await import('./insights/analytics');
  const bloom = data.bloom || tagBloom(`${data.title} ${data.description}`);
  const ref = await addDoc(collection(db, 'assignments'), { ...data, bloom, createdAt: serverTimestamp() });
  return ref.id;
}

export async function updateAssignment(id: string, data: Partial<Assignment>) {
  await updateDoc(doc(db, 'assignments', id), data);
}

export async function deleteAssignment(id: string) {
  await deleteDoc(doc(db, 'assignments', id));
}

export async function getAssignmentsForCourse(courseId: string): Promise<Assignment[]> {
  const q = query(collection(db, 'assignments'), where('courseId', '==', courseId), orderBy('dueDate', 'asc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Assignment));
}

export async function getAssignmentsForStudent(courseIds: string[]): Promise<Assignment[]> {
  if (!courseIds.length) return [];
  const results: Assignment[] = [];
  for (const cid of courseIds) {
    const q = query(collection(db, 'assignments'), where('courseId', '==', cid), where('status', '==', 'published'), orderBy('dueDate', 'asc'));
    const snap = await getDocs(q);
    snap.docs.forEach(d => results.push({ id: d.id, ...d.data() } as Assignment));
  }
  return results;
}

export async function submitAssignment(data: Omit<AssignmentSubmission, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'assignment_submissions'), { ...data, submittedAt: serverTimestamp() });
  return ref.id;
}

export async function getAssignmentSubmissions(assignmentId: string): Promise<AssignmentSubmission[]> {
  const q = query(collection(db, 'assignment_submissions'), where('assignmentId', '==', assignmentId), orderBy('submittedAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as AssignmentSubmission));
}

export async function getStudentSubmissionsForCourse(studentId: string, courseId: string): Promise<AssignmentSubmission[]> {
  const q = query(collection(db, 'assignment_submissions'), where('studentId', '==', studentId), where('courseId', '==', courseId));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as AssignmentSubmission));
}

export async function gradeAssignmentSubmission(submissionId: string, score: number, feedback: string) {
  await updateDoc(doc(db, 'assignment_submissions', submissionId), { score, feedback, gradedAt: serverTimestamp() });
}

// ─── Exams ────────────────────────────────────────────────────

export interface ExamQuestion {
  id: string;
  type: 'multiple_choice' | 'short_answer' | 'true_false';
  question: string;
  options?: string[];
  answer: string;
  points: number;
  explanation?: string;
}

export interface Exam {
  id: string;
  courseId: string;
  title: string;
  description?: string;
  questions: ExamQuestion[];
  timeLimit?: number;
  passingScore: number;
  status: 'draft' | 'published';
  availableFrom?: Timestamp;
  availableTo?: Timestamp;
  /** Learner level from the shared list. Older exams omit it. */
  level?: string;
  subject?: string;
  /** Exam board style id from the shared board list. */
  boardStyle?: string;
  createdBy: string;
  createdAt?: Timestamp;
}

export interface ExamSubmission {
  id: string;
  examId: string;
  studentId: string;
  studentName: string;
  courseId: string;
  answers: Record<string, string>;
  score: number;
  maxScore: number;
  passed: boolean;
  timeTakenSeconds?: number;
  submittedAt?: Timestamp;
  integritySignals?: {
    pasteEvents?: number;
    largeInsertChars?: number;
    focusLosses?: number;
    secondsToAnswer?: number;
  };
}

export async function createExam(data: Omit<Exam, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'exams'), { ...data, createdAt: serverTimestamp() });
  return ref.id;
}

export async function updateExam(id: string, data: Partial<Exam>) {
  await updateDoc(doc(db, 'exams', id), data);
}

export async function deleteExam(id: string) {
  await deleteDoc(doc(db, 'exams', id));
}

export async function getExamsForCourse(courseId: string): Promise<Exam[]> {
  const q = query(collection(db, 'exams'), where('courseId', '==', courseId), orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Exam));
}

export async function getPublishedExamsForStudent(courseIds: string[]): Promise<Exam[]> {
  if (!courseIds.length) return [];
  const results: Exam[] = [];
  for (const cid of courseIds) {
    const q = query(collection(db, 'exams'), where('courseId', '==', cid), where('status', '==', 'published'));
    const snap = await getDocs(q);
    snap.docs.forEach(d => results.push({ id: d.id, ...d.data() } as Exam));
  }
  return results;
}

export async function submitExam(data: Omit<ExamSubmission, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'exam_submissions'), { ...data, submittedAt: serverTimestamp() });
  return ref.id;
}

export async function getExamSubmissions(examId: string): Promise<ExamSubmission[]> {
  const q = query(collection(db, 'exam_submissions'), where('examId', '==', examId), orderBy('submittedAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as ExamSubmission));
}

export async function getStudentExamSubmission(examId: string, studentId: string): Promise<ExamSubmission | null> {
  const q = query(collection(db, 'exam_submissions'), where('examId', '==', examId), where('studentId', '==', studentId), limit(1));
  const snap = await getDocs(q);
  return snap.empty ? null : ({ id: snap.docs[0].id, ...snap.docs[0].data() } as ExamSubmission);
}

// ─── Calendar Events ──────────────────────────────────────────

export interface CalendarEvent {
  id: string;
  title: string;
  description?: string;
  startDate: Timestamp;
  endDate?: Timestamp;
  type: 'assignment' | 'exam' | 'event' | 'holiday' | 'class' | 'payment';
  courseId?: string;
  audience: 'all' | 'students' | 'teachers' | 'parents';
  /** Several audiences at once. `audience` is kept for older rows. */
  targets?: string[];
  createdBy: string;
  createdAt?: Timestamp;
}

export async function getCalendarEvents(options: { courseId?: string; audience?: string } = {}): Promise<CalendarEvent[]> {
  let q;
  if (options.courseId) {
    q = query(collection(db, 'calendar_events'), where('courseId', '==', options.courseId), orderBy('startDate', 'asc'));
  } else {
    q = query(collection(db, 'calendar_events'), orderBy('startDate', 'asc'), limit(100));
  }
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as CalendarEvent));
}

export async function createCalendarEvent(data: Omit<CalendarEvent, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'calendar_events'), { ...data, createdAt: serverTimestamp() });
  return ref.id;
}

export async function deleteCalendarEvent(id: string) {
  await deleteDoc(doc(db, 'calendar_events', id));
}

// ─── Announcements ────────────────────────────────────────────

export interface Announcement {
  id: string;
  title: string;
  content: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  audience: 'all' | 'students' | 'teachers' | 'parents';
  /** Several audiences at once. `audience` is kept for older rows. */
  targets?: string[];
  courseId?: string;
  pinned: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  expiresAt?: Timestamp;
}

export async function getAnnouncements(audience: string, courseId?: string): Promise<Announcement[]> {
  const q = query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(50));
  const snap = await getDocs(q);
  return snap.docs
    .map(d => ({ id: d.id, ...d.data() } as Announcement))
    .filter(a => announcementVisible(a, audience) || (courseId && a.courseId === courseId));
}

function announcementVisible(item: { audience?: string; targets?: string[] }, audience: string): boolean {
  if (audience === 'admin') return true;
  const targets = item.targets?.length ? item.targets : [item.audience];
  if (audience === 'all') return targets.includes('all') || targets.includes('marketplace');
  return targets.includes('all') || targets.includes(audience) || targets.includes('marketplace');
}

export async function createAnnouncement(data: Omit<Announcement, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'announcements'), { ...data, createdAt: serverTimestamp() });
  return ref.id;
}

export async function updateAnnouncement(id: string, data: Partial<Announcement>) {
  await updateDoc(doc(db, 'announcements', id), data);
}

export async function deleteAnnouncement(id: string) {
  await deleteDoc(doc(db, 'announcements', id));
}

// ─── Notifications ────────────────────────────────────────────

export interface Notification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'grade' | 'assignment' | 'announcement' | 'message' | 'exam' | 'integrity' | 'payment' | 'general';
  link?: string;
  read: boolean;
  createdAt?: Timestamp;
}

const PUSH_BY_TYPE: Partial<Record<Notification['type'], PushCategory>> = {
  grade: 'grades',
  assignment: 'assignments',
};

export async function createNotification(
  data: Omit<Notification, 'id'> & { pushCategory?: PushCategory },
): Promise<void> {
  const { pushCategory, ...stored } = data;
  await addDoc(collection(db, 'notifications'), { ...stored, read: false, createdAt: serverTimestamp() });
  const category = pushCategory ?? PUSH_BY_TYPE[stored.type] ?? 'general';
  await requestPush({
    recipientUid: stored.userId,
    category,
    title: stored.title,
    body: stored.message,
    link: stored.link,
  }).catch(() => {});
}

export async function getNotifications(userId: string): Promise<Notification[]> {
  const q = query(collection(db, 'notifications'), where('userId', '==', userId), orderBy('createdAt', 'desc'), limit(20));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Notification));
}

export async function getUnreadNotificationCount(userId: string): Promise<number> {
  const q = query(collection(db, 'notifications'), where('userId', '==', userId), where('read', '==', false));
  const snap = await getDocs(q);
  return snap.size;
}

export async function markNotificationRead(notifId: string) {
  await updateDoc(doc(db, 'notifications', notifId), { read: true });
}

export async function markAllNotificationsRead(userId: string) {
  const q = query(collection(db, 'notifications'), where('userId', '==', userId), where('read', '==', false));
  const snap = await getDocs(q);
  const batch = writeBatch(db);
  snap.docs.forEach(d => batch.update(d.ref, { read: true }));
  await batch.commit();
}

// ─── Chat Messages ────────────────────────────────────────────

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  content: string;
  type: 'text' | 'announcement';
  createdAt?: Timestamp;
}

export async function sendChatMessage(data: Omit<ChatMessage, 'id'>): Promise<void> {
  await addDoc(collection(db, 'chat_messages'), { ...data, createdAt: serverTimestamp() });
}

export async function getChatMessages(roomId: string): Promise<ChatMessage[]> {
  const q = query(collection(db, 'chat_messages'), where('roomId', '==', roomId), orderBy('createdAt', 'asc'), limit(100));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as ChatMessage));
}

export async function deleteChatMessage(msgId: string) {
  await deleteDoc(doc(db, 'chat_messages', msgId));
}

// ─── Academic Integrity ───────────────────────────────────────

export interface IntegrityReport {
  id: string;
  submissionId?: string;
  submissionType: 'assignment' | 'exam' | 'upload';
  studentId: string;
  studentName: string;
  courseId: string;
  assignmentTitle?: string;
  contentSnippet: string;
  aiScore: number;
  plagiarismScore: number;
  flags: string[];
  recommendation: string;
  status: 'pending' | 'clean' | 'suspicious' | 'violation';
  reviewedBy?: string;
  resolution?: string;
  createdAt?: Timestamp;
}

export async function createIntegrityReport(data: Omit<IntegrityReport, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'integrity_reports'), { ...data, createdAt: serverTimestamp() });
  if (data.flags.length > 0) {
    const listed = data.flags.slice(0, 4).join(', ');
    await createNotification({
      userId: data.studentId,
      title: 'Work flagged for review',
      message: `${data.assignmentTitle ?? 'A submission'} was flagged: ${listed}.`,
      type: 'integrity',
      link: '/dashboard/student/assignments',
      read: false,
      pushCategory: 'flags',
    }).catch(() => {});
  }
  return ref.id;
}

export async function getIntegrityReportsForTeacher(teacherId: string): Promise<IntegrityReport[]> {
  const courses = await getTeacherCourses(teacherId);
  const results: IntegrityReport[] = [];
  for (const c of courses) {
    const q = query(collection(db, 'integrity_reports'), where('courseId', '==', c.id), orderBy('createdAt', 'desc'), limit(20));
    const snap = await getDocs(q);
    snap.docs.forEach(d => results.push({ id: d.id, ...d.data() } as IntegrityReport));
  }
  return results;
}

export async function updateIntegrityReport(id: string, data: Partial<IntegrityReport>) {
  await updateDoc(doc(db, 'integrity_reports', id), data);
}

// ─── Invoices / Billing ───────────────────────────────────────

export interface Invoice {
  id: string;
  studentId: string;
  studentName: string;
  parentId?: string;
  courseId?: string;
  description: string;
  amount: number;
  currency: string;
  status: 'draft' | 'sent' | 'paid' | 'overdue' | 'cancelled';
  dueDate: Timestamp;
  paidAt?: Timestamp;
  discount?: number;
  stripePaymentIntentId?: string;
  createdBy: string;
  createdAt?: Timestamp;
}

export async function createInvoice(data: Omit<Invoice, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'invoices'), { ...data, createdAt: serverTimestamp() });
  return ref.id;
}

export async function updateInvoiceStatus(invoiceId: string, status: Invoice['status'], paidAt?: Date) {
  const updates: Record<string, unknown> = { status };
  if (paidAt) updates.paidAt = Timestamp.fromDate(paidAt);
  await updateDoc(doc(db, 'invoices', invoiceId), updates);
}

export async function getInvoicesForStudent(studentId: string): Promise<Invoice[]> {
  const q = query(collection(db, 'invoices'), where('studentId', '==', studentId), orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Invoice));
}

export async function getInvoicesForTeacher(teacherId: string): Promise<Invoice[]> {
  const q = query(collection(db, 'invoices'), where('createdBy', '==', teacherId), orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Invoice));
}

export async function getAllInvoices(): Promise<Invoice[]> {
  const q = query(collection(db, 'invoices'), orderBy('createdAt', 'desc'), limit(100));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Invoice));
}

export async function deleteInvoice(id: string) {
  await deleteDoc(doc(db, 'invoices', id));
}

// ─── Resources ────────────────────────────────────────────────

export interface Resource {
  id: string;
  title: string;
  description?: string;
  type: 'pdf' | 'video' | 'link' | 'doc' | 'other';
  url: string;
  courseId?: string;
  subject?: string;
  tags: string[];
  uploadedBy: string;
  uploadedByName: string;
  uploadedAt?: Timestamp;
  isPublic: boolean;
  price?: number;
  currency?: string;
}

export async function createResource(data: Omit<Resource, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'resources'), { ...data, uploadedAt: serverTimestamp() });
  return ref.id;
}

export async function getResources(courseId?: string): Promise<Resource[]> {
  let q;
  if (courseId) {
    q = query(collection(db, 'resources'), where('courseId', '==', courseId), orderBy('uploadedAt', 'desc'));
  } else {
    q = query(collection(db, 'resources'), where('isPublic', '==', true), orderBy('uploadedAt', 'desc'), limit(50));
  }
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Resource));
}

export async function deleteResource(id: string) {
  await deleteDoc(doc(db, 'resources', id));
}

// ─── Behaviour / Merit Records ────────────────────────────────

export interface BehaviourRecord {
  id: string;
  studentId: string;
  studentName: string;
  courseId?: string;
  type: 'merit' | 'demerit' | 'commendation' | 'warning' | 'note';
  points: number;
  description: string;
  recordedBy: string;
  recordedByName: string;
  createdAt?: Timestamp;
}

export async function createBehaviourRecord(data: Omit<BehaviourRecord, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'behaviour_records'), { ...data, createdAt: serverTimestamp() });
  return ref.id;
}

export async function getBehaviourRecordsForStudent(studentId: string): Promise<BehaviourRecord[]> {
  const q = query(collection(db, 'behaviour_records'), where('studentId', '==', studentId), orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as BehaviourRecord));
}

export async function getBehaviourRecordsForTeacher(teacherId: string): Promise<BehaviourRecord[]> {
  const q = query(collection(db, 'behaviour_records'), where('recordedBy', '==', teacherId), orderBy('createdAt', 'desc'), limit(50));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as BehaviourRecord));
}

// ─── Helpdesk Tickets ─────────────────────────────────────────

export interface SupportTicket {
  id: string;
  userId: string;
  userName: string;
  userRole: string;
  subject: string;
  description: string;
  category: 'technical' | 'academic' | 'billing' | 'general';
  priority: 'low' | 'normal' | 'high' | 'urgent';
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  assignedTo?: string;
  response?: string;
  respondedAt?: Timestamp;
  createdAt?: Timestamp;
}

export async function createSupportTicket(data: Omit<SupportTicket, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'support_tickets'), { ...data, status: 'open', createdAt: serverTimestamp() });
  return ref.id;
}

export async function getSupportTickets(userId: string, role: string): Promise<SupportTicket[]> {
  let q;
  if (role === 'admin') {
    q = query(collection(db, 'support_tickets'), orderBy('createdAt', 'desc'), limit(50));
  } else {
    q = query(collection(db, 'support_tickets'), where('userId', '==', userId), orderBy('createdAt', 'desc'));
  }
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as SupportTicket));
}

export async function updateSupportTicket(id: string, data: Partial<SupportTicket>) {
  await updateDoc(doc(db, 'support_tickets', id), data);
}

// ─── Tasks (Student To-Do) ────────────────────────────────────

export interface Task {
  id: string;
  userId: string;
  title: string;
  description?: string;
  dueDate?: Timestamp;
  completed: boolean;
  priority: 'low' | 'normal' | 'high';
  courseId?: string;
  createdAt?: Timestamp;
}

export async function createTask(data: Omit<Task, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'tasks'), { ...data, createdAt: serverTimestamp() });
  return ref.id;
}

export async function getTasks(userId: string): Promise<Task[]> {
  const q = query(collection(db, 'tasks'), where('userId', '==', userId), orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Task));
}

export async function updateTask(id: string, data: Partial<Task>) {
  await updateDoc(doc(db, 'tasks', id), data);
}

export async function deleteTask(id: string) {
  await deleteDoc(doc(db, 'tasks', id));
}

// ─── Daily Goals (accountability system) ──────────────────────────────────────

export type GoalCategory = 'study' | 'homework' | 'revision' | 'reading' | 'practice' | 'personal' | 'other';
export type GoalStatus = 'not_started' | 'in_progress' | 'completed' | 'overdue' | 'excused';

export interface DailyGoal {
  id: string;
  studentId: string;
  studentName?: string;
  /** Local date key YYYY-MM-DD so a day's goals group without timezone drift. */
  dateKey: string;
  title: string;
  category: GoalCategory;
  /** Minutes the student estimated. */
  estimateMinutes: number;
  /** Deadline as HH:mm local time. */
  deadline: string;
  courseId?: string;
  courseLabel?: string;
  status: GoalStatus;
  startedAt?: Timestamp;
  completedAt?: Timestamp;
  /** Actual minutes taken, filled on completion. */
  actualMinutes?: number;
  xpAwarded?: number;
  excuseReason?: string;
  excusedBy?: string;
  /** Which parent alerts already fired, so we never double-notify. */
  notifiedNotStarted?: boolean;
  notifiedMissed?: boolean;
  /** Set once the miss count reaches the teacher step. */
  teacherFlagged?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  /**
   * Richer plan. Optional on purpose: the mobile DailyGoal reader ignores
   * fields it does not know, and the required fields above are unchanged.
   */
  targetKind?: 'free_text' | 'unit' | 'lessons' | 'revision' | 'quiz_score' | 'studio';
  unitId?: string;
  unitTitle?: string;
  lessonIds?: string[];
  freeTextTarget?: string;
  startDate?: string;
  endDate?: string;
  recurrence?: 'none' | 'daily' | 'weekdays' | 'weekly';
  checklist?: { id: string; label: string; done: boolean }[];
  reminderMinutes?: number;
  reflection?: string;
  sparksBonus?: number;
  /** Set only by the server when the Sparks bonus is granted. */
  sparksAwarded?: boolean;
  progress?: number;
  source?: 'student' | 'self' | 'parent' | 'ai' | 'et_ai' | 'teacher' | 'institution';
  /** Who added the goal. They are the only adult who can delete it. */
  assignedBy?: string;
  /** What the goal opens. Note text is never copied onto the goal. */
  link?: { type: 'course' | 'lesson' | 'assignment' | 'exam' | 'note'; id: string };
  lessonId?: string;
  /** Note only. It does not hide the goal from a linked parent. */
  parentVisibility?: boolean;
  /** Note only. Teachers and linked parents can still read the goal. */
  private?: boolean;
  rescheduleCount?: number;
  rescheduleLimit?: number;
  rescheduleLog?: { at: string; fromDate: string; toDate: string; fromTime: string; toTime: string }[];
  catchUp?: boolean;
  missCount?: number;
  assignedByName?: string;
  priorityStar?: boolean;
  order?: number;
  dueDateKey?: string;
  suggestedBy?: string;
  suggestedByName?: string;
  cosignedBy?: string;
  cosignedAt?: string;
  parentNote?: string;
  focusMinutes?: number;
  completedLessonIds?: string[];
  quizScore?: number;
  priority?: 'low' | 'medium' | 'high';
  reminderTime?: string;
  quizTarget?: number;
  studioTask?: string;
  shareWithTeachers?: boolean;
  teacherIds?: string[];
  reactions?: { parentId: string; emoji: string; at: string }[];
  pomodoroWork?: number;
  pomodoroBreak?: number;
  reflectionPrompt?: string;
  reward?: string;
  lessonTitles?: string[];
}

/** Local YYYY-MM-DD (not UTC) — goals are a "today" concept for the student. */
export function goalDateKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export async function createDailyGoal(data: Omit<DailyGoal, 'id' | 'createdAt'>): Promise<string> {
  const ref = await addDoc(collection(db, 'daily_goals'), omitUndefined({
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
  return ref.id;
}

function mapDailyGoal(id: string, data: Record<string, unknown>): DailyGoal | null {
  const core = coerceDailyGoal(id, data);
  if (!core) return null;
  return { ...(data as unknown as DailyGoal), ...core };
}

export async function getDailyGoals(studentId: string, dateKey?: string): Promise<DailyGoal[]> {
  // Single-field equality queries only — avoids composite index requirements.
  const q = query(collection(db, 'daily_goals'), where('studentId', '==', studentId));
  const snap = await getDocs(q);
  const all = snap.docs.flatMap(d => {
    const goal = mapDailyGoal(d.id, d.data() as Record<string, unknown>);
    return goal ? [goal] : [];
  });
  const filtered = dateKey ? all.filter(g => g.dateKey === dateKey) : all;
  return filtered.sort((a, b) => (a.deadline || '').localeCompare(b.deadline || ''));
}

/** Live goals feed — used by the student page and the parent dashboard. */
export function subscribeDailyGoals(
  studentId: string, cb: (goals: DailyGoal[]) => void, dateKey?: string
): () => void {
  return onSnapshot(
    query(collection(db, 'daily_goals'), where('studentId', '==', studentId)),
    snap => {
      const all = snap.docs.flatMap(d => {
        const goal = mapDailyGoal(d.id, d.data() as Record<string, unknown>);
        return goal ? [goal] : [];
      });
      const filtered = dateKey ? all.filter(g => g.dateKey === dateKey) : all;
      cb(filtered.sort((a, b) => (a.deadline || '').localeCompare(b.deadline || '')));
    },
    () => cb([])
  );
}

/** Goals that name this teacher. Class goals are loaded per student as well. */
export function subscribeTeacherGoals(teacherId: string, cb: (goals: DailyGoal[]) => void): () => void {
  return onSnapshot(
    query(collection(db, 'daily_goals'), where('teacherIds', 'array-contains', teacherId)),
    snap => {
      const all = snap.docs.flatMap(d => {
        const goal = mapDailyGoal(d.id, d.data() as Record<string, unknown>);
        return goal ? [goal] : [];
      });
      cb(all.sort((a, b) => (b.dateKey || '').localeCompare(a.dateKey || '')));
    },
    () => cb([]),
  );
}

/** Students in a class space where this person is staff. */
export async function classMemberIds(teacherId: string): Promise<string[]> {
  const snap = await getDocs(query(collection(db, 'spaces'), where('staffIds', 'array-contains', teacherId)));
  const ids = new Set<string>();
  snap.docs.forEach((row) => {
    const data = row.data() as { kind?: string; memberIds?: unknown };
    if (data.kind && data.kind !== 'class') return;
    const members = Array.isArray(data.memberIds) ? data.memberIds : [];
    members.forEach((id) => {
      if (typeof id === 'string' && id && id !== teacherId) ids.add(id);
    });
  });
  return [...ids];
}

export async function updateDailyGoal(id: string, data: Partial<DailyGoal> & Record<string, unknown>) {
  await updateDoc(doc(db, 'daily_goals', id), omitUndefined({ ...data, updatedAt: serverTimestamp() }) as Record<string, unknown>);
}

export async function deleteDailyGoal(id: string) {
  await deleteDoc(doc(db, 'daily_goals', id));
}

export async function startDailyGoal(id: string) {
  await updateDailyGoal(id, { status: 'in_progress', startedAt: serverTimestamp() } as Partial<DailyGoal>);
}

/** Complete a goal, award XP (bonus on time) and notify the linked parents. */
export async function completeDailyGoal(
  goal: DailyGoal, onTime: boolean
): Promise<{ xp: number }> {
  const xp = onTime ? 50 : 25;
  const started = goal.startedAt?.toMillis?.();
  await updateDailyGoal(goal.id, {
    status: 'completed',
    completedAt: serverTimestamp(),
    xpAwarded: xp,
    ...(started ? { actualMinutes: Math.max(1, Math.round((Date.now() - started) / 60000)) } : {}),
  } as Partial<DailyGoal>);
  try {
    await updateDoc(doc(db, 'users', goal.studentId), { xp: increment(xp), updatedAt: serverTimestamp() });
  } catch { /* XP is best-effort */ }
  return { xp };
}

/** Parent-side waiver: protects the streak and stops further alerts. */
export async function excuseDailyGoal(id: string, reason: string, parentName: string) {
  await updateDailyGoal(id, {
    status: 'excused', excuseReason: reason, excusedBy: parentName, notifiedMissed: true,
  });
}

/** Consecutive days where every goal set that day was completed or excused. */
export function computeGoalStreak(goals: DailyGoal[]): number {
  return streakFromGoals(goals);
}

/** All of a parent's children's goals for a date — powers the parent feed. */
export async function getChildrenDailyGoals(
  parentId: string, dateKey?: string
): Promise<{ childId: string; childName: string; goals: DailyGoal[] }[]> {
  const children = await getChildrenProfiles(parentId);
  return Promise.all(children.map(async c => ({
    childId: c.id,
    childName: c.data.name || 'Student',
    goals: await getDailyGoals(c.id, dateKey).catch(() => []),
  })));
}

/** Student first, then a linked parent, then the ET subject teachers. */
export async function checkGoalAlerts(
  studentId: string,
  studentName: string,
  goals: DailyGoal[],
  ageTier?: 'under13' | 'teen' | 'adult',
) {
  const now = new Date();
  const limits = limitsForAge(ageTier ?? 'teen');
  const parents = await getDocs(
    query(collection(db, 'users'), where('childIds', 'array-contains', studentId))
  ).catch(() => null);

  for (const goal of goals) {
    const [h, m] = (goal.deadline || '23:59').split(':').map(Number);
    const due = new Date(now); due.setHours(h || 23, m || 59, 0, 0);
    const overdue = now > due;
    const openMiss = overdue && goal.status !== 'completed' && goal.status !== 'excused' && !goal.notifiedMissed;

    if (openMiss) {
      const already = goals.filter((item) => item.status === 'overdue' || item.notifiedMissed).length;
      const misses = already + 1;
      const step = escalationFor(misses, limits);
      const message = `"${goal.title}" wasn't completed. It was due at ${goal.deadline}.`;
      await createNotification({
        userId: studentId,
        title: 'A goal is still open',
        message,
        type: 'general',
        link: '/dashboard/student/goals',
        read: false,
        pushCategory: 'goals',
      }).catch(() => {});
      if (step.parentNotify && parents && !parents.empty) {
        await Promise.all(parents.docs.map((parent) => createNotification({
          userId: parent.id,
          title: `${studentName} missed a goal`,
          message,
          type: 'general',
          link: '/dashboard/parent/goals',
          read: false,
          pushCategory: 'goals',
        }).catch(() => {})));
      }
      const patch: Partial<DailyGoal> = { notifiedMissed: true };
      if (step.teacherFlag && goal.teacherIds?.length && !goal.teacherFlagged) {
        await Promise.all(goal.teacherIds.map((teacherId) => createNotification({
          userId: teacherId,
          title: `${studentName} is past the miss limit`,
          message: `${misses} goals were missed. Class adherence has the count.`,
          type: 'general',
          link: '/dashboard/teacher/goals',
          read: false,
          pushCategory: 'goals',
        }).catch(() => {})));
        patch.teacherFlagged = true;
      }
      await updateDailyGoal(goal.id, patch);
      continue;
    }

    if (
      !parents || parents.empty || overdue || goal.status !== 'not_started' || goal.notifiedNotStarted
      || due.getTime() - now.getTime() >= 60 * 60 * 1000
    ) continue;

    const message = `"${goal.title}" is due at ${goal.deadline} and hasn't been started yet.`;
    await Promise.all(parents.docs.map((parent) => createNotification({
      userId: parent.id,
      title: `${studentName} hasn't started a goal`,
      message,
      type: 'general',
      link: '/dashboard/parent/goals',
      read: false,
      pushCategory: 'goals',
    }).catch(() => {})));
    await updateDailyGoal(goal.id, { notifiedNotStarted: true });
  }
}


// ─── Attendance ───────────────────────────────────────────────────────────────

export interface AttendanceEntry {
  studentId: string;
  studentName: string;
  status: 'present' | 'absent' | 'late' | 'excused';
  /** Why the student was absent or excused. Holidays are not stored as absences. */
  note?: string;
  source?: 'automatic' | 'manual';
}

export interface AttendanceRecord {
  id?: string;
  courseId: string;
  courseTitle: string;
  lessonId: string;
  lessonTitle: string;
  teacherId: string;
  date: Timestamp;
  records: AttendanceEntry[];
  studentIds?: string[];
  parentIds?: string[];
  institutionId?: string;
  dateKey?: string;
}

export async function createAttendanceRecord(data: Omit<AttendanceRecord, 'id'>): Promise<string> {
  const studentIds = [...new Set(data.records.map(entry => entry.studentId))];
  const parentIds = new Set<string>(data.parentIds ?? []);
  for (const studentId of studentIds) {
    const parents = await getDocs(query(collection(db, 'users'), where('childIds', 'array-contains', studentId))).catch(() => null);
    parents?.docs.forEach(parent => parentIds.add(parent.id));
  }
  const dateKey = data.dateKey || (data.date?.toDate ? data.date.toDate().toISOString().slice(0, 10) : undefined);
  if (!dateKey) throw new Error('Attendance needs a date.');
  const recordId = [data.courseId, data.lessonId, dateKey].map(part => encodeURIComponent(part)).join(':');
  const ref = doc(db, 'attendance_records', recordId);
  await setDoc(ref, omitUndefined({
    ...data, studentIds, parentIds: [...parentIds], dateKey,
    createdAt: serverTimestamp(),
  }));
  await notifyAttendance(data).catch(() => {});
  return ref.id;
}

async function notifyAttendance(data: Omit<AttendanceRecord, 'id'>) {
  const notable = data.records.filter(entry => entry.status === 'absent' || entry.status === 'late');
  for (const entry of notable) {
    const title = entry.status === 'absent' ? 'Marked absent' : 'Marked late';
    const message = `${entry.studentName} was marked ${entry.status} for ${data.lessonTitle} (${data.courseTitle}).`;
    await createNotification({
      userId: entry.studentId,
      title,
      message,
      type: 'general',
      link: '/dashboard/student/attendance',
      read: false,
      pushCategory: 'attendance',
    }).catch(() => {});
    const parents = await getDocs(
      query(collection(db, 'users'), where('childIds', 'array-contains', entry.studentId)),
    ).catch(() => null);
    if (!parents) continue;
    await Promise.all(parents.docs.map(parent => createNotification({
      userId: parent.id,
      title,
      message,
      type: 'general',
      link: '/dashboard/parent',
      read: false,
      pushCategory: 'attendance',
    }).catch(() => {})));
  }
}

/** Inbox row plus a digest push. A scheduler can call this for each recipient. */
export async function sendDigest(recipientUid: string, title: string, message: string, link?: string) {
  await createNotification({
    userId: recipientUid,
    title,
    message,
    type: 'general',
    link,
    read: false,
    pushCategory: 'digests',
  });
}

export async function getAttendanceForCourse(courseId: string): Promise<AttendanceRecord[]> {
  const q = query(collection(db, 'attendance_records'), where('courseId', '==', courseId), orderBy('date', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as AttendanceRecord));
}

export async function getAttendanceForStudent(studentId: string): Promise<AttendanceRecord[]> {
  const q = query(collection(db, 'attendance_records'), where('studentIds', 'array-contains', studentId), orderBy('date', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as AttendanceRecord));
}

export async function updateAttendanceRecord(id: string, data: Partial<AttendanceRecord>) {
  await updateDoc(doc(db, 'attendance_records', id), data);
}

// ─── Certificates ─────────────────────────────────────────────────────────────

export interface Certificate {
  id?: string;
  studentId: string;
  studentName: string;
  /** Same value as `studentName`. */
  name?: string;
  courseId: string;
  courseTitle: string;
  /** Same value as `courseTitle`. */
  course?: string;
  /** Public verify path, `/verify/{id}`. */
  verifyUrl?: string;
  /** QR payload. Same string as `verifyUrl`. */
  qr?: string;
  /** Institution student number, when the server had one at issuance. */
  studentNumber?: string;
  moduleId?: string;
  moduleTitle?: string;
  issuedAt: Timestamp;
  issuedBy: string;
  issuedByName: string;
  kind?: 'module' | 'course';
  /** Named level. Never a year number. */
  level?: string;
  /** Final assessment percentage. */
  score?: number;
  status?: 'valid' | 'revoked';
  revokedAt?: Timestamp;
  /** Set when the holder asks for deletion. The verify page stays up. */
  revocationReason?: string;
  accent?: string;
  showPoweredBy?: boolean;
  logoUrl?: string;
  certificateFooter?: string;
}

export async function getCertificatesForStudent(studentId: string): Promise<Certificate[]> {
  const q = query(collection(db, 'certificates'), where('studentId', '==', studentId), orderBy('issuedAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Certificate));
}

export async function getCertificateByUUID(uuid: string): Promise<Certificate | null> {
  const snap = await getDoc(doc(db, 'certificates', uuid));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Certificate;
}

// ─── User Sessions (anti-password-sharing) ───────────────────────────────────

export interface UserSession {
  id?: string;
  userId: string;
  deviceInfo: string;
  lastSeen: Timestamp;
  createdAt: Timestamp;
}

export async function upsertUserSession(userId: string, deviceInfo: string): Promise<{ isNew: boolean; createdAtMs: number }> {
  const q = query(collection(db, 'user_sessions'), where('userId', '==', userId), where('deviceInfo', '==', deviceInfo));
  const snap = await getDocs(q);
  if (!snap.empty) {
    await updateDoc(snap.docs[0].ref, { lastSeen: serverTimestamp() });
    const created = snap.docs[0].data().createdAt as Timestamp | undefined;
    return { isNew: false, createdAtMs: created?.toMillis?.() ?? Date.now() };
  }
  const createdAtMs = Date.now();
  await addDoc(collection(db, 'user_sessions'), { userId, deviceInfo, lastSeen: serverTimestamp(), createdAt: serverTimestamp() });
  return { isNew: true, createdAtMs };
}

export async function deleteUserSession(sessionId: string): Promise<void> {
  await deleteDoc(doc(db, 'user_sessions', sessionId));
}

export async function deleteAllUserSessions(userId: string): Promise<void> {
  const sessions = await getUserSessions(userId);
  await Promise.all(sessions.map(session => session.id ? deleteDoc(doc(db, 'user_sessions', session.id)) : Promise.resolve()));
}

export async function getUserSessions(userId: string): Promise<UserSession[]> {
  const q = query(collection(db, 'user_sessions'), where('userId', '==', userId), orderBy('lastSeen', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as UserSession));
}

// ─── Parent Verification ──────────────────────────────────────────────────────

export interface ParentVerification {
  id?: string;
  parentId: string;
  parentName: string;
  parentEmail: string;
  studentEmail: string;
  studentId: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: Timestamp;
}

export async function createParentVerification(data: Omit<ParentVerification, 'id'>): Promise<string> {
  const ref = await addDoc(collection(db, 'parent_verifications'), { ...data, createdAt: serverTimestamp() });
  return ref.id;
}

export async function getPendingVerifications(): Promise<ParentVerification[]> {
  const q = query(collection(db, 'parent_verifications'), where('status', '==', 'pending'), orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as ParentVerification));
}

export async function updateVerificationStatus(id: string, status: 'approved' | 'rejected') {
  await updateDoc(doc(db, 'parent_verifications', id), { status });
}

/* ─── Phase 1: 2FA helpers ────────────────────────────────── */

export async function getAllCourses(): Promise<Course[]> {
  try {
    const snap = await getDocs(collection(db, 'courses'));
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as Course));
  } catch {
    return [];
  }
}

export async function getUserPhone(uid: string): Promise<string | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  const data = snap.data() as UserProfile;
  return data.phone ?? null;
}

/* ─── Phase 2: Marketplace CRUD ───────────────────────────── */
// (createCourse already defined at line 191 — reused for marketplace product creation)

export async function updateCourse(id: string, data: Partial<Course>): Promise<void> {
  const ref = doc(db, 'courses', id);
  const clean = omitUndefined(data);
  let before: Record<string, unknown> | null = null;
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) before = existing.data() as Record<string, unknown>;
  } catch {
    before = null;
  }
  if (clean.accessPolicy) {
    const policy = { ...clean.accessPolicy };
    delete policy.seatsUsed;
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const current = snap.exists()
        ? (snap.data().accessPolicy as AccessPolicy | undefined)?.seatsUsed
        : undefined;
      const accessPolicy = typeof current === 'number' ? { ...policy, seatsUsed: current } : policy;
      tx.update(ref, { ...clean, accessPolicy, updatedAt: serverTimestamp() });
    });
  } else {
    await updateDoc(ref, { ...clean, updatedAt: serverTimestamp() });
  }
  const after = { ...(before ?? {}), ...clean };
  const was = typeof before?.status === 'string' ? before.status : '';
  const next = typeof after.status === 'string' ? after.status : was;
  const allocation = ['targets', 'accessPolicy', 'allocatedInstitutionIds', 'audiences', 'publishScope'].some((key) => key in clean);
  reportContentChange({
    action: next === 'published' && was !== 'published' ? 'content.publish' : allocation ? 'allocation.edit' : 'content.edit',
    targetType: 'course',
    targetId: id,
    targetLabel: typeof after.title === 'string' ? after.title : id,
    before,
    after,
  });
}

/** Drop optional course fields so "derive this" can return to the default. */
export async function clearCourseFields(id: string, fields: readonly ('minTier' | 'priceType' | 'downloadsEnabled')[]): Promise<void> {
  const patch: Record<string, ReturnType<typeof deleteField>> = {};
  for (const field of fields) patch[field] = deleteField();
  await updateDoc(doc(db, 'courses', id), { ...patch, updatedAt: serverTimestamp() });
}

export async function deleteCourse(id: string): Promise<void> {
  await deleteDoc(doc(db, 'courses', id));
  reportContentChange({ action: 'content.delete', targetType: 'course', targetId: id });
}

export async function getPublicCourses(filters?: {
  type?: CourseType;
  category?: string;
  level?: string;
}): Promise<Course[]> {
  const constraints: any[] = [
    where('status', '==', 'published'),
    where('isPublic', '==', true),
  ];
  if (filters?.type) constraints.push(where('type', '==', filters.type));
  if (filters?.category) constraints.push(where('category', '==', filters.category));
  if (filters?.level) constraints.push(where('level', '==', filters.level));
  const q = query(collection(db, 'courses'), ...constraints);
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Course));
}

export async function getPublicCourseById(courseId: string): Promise<Course | null> {
  const snap = await getDoc(doc(db, 'courses', courseId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Course;
}

async function bumpCourseCounter(courseId: string, field: 'viewCount' | 'enrollmentCount' | 'completionCount', amount = 1): Promise<void> {
  try {
    await updateDoc(doc(db, 'courses', courseId), { [field]: increment(amount) });
  } catch (err) {
    console.warn(`[${field}] counter not updated`, err);
  }
}

export async function incrementEnrollment(courseId: string): Promise<void> {
  // increment() is atomic — the previous read-then-write lost enrolments when
  // two students enrolled at the same moment. Failures are swallowed on
  // purpose: a display counter must never block someone from enrolling.
  try {
    await updateDoc(doc(db, 'courses', courseId), { enrollmentCount: increment(1) });
  } catch (err) {
    console.warn('[incrementEnrollment] counter not updated', err);
  }
}

export async function recordProductView(courseId: string): Promise<void> {
  await bumpCourseCounter(courseId, 'viewCount');
}

export async function incrementCompletion(courseId: string): Promise<void> {
  await bumpCourseCounter(courseId, 'completionCount');
}

/** Records the price once for this buyer. A second call from the same person does not add again. */
export async function recordProductRevenue(courseId: string, userId: string, amount: number): Promise<void> {
  if (!(amount > 0)) return;
  const purchaseRef = doc(db, 'courses', courseId, 'purchases', userId);
  const courseRef = doc(db, 'courses', courseId);
  try {
    await runTransaction(db, async (tx) => {
      const existing = await tx.get(purchaseRef);
      if (existing.exists()) return;
      tx.set(purchaseRef, { userId, amount, createdAt: serverTimestamp() });
      tx.update(courseRef, { revenueTotal: increment(amount) });
    });
  } catch (err) {
    console.warn('[revenueTotal] counter not updated', err);
  }
}

export interface AccessGrant {
  id: string;
  active: boolean;
  kind: 'user' | 'coupon';
}

export async function saveAccessGrants(courseId: string, rows: { id: string; active: boolean }[]): Promise<void> {
  const batch = writeBatch(db);
  for (const row of rows) {
    batch.set(doc(db, 'courses', courseId, 'grants', row.id), {
      active: row.active,
      kind: 'user',
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
  reportContentChange({
    action: 'allocation.edit',
    targetType: 'course',
    targetId: courseId,
    after: { grants: rows.map((row) => row.id) },
  });
}

export interface AccessAuditEntry {
  id: string;
  actorId: string;
  action: string;
  detail: string;
}

export async function writeAccessAudit(courseId: string, entry: { actorId: string; action: string; detail: string }): Promise<void> {
  await addDoc(collection(db, 'courses', courseId, 'access_audit'), {
    ...entry,
    at: serverTimestamp(),
  });
}

export async function listAccessAudit(courseId: string): Promise<AccessAuditEntry[]> {
  const snap = await getDocs(query(collection(db, 'courses', courseId, 'access_audit'), limit(20)));
  return snap.docs.map(item => ({ id: item.id, ...(item.data() as Omit<AccessAuditEntry, 'id'>) }));
}

export async function getTeachers(): Promise<{ id: string; data: UserProfile }[]> {
  try {
    const q = query(collection(db, 'users'), where('role', '==', 'teacher'));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, data: d.data() as UserProfile }));
  } catch {
    return [];
  }
}

/* ─── Phase 3: AI Studio — saved generations ──────────────── */

export interface AiGeneration {
  id: string;
  userId: string;
  type: string;
  prompt: string;
  result: string;
  subject?: string;
  level?: string;
  createdAt?: Timestamp;
}

export async function saveAiGeneration(
  userId: string,
  data: Omit<AiGeneration, 'id' | 'userId' | 'createdAt'>
): Promise<string> {
  const ref = await addDoc(collection(db, 'users', userId, 'ai_generations'), {
    ...data,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function getAiGenerations(userId: string): Promise<AiGeneration[]> {
  try {
    const q = query(
      collection(db, 'users', userId, 'ai_generations'),
      orderBy('createdAt', 'desc')
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, userId, ...d.data() } as AiGeneration));
  } catch {
    return [];
  }
}

export async function deleteAiGeneration(userId: string, id: string): Promise<void> {
  await deleteDoc(doc(db, 'users', userId, 'ai_generations', id));
}

/* ─── AI Teacher notifications ───────────────────────────── */

export async function subscribeTeacherNotification(teacherId: string, email: string): Promise<void> {
  const ref = collection(db, 'teacher_notifications', teacherId, 'emails');
  await addDoc(ref, { email, teacherId, createdAt: serverTimestamp() });
}

/* ─── Course approval flow ───────────────────────────────── */

export async function getPendingCourses(): Promise<Course[]> {
  try {
    const q = query(collection(db, 'courses'), where('status', '==', 'pending_approval'));
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as Course));
  } catch {
    return [];
  }
}

export async function approveCourse(id: string): Promise<void> {
  await updateDoc(doc(db, 'courses', id), {
    status: 'published',
    isPublic: true,
    updatedAt: serverTimestamp(),
  });
  reportContentChange({
    action: 'content.publish',
    targetType: 'course',
    targetId: id,
    before: { status: 'pending_approval' },
    after: { status: 'published', isPublic: true },
  });
}

export async function rejectCourse(id: string): Promise<void> {
  await updateDoc(doc(db, 'courses', id), {
    status: 'draft',
    isPublic: false,
    updatedAt: serverTimestamp(),
  });
  reportContentChange({
    action: 'content.edit',
    targetType: 'course',
    targetId: id,
    before: { status: 'pending_approval' },
    after: { status: 'draft', isPublic: false },
  });
}

/** Writes the existing course access log and the admin audit log for a review decision. */
export async function recordMarketplaceReview(
  courseId: string,
  entry: { actorId: string; actorEmail: string; action: 'approve' | 'reject'; title: string },
): Promise<void> {
  const approved = entry.action === 'approve';
  await writeAccessAudit(courseId, {
    actorId: entry.actorId,
    action: entry.action,
    detail: approved
      ? `Approved marketplace listing for ${entry.title}`
      : `Rejected marketplace listing for ${entry.title}`,
  });
  await addDoc(collection(db, 'admin_audit'), {
    actorId: entry.actorId,
    actorEmail: entry.actorEmail,
    action: `course.${entry.action}`,
    targetId: courseId,
    at: Date.now(),
    before: { status: 'pending_approval' },
    after: approved ? { status: 'published', isPublic: true } : { status: 'draft', isPublic: false },
  });
  reportContentChange({
    action: approved ? 'content.publish' : 'content.edit',
    targetType: 'course',
    targetId: courseId,
    targetLabel: entry.title,
    before: { status: 'pending_approval' },
    after: approved ? { status: 'published', isPublic: true } : { status: 'draft', isPublic: false },
  });
}
