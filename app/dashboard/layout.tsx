'use client';

import { useAuthSTORE } from '@/hooks/use-auth';
import { ActiveTimeTracker } from '@/components/activity/active-time-tracker';
import { useRouter, usePathname } from 'next/navigation';
import { signOut } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Loader2, Home, BookOpen, Clock, Activity, MessageSquare,
  ClipboardList, Presentation, Shield, BarChart, Settings, FileText, KeyRound, ChevronsUpDown, Target,
  CheckCircle, Video, Calendar, Megaphone, Library, HelpCircle,
  CreditCard, FileBarChart, AlertTriangle, ListTodo, PenSquare,
  GraduationCap, Users, Star, Award, ClipboardCheck, UserCircle, ShieldCheck, X, Phone, Siren,
  Sparkles, Store, Layers, Mail, UserCog, BookMarked, Compass, Camera, Newspaper, Route,
  Wallet, Gift, Landmark, Plug, PieChart, Search, Briefcase, IdCard, Tag, StickyNote, ChevronDown, PanelLeft, Asterisk,
} from 'lucide-react';
import { ToolShell } from '@/components/studio/tool-shell';
import { isAiToolPath, ownsStudioShell } from '@/lib/studio/tool-inventory';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { NotificationsBell } from '@/components/notifications-bell';
import { TaskBell } from '@/components/admin/action-centre/task-bell';
import { DashboardSearch } from '@/components/dashboard-search';
import { LanguageSwitcher } from '@/components/language-switcher';
import { SparksChip } from '@/components/sparks-chip';
import { upsertUserSession, accountStatusOf, clearUserFields, updateUser } from '@/lib/db';
import { authedFetch } from '@/lib/api-client';
import { deletionClosed, formatDeletionDate, sessionRevoked } from '@/lib/account-settings';
import { AccountMenu } from '@/components/account/account-menu';
import { Breadcrumbs } from '@/components/shell/breadcrumbs';
import { MobileNav } from '@/components/shell/mobile-nav';
import { CommandPalette } from '@/components/dashboard/command-palette';
import type { DashRole } from '@/lib/dashboard/home';
import { useAccountMode } from '@/hooks/use-account-mode';
import { homeForMode, learnerSpaceRoles, modeRedirect, MODE_NAMES, type AccountMode } from '@/lib/account-modes';
import { ACCESS_DENIED_MESSAGE, decideDashboardAccess } from '@/lib/dashboard-access';
import { can, loginBlocked, resolveStaffRole } from '@/lib/admin-console';
import { reportActivity } from '@/lib/audit/report';
import { adminMfaPending } from '@/lib/admin-mfa-pending';
import { AdminViewAsBanner, clearViewAs, useAdminIdle, useViewAs } from '@/components/admin-session';
import { isSuperAdmin, ROLE_LABELS } from '@/lib/roles';
import { AllStaffBanner } from '@/components/alerts/all-staff';
import { OfflineBanner } from '@/components/offline-banner';
import { PipGuide } from '@/components/pip-guide';
import { RoleChecklist } from '@/components/role-checklist';
import { WelcomeResume } from '@/components/onboarding/welcome-session';
import { sidebarLabel } from '@/lib/dashboard-nav-label';
import type { TourRole } from '@/lib/tour-steps';
import { hasCmsAddon } from '@/lib/entitlements';
import { SIGNUP_SCHOOL } from '@/lib/institutions/signup-copy';
import { isFeatureEnabled, type FeatureFlag } from '@/lib/feature-flags';
import { useFeatureFlags } from '@/hooks/use-feature-flags';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { PoketWordmark, PoketMark } from '@/components/poket-wordmark';
import { AcademySession } from '@/components/academy-session';

type Role = 'student' | 'teacher' | 'parent' | 'admin' | 'institution_admin' | 'partner_merchant';

interface NavEntry { href: string; icon: React.ElementType; labelKey: string; label?: string; flag?: FeatureFlag; superOnly?: boolean; contentOnly?: boolean }
interface NavGroup { sectionKey?: string; sectionLabel?: string; items: NavEntry[] }

