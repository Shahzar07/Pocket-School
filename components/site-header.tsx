"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslation } from "react-i18next";
import { MenuIcon } from "@/components/motion/menu-icon";
import { ArrowRight, ChevronDown } from "lucide-react";
import { PoketWordmark } from "@/components/poket-wordmark";
import { useAuthSTORE } from "@/hooks/use-auth";
import { isAdmin } from "@/lib/roles";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { CurrencySwitcher } from "@/components/currency-switcher";
import { PromoBanner } from "@/components/promo-banner";
import { MARKET_LINKS } from "@/lib/marketing/nav";
import { hidesSiteHeader } from "@/lib/site-header";

/**
 * The one header for every page that does not bring its own app chrome.
 * Dashboard, AI Studio, AI Teachers and Reads draw their own bar, so this
 * stays away there and a page never shows two headers.
 */
export function SiteHeader() {
  const pathname = usePathname() ?? "/";
  const { t } = useTranslation();
  const { user, profile } = useAuthSTORE();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setMobileOpen(false);
    setMoreOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!moreOpen && !mobileOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMoreOpen(false);
      if (mobileOpen) {
        setMobileOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    const onPointer = (event: PointerEvent) => {
      if (moreRef.current && !moreRef.current.contains(event.target as Node)) setMoreOpen(false);
    };
    const wide = window.matchMedia("(min-width: 1024px)");
    const onResize = () => { if (wide.matches) setMobileOpen(false); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    wide.addEventListener("change", onResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
      wide.removeEventListener("change", onResize);
    };
  }, [moreOpen, mobileOpen]);

  if (hidesSiteHeader(pathname)) return null;

  const isLanding = pathname === "/";
  const dashPath =
    profile?.role === "teacher"
      ? "/dashboard/teacher"
      : isAdmin(profile)
        ? "/dashboard/admin"
        : profile?.role === "parent"
          ? "/dashboard/parent"
          : "/dashboard/student";
  const showCurrency = pathname.startsWith("/courses");

  const primary = [
    { href: "/", label: t("header.home"), active: pathname === "/" },
    { href: "/courses", label: t("header.courses"), active: pathname.startsWith("/courses") },
    { href: "/ai-studio", label: t("header.aiStudio"), active: pathname.startsWith("/ai-studio") },
    { href: "/reads", label: t("nav.books"), active: pathname.startsWith("/reads") },
    { href: "/pricing", label: t("header.pricing"), active: pathname.startsWith("/pricing") },
  ];
  const pick = (hrefs: string[]) =>
    hrefs.flatMap((href) => MARKET_LINKS.filter((item) => item.href === href));
  const more = [
    { href: "/dashboard/studio/exam-prep", label: t("header.examPrep") },
    { href: "/ai-teachers", label: t("header.aiTeachers") },
    ...pick(["/studio", "/safeline", "/id"]),
    { href: "/blog", label: t("header.blog") },
  ];
  const programmes = pick(["/primary", "/igcse", "/alevel", "/llb", "/mbbs", "/independent"]);
  const company = [
    { href: "/institutions/register", label: t("header.forSchools") },
    ...pick(["/demo", "/about"]),
  ];

  const link = (active: boolean) =>
    `inline-flex h-8 items-center rounded-lg px-3 text-[14px] font-medium transition-colors ${
      active ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
    }`;

  // Over the landing hero the bar starts clear and turns solid on scroll.
  const solid = !isLanding || scrolled || mobileOpen;

  return (
    <>
      <PromoBanner />
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[80] focus:rounded-lg focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:text-foreground focus:shadow"
      >
        {t("landing.skip")}
      </a>
      <header
        data-site-header={isLanding ? "flow" : "fixed"}
        className={`fixed inset-x-0 top-0 z-50 border-b transition-[background-color,border-color] duration-200 ${
          solid
            ? "border-border/70 bg-background/85 backdrop-blur-md backdrop-saturate-150"
            : "border-transparent bg-transparent"
        }`}
      >
        <div className="mx-auto flex h-16 max-w-[1240px] items-center gap-2 px-4 sm:px-6">
          <Link href="/" className="mr-4 flex shrink-0 items-center rounded-lg text-foreground" aria-label="Poket">
            <PoketWordmark className="!h-auto !w-[104px]" />
          </Link>

          <nav className="hidden items-center gap-0.5 lg:flex" aria-label={t("header.mainNav")}>
            {primary.map((item) => (
              <Link key={item.href} href={item.href} className={link(item.active)} aria-current={item.active ? "page" : undefined}>
                {item.label}
              </Link>
            ))}
            <div ref={moreRef} className="relative">
              <button
                type="button"
                className={`${link(moreOpen)} gap-1`}
                aria-expanded={moreOpen}
                aria-haspopup="true"
                onClick={() => setMoreOpen((open) => !open)}
              >
                {t("header.more")}
                <ChevronDown size={14} strokeWidth={1.75} className={`transition-transform ${moreOpen ? "rotate-180" : ""}`} aria-hidden />
              </button>
              {moreOpen && (
                <div className="ps-pop absolute left-0 top-full mt-2 w-[460px] overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-lg">
                  <div className="grid grid-cols-2 gap-1 p-2">
                    <div className="flex flex-col">
                      {more.map((item) => (
                        <Link key={item.href} href={item.href} className="rounded-lg px-3 py-2 text-[14px] text-foreground hover:bg-muted" onClick={() => setMoreOpen(false)}>
                          {item.label}
                        </Link>
                      ))}
                    </div>
                    <div className="flex flex-col border-l border-border pl-1">
                      <p className="px-3 pb-1 pt-2 text-[12px] font-medium text-muted-foreground">{t("header.programmes")}</p>
                      {programmes.map((item) => (
                        <Link key={item.href} href={item.href} className="rounded-lg px-3 py-2 text-[14px] text-foreground hover:bg-muted" onClick={() => setMoreOpen(false)}>
                          {item.label}
                        </Link>
                      ))}
                    </div>
                  </div>
                  <div className="flex gap-1 border-t border-border bg-muted/40 p-2">
                    {company.map((item) => (
                      <Link key={item.href} href={item.href} className="rounded-lg px-3 py-1.5 text-[13px] text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => setMoreOpen(false)}>
                        {item.label}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </nav>

          <div className="ml-auto flex items-center gap-1">
            <div className="hidden items-center gap-1 lg:flex">
              <LanguageSwitcher dense />
              {showCurrency ? <CurrencySwitcher tone="default" /> : null}
              <ThemeToggle />
              <span className="mx-2 h-5 w-px bg-border" aria-hidden />
              {!user && (
                <Link href="/login" className="inline-flex h-8 items-center rounded-lg px-3 text-[14px] font-medium text-foreground hover:bg-muted">
                  {t("header.signIn")}
                </Link>
              )}
            </div>
            <Link
              href={user ? dashPath : "/signup"}
              className="ml-1 inline-flex h-9 items-center gap-1.5 rounded-lg bg-foreground px-4 text-[14px] font-medium text-background transition-opacity hover:opacity-90"
            >
              {user ? t("header.dashboard") : t("header.startFree")}
              <ArrowRight size={15} strokeWidth={1.75} className="ps-dir-icon hidden sm:block" aria-hidden />
            </Link>
            <button
              ref={menuButtonRef}
              type="button"
              className="ml-1 grid h-9 w-9 place-items-center rounded-lg text-foreground hover:bg-muted lg:hidden"
              aria-label={mobileOpen ? t("header.closeNav") : t("header.openNav")}
              aria-expanded={mobileOpen}
              aria-controls="site-navigation"
              onClick={() => setMobileOpen((open) => !open)}
            >
              <MenuIcon open={mobileOpen} size={20} strokeWidth={1.8} />
            </button>
          </div>
        </div>

        {mobileOpen && (
          <nav
            id="site-navigation"
            aria-label={t("header.mobileNav")}
            className="max-h-[calc(100svh-64px)] overflow-y-auto border-t border-border bg-background px-4 pb-6 pt-2 lg:hidden"
          >
            <div className="flex flex-col">
              {[...primary, ...more].map((item) => (
                <Link key={item.href} href={item.href} className="border-b border-border py-3 text-[15px] font-medium text-foreground">
                  {item.label}
                </Link>
              ))}
            </div>
            <p className="pb-1 pt-5 text-[12px] font-medium text-muted-foreground">{t("header.programmes")}</p>
            <div className="flex flex-col">
              {[...programmes, ...company].map((item) => (
                <Link key={item.href} href={item.href} className="py-2 text-[14px] text-foreground">
                  {item.label}
                </Link>
              ))}
            </div>
            <div className="mt-5 flex items-center gap-2 border-t border-border pt-4">
              <LanguageSwitcher />
              <CurrencySwitcher />
              <ThemeToggle />
              {!user && (
                <Link href="/login" className="ml-auto inline-flex h-9 items-center rounded-lg border border-border px-4 text-[14px] font-medium">
                  {t("header.signIn")}
                </Link>
              )}
            </div>
          </nav>
        )}
      </header>
      {/* The bar is fixed; every page but the landing hero needs its height. */}
      {!isLanding && <div className="h-16" aria-hidden />}
    </>
  );
}
