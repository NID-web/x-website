"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import clsx from "clsx";
import { Link } from "@/i18n/navigation";
import { Wordmark } from "@/components/spine/Wordmark";
import { IconButton } from "@/components/spine/IconButton";
import { ThemeSwitcher } from "@/components/header/ThemeSwitcher";
import { AccessibilityButton } from "@/components/header/AccessibilityButton";
import { MainMenu } from "@/components/header/MainMenu";
import { SearchOverlay } from "@/components/header/SearchOverlay";
import { LanguageSwitch } from "@/components/header/LanguageSwitch";
import { useHeaderLabel } from "@/components/header/labels";
import { HINDI } from "@/i18n/routing";
import type { NavSection } from "@/lib/nav-content";
import type { StaticMark } from "@/lib/static-markers";

/**
 * Site header component.
 * Sticky header with bilingual/compact wordmark, theme switcher, the language
 * switch when the build has Hindi, search, and drawer navigation. No Apply
 * button (STAGE-0-NOTES §143).
 */
export function Header({ menu, staticMark }: { menu: NavSection[]; staticMark?: StaticMark }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const label = useHeaderLabel();
  const [scrolled, setScrolled] = useState(false);
  const menuId = useId();
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const searchId = useId();
  const searchToggleRef = useRef<HTMLButtonElement>(null);
  const closeSearch = useCallback(() => setSearchOpen(false), []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 0);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Escape closes the menu; lock body scroll while menu is open.
  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [menuOpen]);

  return (
    <>
    <header
      className={clsx(
        "sticky top-0 z-header w-full bg-surface-page/1",
        scrolled && "backdrop-blur-header",
      )}
    >
      <div className="flex h-header items-center gap-3 px-4 tablet:px-6">
        {/* Left and right frames are both flex-1: two equal side frames are
            what put the theme trigger on the header's exact centre line
            (measured in Figma 1:610 at 768 — both frames 319, trigger 355–413,
            centre 384 against a header centre of 384). Visibility lives on the
            neutral <span> wrappers, not on the marks: the full wordmark sets its
            own `inline-flex`, which would fight a `hidden` placed directly on it
            (display utilities tie on specificity). */}
        <div className="flex flex-1 items-center">
          <Link
            href="/"
            aria-label={label("home")}
            className="inline-flex items-center no-underline"
          >
            <span className="hidden tablet:inline-flex">
              <Wordmark variant="full" />
            </span>
            <span className="inline-flex tablet:hidden">
              <Wordmark variant="compact" />
            </span>
          </Link>
        </div>

        {/* Centred at EVERY width by the two flex-1 frames around it. Below
            tablet it used to hug the mark instead (§7.3's Mobile variant groups
            the two as one cluster); centred on the design owner's call
            (docs/STAGE-0-NOTES.md §29). */}
        <div>
          <ThemeSwitcher />
        </div>

        <div className="flex flex-1 items-center justify-end gap-2">
          {/* Search, the language switch (when the build has Hindi, STAGE-0-
              NOTES §136), Accessibility, the menu. No Apply button (§143); with
              Hindi, Apply is at the top of the menu drawer. Keep the language
              fragment in its slot even when it renders nothing: removing the
              slot moves every control after it to a new index, so the
              Accessibility panel's useId changes, and every page's HTML with
              it. */}
          <IconButton
            ref={searchToggleRef}
            icon="search"
            label={label("search")}
            size="header"
            tone="primary"
            expanded={searchOpen}
            controls={searchId}
            haspopup="dialog"
            onClick={() => setSearchOpen(true)}
          />
          <>
            {HINDI && <LanguageSwitch />}
          </>
          <AccessibilityButton />
          <IconButton
            ref={menuToggleRef}
            icon={menuOpen ? "close" : "menu"}
            label={label(menuOpen ? "closeMenu" : "mainMenu")}
            size="header"
            tone="primary"
            expanded={menuOpen}
            controls={menuId}
            onClick={() => setMenuOpen((v) => !v)}
          />
        </div>
      </div>

    </header>

    {/* Sibling of <header>, deliberately: once scrolled the header carries
        `backdrop-blur`, and backdrop-filter makes an element a containing block
        for its fixed-position descendants — nested here, the drawer would
        anchor to the 50/60px header band instead of the viewport. It stays
        mounted so it can slide out as well as in. */}
    <SearchOverlay id={searchId} open={searchOpen} onClose={closeSearch} returnFocusTo={searchToggleRef} />
    <MainMenu
      id={menuId}
      open={menuOpen}
      onClose={() => setMenuOpen(false)}
      sections={menu}
      returnFocusTo={menuToggleRef}
      staticMark={staticMark}
    />
    </>
  );
}