const NAV: Record<Role, NavGroup[]> = {
  student: [
    { items: [
      { href: '/dashboard/student', icon: Home, labelKey: 'nav.dashboard' },
      { href: '/dashboard/student/perks', icon: Tag, labelKey: 'nav.perks', label: 'Perks' },
      { href: '/dashboard/notes', icon: StickyNote, labelKey: 'nav.notes', label: 'Notes' },
      { href: '/dashboard/student/learning', icon: GraduationCap, labelKey: 'nav.myLearning' },
      { href: '/courses', icon: Store, labelKey: 'nav.marketplace' },
      { href: '/reads', icon: BookMarked, labelKey: 'nav.books' },
      { href: '/dashboard/student/courses', icon: BookOpen, labelKey: 'nav.myCourses' },
      { href: '/dashboard/student/live', icon: Video, labelKey: 'nav.liveClasses' },
      { href: '/dashboard/messages', icon: MessageSquare, labelKey: 'nav.messages' },
      { href: '/dashboard/student/achievements', icon: CheckCircle, labelKey: 'nav.achievements' },
    ]},
    { sectionKey: 'nav.section.academics', sectionLabel: 'Progress', items: [
      { href: '/dashboard/student/assignments', icon: ClipboardList, labelKey: 'nav.assignments' },
      { href: '/dashboard/student/exams', icon: PenSquare, labelKey: 'nav.exams' },
      { href: '/dashboard/student/transcript', icon: GraduationCap, labelKey: 'nav.transcript' },
      { href: '/dashboard/student/attendance', icon: ClipboardCheck, labelKey: 'nav.attendance' },
      { href: '/dashboard/student/timetable', icon: Calendar, labelKey: 'nav.timetabler', label: 'ET AI Timetabler' },
      { href: '/dashboard/student/certificates', icon: Award, labelKey: 'nav.certificates' },
      { href: '/dashboard/student/tasks', icon: ListTodo, labelKey: 'nav.tasks', label: 'Tasks' },
      { href: '/dashboard/student/goals', icon: ListTodo, labelKey: 'nav.dailyGoals' },
      { href: '/dashboard/student/analytics', icon: Activity, labelKey: 'nav.insights' },
      { href: '/dashboard/student/progress', icon: Activity, labelKey: 'nav.myProgress', label: 'My progress' },
      { href: '/dashboard/behaviour', icon: Star, labelKey: 'nav.behaviour' },
      { href: '/dashboard/student/integrity', icon: Shield, labelKey: 'nav.integrity' },
      { href: '/dashboard/reports', icon: FileBarChart, labelKey: 'nav.reports' },
    ]},
    { sectionKey: 'nav.section.finance', sectionLabel: 'Payments', items: [
      { href: '/dashboard/student/billing', icon: CreditCard, labelKey: 'nav.billing' },
      { href: '/dashboard/student/academy', icon: GraduationCap, labelKey: 'nav.myAcademy', label: 'My academy' },
      { href: '/dashboard/student/network', icon: Users, labelKey: 'nav.classNetwork', label: 'Class network' },
      { href: '/dashboard/student/yearbook', icon: BookOpen, labelKey: 'nav.yearbook', label: 'Yearbook' },
      { href: '/dashboard/student/career', icon: Award, labelKey: 'nav.career', label: 'Career' },
      { href: '/dashboard/wallet', icon: Wallet, labelKey: 'nav.wallet' },
      { href: '/dashboard/referrals', icon: Gift, labelKey: 'nav.referrals' },
    ]},
    { sectionKey: 'nav.section.groups', sectionLabel: 'Groups', items: [
      { href: '/dashboard/community', icon: Compass, labelKey: 'nav.community', flag: 'community' },
      { href: '/dashboard/network', icon: Users, labelKey: 'nav.network', label: 'Network' },
      { href: '/dashboard/tutors', icon: Users, labelKey: 'nav.tutors', flag: 'tutorMarketplace' },
      { href: '/dashboard/exam-centre', icon: PenSquare, labelKey: 'nav.examCentre', flag: 'examCentre' },
      { href: '/dashboard/store', icon: Library, labelKey: 'nav.creatorStore', label: 'Creator Store', flag: 'creatorStore' },
    ]},
    { sectionKey: 'nav.section.school', sectionLabel: 'School', items: [
      { href: '/dashboard/announcements', icon: Megaphone, labelKey: 'nav.announcements' },
      { href: '/dashboard/calendar', icon: Calendar, labelKey: 'nav.calendarTerms', label: 'Calendar & terms' },
      { href: '/dashboard/resources', icon: Library, labelKey: 'nav.resources' },
      { href: '/dashboard/helpdesk', icon: HelpCircle, labelKey: 'nav.helpdesk' },
    ]},
    { sectionKey: 'nav.section.account', sectionLabel: 'Settings', items: [
      { href: '/dashboard/card', icon: IdCard, labelKey: 'nav.memberCard', label: 'Member card' },
      { href: '/dashboard/profile', icon: UserCircle, labelKey: 'nav.myProfile' },
    ]},
  ],
  teacher: [
    { items: [
      { href: '/dashboard/teacher', icon: Home, labelKey: 'nav.overview' },
      { href: '/dashboard/teacher/classes', icon: GraduationCap, labelKey: 'nav.myClasses' },
      { href: '/dashboard/teacher/timetable', icon: Calendar, labelKey: 'nav.timetabler', label: 'ET AI Timetabler' },
      { href: '/dashboard/institution/timetable', icon: Calendar, labelKey: 'nav.schoolTimetable', label: 'School timetable' },
      { href: '/dashboard/teacher/courses', icon: Presentation, labelKey: 'nav.coursesProducts' },
      { href: '/courses', icon: Store, labelKey: 'nav.marketplace' },
      { href: '/reads', icon: BookMarked, labelKey: 'nav.books' },
      { href: '/dashboard/teacher/earnings', icon: CreditCard, labelKey: 'nav.earnings' },
      { href: '/dashboard/wallet', icon: Wallet, labelKey: 'nav.wallet' },
      { href: '/dashboard/referrals', icon: Gift, labelKey: 'nav.referrals' },
      { href: '/dashboard/messages', icon: MessageSquare, labelKey: 'nav.messages' },
      { href: '/dashboard/teacher/hotline', icon: Phone, labelKey: 'nav.safeLine', label: 'Poket SafeLine' },
      { href: '/dashboard/teacher/analytics', icon: Activity, labelKey: 'nav.analytics' },
      { href: '/dashboard/teacher/insights', icon: BarChart, labelKey: 'nav.insights' },
      { href: '/dashboard/teacher/progress', icon: AlertTriangle, labelKey: 'nav.classRisk', label: 'Class risk' },
      { href: '/dashboard/teacher/goals', icon: Target, labelKey: 'nav.goals' },
      { href: '/dashboard/teacher/references', icon: Award, labelKey: 'nav.references', label: 'References' },
    ]},
    { sectionKey: 'nav.section.academics', sectionLabel: 'Learning', items: [
      { href: '/dashboard/teacher/gradebook', icon: ClipboardList, labelKey: 'nav.gradebook' },
      { href: '/dashboard/teacher/assignments', icon: FileText, labelKey: 'nav.assignments' },
      { href: '/dashboard/teacher/exams', icon: PenSquare, labelKey: 'nav.examBuilder' },
      { href: '/dashboard/teacher/report-cards', icon: FileBarChart, labelKey: 'nav.reportCards' },
      { href: '/dashboard/teacher/report-studio', icon: FileText, labelKey: 'nav.reportStudio' },
      { href: '/dashboard/teacher/attendance', icon: ClipboardCheck, labelKey: 'nav.attendance' },
      { href: '/dashboard/teacher/live', icon: Video, labelKey: 'nav.liveClasses' },
      { href: '/dashboard/teacher/integrity', icon: AlertTriangle, labelKey: 'nav.integrity' },
      { href: '/dashboard/teacher/integrity/cases', icon: Shield, labelKey: 'nav.integrityCases' },
      { href: '/dashboard/reports', icon: FileBarChart, labelKey: 'nav.reports' },
      { href: '/dashboard/behaviour', icon: Star, labelKey: 'nav.behaviour' },
      { href: '/dashboard/teacher/behaviour', icon: Star, labelKey: 'nav.merits' },
    ]},
    // Billing and Helpdesk are institution-admin responsibilities, not teachers'.
    { sectionKey: 'nav.section.groups', sectionLabel: 'Groups', items: [
      { href: '/dashboard/community', icon: Compass, labelKey: 'nav.community', flag: 'community' },
      { href: '/dashboard/network', icon: Users, labelKey: 'nav.network', label: 'Network' },
      { href: '/dashboard/tutors', icon: Users, labelKey: 'nav.tutors', flag: 'tutorMarketplace' },
      { href: '/dashboard/exam-centre', icon: PenSquare, labelKey: 'nav.examCentre', flag: 'examCentre' },
      { href: '/dashboard/store', icon: Library, labelKey: 'nav.creatorStore', label: 'Creator Store', flag: 'creatorStore' },
    ]},
    { sectionKey: 'nav.section.school', sectionLabel: 'School', items: [
      { href: '/dashboard/announcements', icon: Megaphone, labelKey: 'nav.announcements' },
      { href: '/dashboard/calendar', icon: Calendar, labelKey: 'nav.calendarTerms', label: 'Calendar & terms' },
      { href: '/dashboard/resources', icon: Library, labelKey: 'nav.resources' },
    ]},
    { sectionKey: 'nav.section.account', sectionLabel: 'Settings', items: [
      { href: '/dashboard/card', icon: IdCard, labelKey: 'nav.memberCard', label: 'Member card' },
      { href: '/dashboard/profile', icon: UserCircle, labelKey: 'nav.myProfile' },
    ]},
  ],
  parent: [
    { items: [
      { href: '/dashboard/parent', icon: Home, labelKey: 'nav.childProgress' },
      { href: '/dashboard/parent#certificates', icon: Award, labelKey: 'nav.certificates' },
      { href: '/dashboard/messages', icon: MessageSquare, labelKey: 'nav.messages' },
      { href: '/courses', icon: Store, labelKey: 'nav.marketplace' },
      { href: '/reads', icon: BookMarked, labelKey: 'nav.books' },
      { href: '/dashboard/parent/hotline', icon: Phone, labelKey: 'nav.safeLine', label: 'Poket SafeLine' },
      { href: '/dashboard/parent/communications', icon: Mail, labelKey: 'nav.mailbox' },
      { href: '/dashboard/parent/duedates', icon: Clock, labelKey: 'nav.dueDates' },
      { href: '/dashboard/parent/timetable', icon: Calendar, labelKey: 'nav.timetabler', label: 'ET AI Timetabler' },
      { href: '/dashboard/wallet', icon: Wallet, labelKey: 'nav.wallet' },
      { href: '/dashboard/referrals', icon: Gift, labelKey: 'nav.referrals' },
      { href: '/dashboard/parent/goals', icon: Target, labelKey: 'nav.goals' },
      { href: '/dashboard/parent/analytics', icon: Activity, labelKey: 'nav.insights' },
      { href: '/dashboard/parent/progress', icon: Activity, labelKey: 'nav.childDetail', label: 'Learning progress' },
      { href: '/dashboard/behaviour', icon: Star, labelKey: 'nav.behaviour' },
      { href: '/dashboard/parent/integrity', icon: Shield, labelKey: 'nav.integrity' },
      { href: '/dashboard/parent/reports', icon: FileBarChart, labelKey: 'nav.reportCards' },
      { href: '/dashboard/reports', icon: FileBarChart, labelKey: 'nav.reports' },
    ]},
    { sectionKey: 'nav.section.family', sectionLabel: 'Safety', items: [
      { href: '/dashboard/parent/controls', icon: Shield, labelKey: 'nav.controls', flag: 'community' },
    ]},
    { sectionKey: 'nav.section.school', sectionLabel: 'School', items: [
      { href: '/dashboard/announcements', icon: Megaphone, labelKey: 'nav.announcements' },
      { href: '/dashboard/calendar', icon: Calendar, labelKey: 'nav.calendarTerms', label: 'Calendar & terms' },
      { href: '/dashboard/helpdesk', icon: HelpCircle, labelKey: 'nav.helpdesk' },
    ]},
    { sectionKey: 'nav.section.account', sectionLabel: 'Settings', items: [
      { href: '/dashboard/card', icon: IdCard, labelKey: 'nav.memberCard', label: 'Member card' },
      { href: '/dashboard/profile', icon: UserCircle, labelKey: 'nav.myProfile' },
    ]},
  ],
  admin: [
    { items: [
      { href: '/dashboard/admin', icon: BarChart, labelKey: 'nav.analytics' },
      { href: '/dashboard/admin/books', icon: BookOpen, labelKey: 'nav.aiBookCreator', label: 'AI Book Creator' },
      { href: '/dashboard/admin/store/import', icon: Library, labelKey: 'nav.storeImport', label: 'Store import', contentOnly: true },
      { href: '/dashboard/admin/queues', icon: ClipboardList, labelKey: 'nav.queues', label: 'Queues' },
      { href: '/dashboard/admin/tasks', icon: ListTodo, labelKey: 'nav.actionCentre', label: 'Action Centre' },
      { href: '/dashboard/admin/platform', icon: Settings, labelKey: 'nav.platformTools', label: 'Platform tools' },
      { href: '/dashboard/admin/pulse', icon: Activity, labelKey: 'nav.pulse', label: 'Pulse' },
      { href: '/dashboard/admin/safety-desk', icon: Shield, labelKey: 'nav.safetyDesk', label: 'Safety Desk' },
      { href: '/dashboard/admin/blog', icon: Newspaper, labelKey: 'nav.blog', label: 'Blog', superOnly: true },
      { href: '/dashboard/admin/pathways', icon: Route, labelKey: 'nav.pathways', label: 'Pathways' },
      { href: '/dashboard/admin/courses', icon: Presentation, labelKey: 'nav.allCourses' },
      { href: '/dashboard/admin/placement', icon: Layers, labelKey: 'nav.placement', label: 'Course placement', superOnly: true },
      { href: '/dashboard/admin/help', icon: HelpCircle, labelKey: 'nav.helpArticles', label: 'Admin help' },
    ]},
    { sectionKey: 'nav.section.curriculum', sectionLabel: 'Curriculum', items: [
      { href: '/dashboard/admin/curriculum', icon: Layers, labelKey: 'nav.curriculumCms' },
      { href: '/dashboard/admin/exam-packs', icon: BookMarked, labelKey: 'nav.examPacks', label: 'Exam pack desk' },
    ]},
    { items: [
      { href: '/dashboard/admin/planner', icon: Target, labelKey: 'nav.studyPlanner', label: 'Study planner', superOnly: true },
      { href: '/dashboard/admin/timetable', icon: Calendar, labelKey: 'nav.timetabler', label: 'ET AI Timetabler' },
      { href: '/dashboard/admin/signatures', icon: ShieldCheck, labelKey: 'nav.copyrightSignatures', label: 'Copyright signatures', superOnly: true },
      { href: '/courses', icon: Store, labelKey: 'nav.marketplace' },
      { href: '/reads', icon: BookMarked, labelKey: 'nav.books' },
      { href: '/dashboard/admin/users', icon: UserCog, labelKey: 'nav.usersSparks' },
      { href: '/dashboard/admin/institutions', icon: Users, labelKey: 'nav.institutions' },
      { href: '/dashboard/admin/schools', icon: GraduationCap, labelKey: 'nav.schoolLeads', label: 'School leads', superOnly: true },
      { href: '/dashboard/admin/automation', icon: Sparkles, labelKey: 'nav.automation', label: 'Automation', superOnly: true },
      { href: '/dashboard/admin/access', icon: Shield, labelKey: 'nav.accessConfig' },
      { href: '/dashboard/admin/allocations', icon: KeyRound, labelKey: 'nav.allocations' },
      { href: '/dashboard/messages', icon: MessageSquare, labelKey: 'nav.messages' },
      { href: '/dashboard/admin/settings', icon: Settings, labelKey: 'nav.systemSettings' },
      { href: '/dashboard/admin/verifications', icon: ShieldCheck, labelKey: 'nav.verifications' },
      { href: '/dashboard/admin/partners', icon: Tag, labelKey: 'nav.partnerPerks', label: 'Partner perks' },
      { href: '/dashboard/admin/activity', icon: ClipboardList, labelKey: 'nav.activityLog', label: 'Activity log', superOnly: true },
      { href: '/dashboard/admin/insights', icon: Activity, labelKey: 'nav.insights', label: 'Insights' },
      { href: '/dashboard/admin/certificates', icon: Award, labelKey: 'nav.certificates', label: 'Certificates' },
      { href: '/dashboard/admin/badges', icon: Award, labelKey: 'nav.badges', label: 'Badges', superOnly: true },
      { href: '/dashboard/reports', icon: FileBarChart, labelKey: 'nav.reports' },
      { href: '/dashboard/admin/hotline', icon: Phone, labelKey: 'nav.safeLine', label: 'Poket SafeLine' },
      { href: '/dashboard/admin/emergency', icon: Siren, labelKey: 'nav.emergencyAlerts', label: 'Emergency alerts' },
      { href: '/dashboard/admin/moderation', icon: Shield, labelKey: 'nav.moderation', flag: 'community' },
      { href: '/dashboard/community', icon: Compass, labelKey: 'nav.community', flag: 'community' },
      { href: '/dashboard/network', icon: Users, labelKey: 'nav.network', label: 'Network' },
      { href: '/dashboard/tutors', icon: Users, labelKey: 'nav.tutors', flag: 'tutorMarketplace' },
      { href: '/dashboard/store', icon: Library, labelKey: 'nav.creatorStore', flag: 'creatorStore' },
    ]},
    { sectionKey: 'nav.section.money', sectionLabel: 'Money', items: [
      { href: '/dashboard/admin/payments', icon: Landmark, labelKey: 'nav.payments', superOnly: true },
      { href: '/dashboard/admin/integrations', icon: Plug, labelKey: 'nav.integrations', superOnly: true },
      { href: '/dashboard/admin/finance', icon: PieChart, labelKey: 'nav.finance', superOnly: true },
      { href: '/dashboard/wallet', icon: Wallet, labelKey: 'nav.wallet' },
      { href: '/dashboard/referrals', icon: Gift, labelKey: 'nav.referrals' },
    ]},
    { sectionKey: 'nav.section.platform', sectionLabel: 'Platform', items: [
      { href: '/dashboard/announcements', icon: Megaphone, labelKey: 'nav.announcements' },
      { href: '/dashboard/calendar', icon: Calendar, labelKey: 'nav.calendarTerms', label: 'Calendar & terms' },
      { href: '/dashboard/resources', icon: Library, labelKey: 'nav.resources' },
      { href: '/dashboard/teacher/billing', icon: CreditCard, labelKey: 'nav.billing' },
      { href: '/dashboard/helpdesk', icon: HelpCircle, labelKey: 'nav.helpdesk' },
    ]},
    { sectionKey: 'nav.section.account', sectionLabel: 'Settings', items: [
      { href: '/dashboard/card', icon: IdCard, labelKey: 'nav.memberCard', label: 'Member card' },
      { href: '/dashboard/profile', icon: UserCircle, labelKey: 'nav.myProfile' },
    ]},
  ],
  institution_admin: [
    { items: [
      { href: '/dashboard/institution', icon: GraduationCap, labelKey: 'nav.myClasses' },
      { href: '/dashboard/institution/timetable', icon: Calendar, labelKey: 'nav.timetabler', label: 'ET AI Timetabler' },
      { href: '/dashboard/institution/insights', icon: PieChart, labelKey: 'nav.insights', label: 'Insights' },
      { href: '/dashboard/institution/approvals', icon: ShieldCheck, labelKey: 'nav.approvals', label: 'Approvals' },
      { href: '/dashboard/institution/join', icon: Users, labelKey: 'nav.join', label: 'Join settings' },
      { href: '/dashboard/institution/alumni', icon: Award, labelKey: 'nav.alumni', label: 'Alumni' },
      { href: '/dashboard/institution/career', icon: Briefcase, labelKey: 'nav.careerDesk', label: 'Career desk' },
      { href: '/dashboard/institution/verify', icon: Camera, labelKey: 'nav.verifyStudent', label: 'Verify student' },
      { href: '/dashboard/institution/publishing', icon: Library, labelKey: 'nav.library', label: 'Course library' },
      { href: '/dashboard/institution/sparks', icon: Sparkles, labelKey: 'nav.sparks', label: 'Sparks pool' },
      { href: '/dashboard/institution/billing', icon: CreditCard, labelKey: 'nav.billing', label: 'Billing' },
      { href: '/dashboard/institution/usage', icon: PieChart, labelKey: 'nav.usage', label: 'Usage' },
      { href: '/dashboard/institution/onboarding', icon: ClipboardList, labelKey: 'nav.onboarding', label: 'Onboarding' },
      { href: '/dashboard/admin/institutions', icon: Users, labelKey: 'nav.institutions' },
      { href: '/courses', icon: Store, labelKey: 'nav.marketplace' },
      { href: '/reads', icon: BookMarked, labelKey: 'nav.books' },
      { href: '/dashboard/messages', icon: MessageSquare, labelKey: 'nav.messages' },
      { href: '/dashboard/reports', icon: FileBarChart, labelKey: 'nav.reports' },
      { href: '/dashboard/behaviour', icon: Star, labelKey: 'nav.behaviour' },
      { href: '/dashboard/institution/templates', icon: FileText, labelKey: 'nav.reportStudio' },
      { href: '/dashboard/institution/activity', icon: Activity, labelKey: 'nav.activityLog', label: 'Activity log' },
      { href: '/dashboard/institution/progress', icon: AlertTriangle, labelKey: 'nav.atRisk', label: 'At-risk learners' },
      { href: '/dashboard/institution/goals', icon: Target, labelKey: 'nav.goalAdherence', label: 'Goal adherence' },
      { href: '/dashboard/institution/certificates', icon: Award, labelKey: 'nav.certificates', label: 'Certificates' },
      { href: '/dashboard/institution/hotline', icon: Phone, labelKey: 'nav.safeLine', label: 'Poket SafeLine' },
      { href: '/dashboard/institution/emergency', icon: Siren, labelKey: 'nav.emergencyAlerts', label: 'Emergency alerts' },
    ]},
    { sectionKey: 'nav.section.school', sectionLabel: 'School', items: [
      { href: '/dashboard/announcements', icon: Megaphone, labelKey: 'nav.announcements' },
      { href: '/dashboard/calendar', icon: Calendar, labelKey: 'nav.calendarTerms', label: 'Calendar & terms' },
    ]},
    { sectionKey: 'nav.section.account', sectionLabel: 'Settings', items: [
      { href: '/dashboard/card', icon: IdCard, labelKey: 'nav.memberCard', label: 'Member card' },
      { href: '/dashboard/profile', icon: UserCircle, labelKey: 'nav.myProfile' },
    ]},
  ],
  partner_merchant: [
    { items: [
      { href: '/dashboard/partner', icon: Tag, labelKey: 'nav.partner', label: 'Partner portal' },
      { href: '/partner', icon: Store, labelKey: 'nav.onboarding', label: 'Onboarding' },
    ]},
    { sectionKey: 'nav.section.account', sectionLabel: 'Settings', items: [
      { href: '/dashboard/card', icon: IdCard, labelKey: 'nav.memberCard', label: 'Member card' },
      { href: '/dashboard/profile', icon: UserCircle, labelKey: 'nav.myProfile' },
    ]},
  ],
};

function isNavActive(href: string, pathname: string): boolean {
  const roots = ['/dashboard/student', '/dashboard/teacher', '/dashboard/parent', '/dashboard/admin', '/dashboard/institution'];
  if (roots.includes(href)) return pathname === href;
  return pathname === href || pathname.startsWith(href + '/');
}

const NavItem = ({ entry, pathname, onClick, router, compact }: {
  entry: NavEntry; pathname: string; onClick: () => void; router: ReturnType<typeof useRouter>; compact: boolean;
}) => {
  const { t, i18n } = useTranslation();
  const active = isNavActive(entry.href, pathname);
  const Icon = entry.icon;
  const language = i18n.resolvedLanguage ?? i18n.language;
  const label = sidebarLabel(entry, language, t);

  return (
    <button
      type="button"
      onClick={() => { onClick(); router.push(entry.href); }}
      aria-current={active ? 'page' : undefined}
      title={compact ? label : undefined}
      data-nav-item
      className={`relative flex h-8 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-start text-[13px] transition-colors ${
        compact ? 'justify-center px-0' : ''
      } ${
        active
          ? 'bg-card font-medium text-foreground shadow-[0_0_0_1px_var(--border),0_1px_2px_rgba(21,23,27,0.04)]'
          : 'text-muted-foreground hover:bg-[var(--g-100)] hover:text-foreground'
      }`}
    >
      {active && !compact ? (
        <span data-nav-marker aria-hidden className="absolute inset-y-2 start-0 w-0.5 rounded-full bg-primary" />
      ) : null}
      <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-foreground' : ''}`} strokeWidth={1.75} />
      {compact ? <span className="sr-only">{label}</span> : <span className="truncate">{label}</span>}
    </button>
  );
};

const NAV_FOLD_KEY = 'poket-nav-folded';

function readFolded(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(NAV_FOLD_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed as Record<string, boolean> : {};
  } catch {
    return {};
  }
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { t, i18n } = useTranslation();
  const flags = useFeatureFlags();
  const { user, profile, loading, fetchProfile } = useAuthSTORE();
  const account = useAccountMode();
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  useEffect(() => {
    if (window.matchMedia('(max-width: 1023px)').matches) setSidebarOpen(false);
  }, []);
  const [newDevice, setNewDevice] = useState(false);
  const [mfaCheckedUid, setMfaCheckedUid] = useState<string | null>(null);
  const [mfaHold, setMfaHold] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  useEffect(() => { setFolded(readFolded()); }, []);
  const toggleFold = (key: string) => {
    setFolded(current => {
      const next = { ...current, [key]: !current[key] };
      try { window.localStorage.setItem(NAV_FOLD_KEY, JSON.stringify(next)); } catch { /* private mode */ }
      return next;
    });
  };

  const handleNavClick = () => {
    if (window.innerWidth < 1024) setSidebarOpen(false);
  };

  useEffect(() => {
    if (!searchOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSearchOpen(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [searchOpen]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    user.getIdToken().then(async (token) => {
      if (cancelled) return;
      await fetch('/api/auth/session', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [user]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('notice') !== '403') {
      setAccessDenied(false);
      return;
    }
    setAccessDenied(true);
    params.delete('notice');
    const query = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
  }, [pathname]);

  useEffect(() => {
    if (loading || !profile) return;
    const next = decideDashboardAccess(pathname, profile, account.mode);
    if (!next.allowed) router.replace(next.redirectTo);
  }, [loading, profile, pathname, account.mode, router]);

  useEffect(() => {
    if (loading) return;
    const uid = user?.uid ?? '';
    const hold = uid ? adminMfaPending(uid) : false;
    setMfaHold(hold);
    setMfaCheckedUid(uid);
    if (hold) router.replace('/admin/login');
  }, [user, loading, router]);

  useEffect(() => {
    if (!user || !profile || !deletionClosed(profile.deletionRequest, Date.now())) return;
    void authedFetch('/api/alumni', { method: 'POST', body: JSON.stringify({ action: 'honour-deletion' }) }).catch(() => undefined);
  }, [user, profile]);

  useEffect(() => {
    if (loading || user) return;
    // Closing a preview tab can make Firebase report a signed-out user for a
    // moment. Wait, then redirect only if the session is still gone.
    const timer = window.setTimeout(() => {
      if (!useAuthSTORE.getState().user) {
        router.replace(pathname.startsWith('/dashboard/admin') ? '/admin/login' : '/login?next=' + encodeURIComponent(pathname + window.location.search));
      }
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [user, loading, router, pathname]);

  const staffRole = resolveStaffRole(profile ? {
    id: user?.uid,
    email: profile.email,
    role: profile.role,
    adminRole: profile.adminRole,
  } : null);
  useAdminIdle(Boolean(staffRole));
  const viewAs = useViewAs();

  useEffect(() => {
    if (!user || adminMfaPending(user.uid)) return;
    const deviceInfo = `${navigator.userAgent.slice(0, 80)}|${screen.width}x${screen.height}`;
    upsertUserSession(user.uid, deviceInfo).then(result => {
      sessionStorage.setItem('poket-session-at', String(result.createdAtMs));
      if (result.isNew) setNewDevice(true);
      const revokedAt = useAuthSTORE.getState().profile?.sessionsRevokedAt;
      if (sessionRevoked(revokedAt, result.createdAtMs)) {
        void reportActivity({ action: 'auth.logout', targetType: 'session', targetId: user.uid }).finally(() => {
          void signOut(auth).then(() => router.push(pathname.startsWith('/dashboard/admin') ? '/admin/login' : '/login'));
        });
      }
    }).catch(() => {});
  }, [user, router, pathname]);

  useEffect(() => {
    if (!user || adminMfaPending(user.uid)) return;
    void authedFetch('/api/insights/pulse', { method: 'POST', body: '{}' }).catch(() => undefined);
  }, [user]);

  useEffect(() => {
    if (!profile || !user || adminMfaPending(user.uid)) return;
    const started = Number(sessionStorage.getItem('poket-session-at') || '0');
    if (sessionRevoked(profile.sessionsRevokedAt, started)) {
      void reportActivity({ action: 'auth.logout', targetType: 'session', targetId: user.uid }).finally(() => {
        void signOut(auth).then(() => router.push(pathname.startsWith('/dashboard/admin') ? '/admin/login' : '/login'));
      });
    }
  }, [profile, user, router, pathname]);

  useEffect(() => {
    if (!user || !profile || adminMfaPending(user.uid)) return;
    const next = learnerSpaceRoles(profile);
    if (!next) return;
    let cancelled = false;
    updateUser(user.uid, { roles: next }).then(() => {
      if (!cancelled) return fetchProfile(user.uid);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [user, profile, fetchProfile]);

  useEffect(() => {
    if (!account.ready || !account.mode) return;
    if (user && adminMfaPending(user.uid)) return;
    const next = modeRedirect(pathname, account.mode);
    if (next) router.replace(next);
  }, [account.ready, account.mode, pathname, router, user]);

  const mfaUnknown = loading || (user?.uid ? mfaCheckedUid !== user.uid : mfaCheckedUid === null);

  if (mfaUnknown || loading || !user || !profile || !account.ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (mfaHold) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-6">
        <p className="max-w-md text-center text-sm text-muted-foreground">
          Confirm the admin second factor before opening the dashboard.
        </p>
      </div>
    );
  }

  if (deletionClosed(profile.deletionRequest, Date.now())) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-6">
        <div className="max-w-md space-y-4 text-center">
          <h1 className="font-heading text-3xl">This account is closed</h1>
          <p className="text-sm text-muted-foreground">
            The 14-day grace period ended on {profile.deletionRequest ? formatDeletionDate(profile.deletionRequest) : 'the scheduled date'}.
            Contact support@poketschool.ai if removal should continue, or cancel it if the account is still here.
          </p>
          <div className="flex justify-center gap-2">
            <button
              type="button"
              className="h-10 rounded-full bg-foreground px-4 text-sm font-semibold text-background"
              onClick={() => {
                void clearUserFields(user.uid, ['deletionRequest']).then(() => fetchProfile(user.uid));
              }}
            >
              Cancel deletion
            </button>
            <button
              type="button"
              className="h-10 rounded-full border border-border px-4 text-sm font-semibold"
              onClick={() => {
                clearViewAs();
                void reportActivity({ action: 'auth.logout', targetType: 'session', targetId: user.uid }).finally(() => {
                  void signOut(auth).then(() => router.push(staffRole ? '/admin/login' : '/login'));
                });
              }}
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // A suspended account keeps its Firebase session, so without this check a
  // suspended user would carry on using the dashboard until their token expired.
  if (loginBlocked(accountStatusOf(profile))) {
    const closed = accountStatusOf(profile) !== 'suspended';
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <div className="max-w-md w-full bg-card border border-border rounded-3xl p-8 text-center card-glow">
          <div className="w-12 h-12 rounded-2xl bg-[var(--ps-tile-wash)] grid place-items-center mx-auto mb-4">
            <ShieldCheck className="w-6 h-6 text-[var(--ps-tile-ink)]" />
          </div>
          <h1 className="font-heading text-2xl text-foreground">
            {closed ? 'This account is closed' : t('account.suspendedTitle')}
          </h1>
          <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
            {closed
              ? 'An administrator closed this account. Contact support if that is a mistake.'
              : t('account.suspendedBody')}
            {profile.statusReason ? ` ${profile.statusReason}` : ''}
          </p>
          <a
            href="mailto:support@poketschool.ai"
            className="mt-6 inline-flex items-center justify-center h-11 px-6 rounded-full bg-foreground text-background font-semibold text-sm"
          >
            {t('account.contactSupport')}
          </a>
          <button
            type="button"
            onClick={() => {
              void reportActivity({ action: 'auth.logout', targetType: 'session', targetId: user.uid }).finally(() => {
                void signOut(auth).then(() => { useAuthSTORE.getState().setUser(null); router.push('/login'); });
              });
            }}
            className="mt-3 text-sm font-semibold text-muted-foreground"
          >
            {t('nav.signOut')}
          </button>
        </div>
      </div>
    );
  }

  const role = (account.mode ?? profile.role ?? 'student') as Role;
  const superAdmin = isSuperAdmin(profile);
  const staff = resolveStaffRole({ email: profile.email, role: profile.role, adminRole: profile.adminRole });
  const actionCentre = role === 'admin' && (staff === 'admin' || staff === 'super_admin');
  const roleLabel = account.mode
    ? MODE_NAMES[account.mode]
    : t(`roles.${profile.role}`, { defaultValue: ROLE_LABELS[profile.role] ?? profile.role });
  const chooseMode = (next: AccountMode) => {
    account.setMode(next);
    router.push(homeForMode(next));
  };
  const showModes = account.modes.length > 1 || account.canBecome;
  const become = account.canBecome ? () => router.push('/dashboard/student/become-instructor') : undefined;
  const access = decideDashboardAccess(pathname, profile, account.mode);
  if (!access.allowed || (account.mode && modeRedirect(pathname, account.mode))) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }
  const nav = (NAV[role] ?? NAV.student).map((group, index) => {
    const cmsItem: NavEntry = { href: '/dashboard/admin/curriculum', icon: Layers, labelKey: 'nav.curriculumCms' };
    const withCms = index !== 0 || role === 'admin' || !hasCmsAddon(profile) || (role !== 'teacher' && role !== 'institution_admin')
      ? group.items
      : [cmsItem, ...group.items];
    return {
      ...group,
      items: withCms.filter((item) => (!item.superOnly || superAdmin) && (!item.contentOnly || can(staffRole, 'content')) && (!item.flag || isFeatureEnabled(flags, item.flag))),
    };
  }).filter(group => group.items.length > 0);
  const dashRole: DashRole = role === 'institution_admin' ? 'institution' : role === 'partner_merchant' ? 'student' : role;
  const compactNav = !sidebarOpen;
  const immersive = isAiToolPath(pathname);
  /** The landing page of a role: /dashboard, /dashboard/student, /dashboard/teacher … */
  const roleHomePage = /^\/dashboard(?:\/(?:student|teacher|parent|institution|admin|partner))?\/?$/.test(pathname);
  const shellOwnsPage = ownsStudioShell(pathname);
  const pathwayDesk = pathname.startsWith('/dashboard/admin/pathways');
  const fullBleed = immersive || pathwayDesk;

  const accountName = profile.displayName || profile.name || 'User';
  const accountInitial = (profile.name || profile.displayName || 'U').charAt(0).toUpperCase();
  const language = i18n.resolvedLanguage ?? i18n.language;

  return (
    <div className="flex h-dvh overflow-hidden" data-dashboard-role={role} data-studio-immersive={immersive ? '1' : undefined} data-pathway-desk={pathwayDesk ? '1' : undefined} style={pathwayDesk ? { background: 'var(--background)', color: 'var(--foreground)' } : immersive ? undefined : { background: 'var(--background)' }}>
      <AcademySession />
      <a href="#dashboard-main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-card focus:px-3 focus:py-2">
        Skip to content
      </a>
      {/* AI tools open in their own workspace, so they never draw this sidebar. */}
      {fullBleed ? null : (
      <>
      {sidebarOpen ? (
        <button type="button" aria-label="Close menu" className="fixed inset-0 z-40 bg-foreground/20 lg:hidden" onClick={() => setSidebarOpen(false)} />
      ) : null}
      <aside data-tour="sidebar" className={`relative shrink-0 flex-col border-e border-sidebar-border bg-sidebar ${sidebarOpen ? 'flex w-[248px] max-lg:fixed max-lg:inset-y-0 max-lg:z-50' : 'hidden lg:flex lg:w-[64px]'}`}>
        <div className={`flex h-14 shrink-0 items-center ${compactNav ? 'justify-center' : 'px-4'}`}>
          <Link href="/" aria-label={t('header.home')} className="flex items-center rounded-md">
            {compactNav ? <PoketMark className="h-7 w-7 text-foreground" /> : <PoketWordmark className="!w-[92px]" />}
          </Link>
        </div>

        <nav aria-label="Dashboard" className="relative flex-1 overflow-y-auto px-2 pb-3 pt-1 [scrollbar-width:thin]">
          {nav.map((group, gi) => {
            const heading = group.sectionLabel && language.startsWith('en')
              ? group.sectionLabel
              : group.sectionKey ? t(group.sectionKey) : group.sectionLabel;
            const key = group.sectionKey ?? group.sectionLabel ?? String(gi);
            const holdsActive = group.items.some(entry => isNavActive(entry.href, pathname));
            const closed = Boolean(heading) && !compactNav && folded[key] && !holdsActive;
            return (
              <div key={gi} className={gi === 0 ? 'space-y-0.5' : 'mt-5 space-y-0.5'}>
                {heading && !compactNav ? (
                  <button
                    type="button"
                    onClick={() => toggleFold(key)}
                    aria-expanded={!closed}
                    className="group/fold flex h-6 w-full items-center justify-between rounded-md px-2.5 text-[12px] font-medium text-[var(--g-500)] hover:text-foreground"
                  >
                    {heading}
                    <ChevronDown className={`h-3.5 w-3.5 opacity-0 transition-[transform,opacity] group-hover/fold:opacity-100 ${closed ? '-rotate-90 opacity-100' : ''}`} aria-hidden />
                  </button>
                ) : null}
                {heading && compactNav && gi > 0 ? <div className="mx-3 mb-2 h-px bg-sidebar-border" aria-hidden /> : null}
                {closed ? null : group.items.map(entry => (
                  <NavItem key={entry.href} entry={entry} pathname={pathname} onClick={handleNavClick} router={router} compact={compactNav} />
                ))}
              </div>
            );
          })}
        </nav>

        <div className="shrink-0 space-y-0.5 border-t border-sidebar-border p-2">
          <Link
            href="/dashboard/helpdesk"
            title={compactNav ? t('nav.helpCenter') : undefined}
            className={`flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-muted-foreground transition-colors hover:bg-[var(--g-100)] hover:text-foreground ${compactNav ? 'justify-center px-0' : ''}`}
          >
            <HelpCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} /> {compactNav ? <span className="sr-only">{t('nav.helpCenter')}</span> : t('nav.helpCenter')}
          </Link>
          <PipGuide role={role as TourRole} variant="row" compact={compactNav} />
          <AccountMenu
            name={accountName}
            email={user.email || profile.email || ''}
            roleLabel={roleLabel}
            staffHome={Boolean(staffRole)}
            modes={account.modes}
            activeMode={account.mode}
            onSwitchMode={showModes ? chooseMode : undefined}
            onBecomeInstructor={become}
          >
            <span className={`flex items-center gap-2.5 rounded-lg p-1.5 transition-colors hover:bg-[var(--g-100)] ${compactNav ? 'justify-center' : ''}`}>
              <Avatar className="h-7 w-7 shrink-0">
                <AvatarImage src={profile.avatarUrl ?? user.photoURL ?? undefined} />
                <AvatarFallback className="bg-[var(--g-150)] text-[11px] font-medium text-foreground">{accountInitial}</AvatarFallback>
              </Avatar>
              {compactNav ? null : (
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium leading-tight text-foreground">{accountName}</span>
                  <span className="block truncate text-[12px] leading-tight text-muted-foreground">{roleLabel}</span>
                </span>
              )}
              {compactNav ? null : <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />}
            </span>
          </AccountMenu>
          {profile.membershipStatus === 'pending' && !compactNav ? (
            <p className="px-2.5 pt-1 text-[12px] text-muted-foreground" data-pending-approval="1">
              {SIGNUP_SCHOOL.pending}{profile.pendingInstitutionName ? ` · ${profile.pendingInstitutionName}` : ''}
            </p>
          ) : null}
        </div>
      </aside>
      </>
      )}

      {/* ── Main Content ── */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <AdminViewAsBanner />
        {fullBleed ? null : (
        <header className="relative @container/header z-10 flex h-14 min-w-0 shrink-0 items-center justify-between gap-3 border-b border-border bg-background px-3 lg:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <button type="button" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground" onClick={() => setSidebarOpen(!sidebarOpen)} aria-label={t('nav.toggleSidebar')} aria-expanded={sidebarOpen}>
              <PanelLeft className="h-4 w-4" strokeWidth={1.75} />
            </button>
            <div className="hidden min-w-0 @min-[560px]/header:block"><Breadcrumbs /></div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <span data-tour="search" className="hidden w-[280px] @min-[860px]/header:block"><DashboardSearch /></span>
            <button
              type="button"
              data-search-toggle
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground @min-[860px]/header:hidden"
              aria-label="Search"
              aria-expanded={searchOpen}
              onClick={() => setSearchOpen(true)}
            >
              <Search className="h-4 w-4" strokeWidth={1.75} />
            </button>
            <Link
              href="/dashboard/studio/tools"
              data-ai-workspace-link
              className="ms-1 inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-[13px] font-medium text-foreground transition-colors hover:bg-muted"
            >
              <Asterisk className="h-4 w-4 text-primary" strokeWidth={2} aria-hidden />
              <span className="hidden @min-[480px]/header:inline">AI Studio</span>
              <span className="sr-only @min-[480px]/header:hidden">AI Studio</span>
            </Link>
            <span className="hidden @min-[700px]/header:inline-flex" data-tour="sparks"><SparksChip /></span>
            <span className="hidden @min-[620px]/header:inline-flex" data-tour="language"><LanguageSwitcher dense /></span>
            {actionCentre ? <TaskBell /> : null}
            <span data-tour="notifications"><NotificationsBell /></span>
            <span className="ms-1 shrink-0" data-tour="profile" data-header-account>
              <AccountMenu
                name={accountName}
                email={user.email || profile.email || ''}
                roleLabel={roleLabel}
                staffHome={Boolean(staffRole)}
                modes={account.modes}
                activeMode={account.mode}
                onSwitchMode={showModes ? chooseMode : undefined}
                onBecomeInstructor={become}
              >
                <Avatar className="h-8 w-8 cursor-pointer transition-shadow hover:ring-2 hover:ring-border">
                  <AvatarImage src={profile.avatarUrl ?? user.photoURL ?? undefined} />
                  <AvatarFallback className="bg-[var(--g-150)] text-[12px] font-medium text-foreground">{accountInitial}</AvatarFallback>
                </Avatar>
              </AccountMenu>
            </span>
          </div>
        </header>
        )}

        {newDevice && (
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4 py-2 text-[13px] text-foreground lg:px-6">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
              <span>New device signed in. If this was not you, change your password in Profile and settings.</span>
            </div>
            <button type="button" aria-label="Dismiss" onClick={() => setNewDevice(false)} className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <main id="dashboard-main" className={fullBleed ? 'flex min-h-0 flex-1 flex-col overflow-hidden' : 'relative flex-1 overflow-y-auto pb-20 lg:pb-0'}>
          <OfflineBanner />
          <div className={fullBleed ? 'relative flex min-h-0 flex-1 flex-col overflow-hidden' : 'relative px-4 pb-8 pt-6 lg:px-8 lg:pb-12 lg:pt-8'}>
            {pathwayDesk || (immersive && shellOwnsPage) ? children : immersive ? <ToolShell>{children}</ToolShell> : (
              <>
            {accessDenied && (
              <div role="alert" className="mb-4 rounded-xl border border-border bg-card px-4 py-3 text-[13px] text-foreground">
                {ACCESS_DENIED_MESSAGE}
              </div>
            )}
            {role === 'teacher' || role === 'institution_admin' || role === 'admin' ? <AllStaffBanner /> : null}
            <ActiveTimeTracker />
            {children}
            {/* First-visit help sits under the role's home, never above a page's own content. */}
            {roleHomePage ? (
              <div className="mt-6 grid gap-4 lg:grid-cols-2 [&>*]:min-w-0 empty:hidden">
                <WelcomeResume role={role} />
                <RoleChecklist role={role} />
              </div>
            ) : null}
              </>
            )}
          </div>
        </main>
      </div>

      {fullBleed ? null : <MobileNav role={role} onMore={() => setSidebarOpen(true)} />}
      <CommandPalette role={dashRole} />
      {searchOpen && !fullBleed && typeof document !== 'undefined' ? createPortal(
        <div data-search-overlay>
          <button type="button" className="fixed inset-0 z-[70] bg-foreground/20" aria-label="Close" onClick={() => setSearchOpen(false)} />
          <div className="fixed inset-x-4 top-16 z-[80] mx-auto max-w-lg">
            <DashboardSearch autoFocus inputId="dashboard-search-overlay" />
          </div>
        </div>,
        document.body,
      ) : null}
    </div>
  );
}
