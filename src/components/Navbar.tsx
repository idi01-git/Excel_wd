'use client';

import { useSession, signOut } from 'next-auth/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, LayoutGroup, useDragControls, useReducedMotion } from 'motion/react';
import {
  ArrowUpRight,
  BookOpenIcon,
  PenLineIcon,
  UsersIcon,
  LibraryIcon,
  TrophyIcon,
  ImageIcon,
  UserIcon,
  BookMarkedIcon,
  ChevronDownIcon,
  GraduationCapIcon,
  Newspaper,
  PenTool,
  Feather,
  BellIcon,
  LayoutDashboard as LayoutDashboardIcon,
  LogOutIcon,
  CalendarCheck,
  type LucideIcon,
} from 'lucide-react';
import { Wordmark } from './Wordmark';
import NotificationBell from '@/components/navigation/NotificationBell';
import ThemeToggle from '@/components/ThemeToggle';
import { isStaff } from '@/lib/rbac';
import { getOptimizedAvatarUrl } from '@/lib/image-optimization';

// ─── Silky Smooth Calibrated Physics ─────────────────────────────────────────
const EASE_LUXURY = [0.16, 1, 0.3, 1] as const;
const SPRING_SMOOTH = { type: 'spring', stiffness: 340, damping: 28, mass: 0.6 } as const;
const SPRING_SUB = { type: 'spring', stiffness: 420, damping: 30, mass: 0.5 } as const;
const SPRING_TAP = { type: 'spring', stiffness: 380, damping: 24 } as const;

interface NavSubItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

// ─── Desktop Nav Item with Silky Magnetic Hover & Fluid Sub-Slider ───────────

const warmedRooms = new Set<string>();
const prewarmShelfAssets = () => {
  if (typeof window === 'undefined') return;
  const isDark = document.documentElement.classList.contains('dark');
  const room = isDark ? '/images/night%20shelf.webp' : '/images/Day%20shelf%202.webp';
  if (warmedRooms.has(room)) return;
  warmedRooms.add(room);
  const img = new Image();
  img.onerror = () => warmedRooms.delete(room);
  img.src = room;
  // Pre-fetch the 3D scene & texture chunks quietly so clicking Shelf opens without chunk delay
  void import('@/components/sections/hardback/HardbackScene').catch(() => warmedRooms.delete(room));
  void import('@/components/sections/hardback/hardback-textures').catch(() => warmedRooms.delete(room));
};

function NavItem({
  id,
  label,
  href,
  items,
  active,
  hoveredNav,
  setHoveredNav,
}: {
  id: string;
  label: string;
  href?: string;
  items?: NavSubItem[];
  active: boolean;
  hoveredNav: string | null;
  setHoveredNav: (id: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [hoveredSubItem, setHoveredSubItem] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isHovered = hoveredNav === id;

  const enter = () => {
    if (timer.current) clearTimeout(timer.current);
    setHoveredNav(id);
    if (href === '/editors-shelf') prewarmShelfAssets();
    if (items) setOpen(true);
  };

  const leave = () => {
    timer.current = setTimeout(() => {
      if (items) {
        setOpen(false);
        setHoveredSubItem(null);
      }
    }, 140);
  };

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const content = (
    <>
      <span className="relative z-10 font-sans text-[13.5px] font-medium tracking-tight transition-colors duration-150">
        {label}
      </span>
      {items && (
        <ChevronDownIcon
          size={13}
          strokeWidth={2}
          className={`relative z-10 opacity-50 transition-transform duration-200 ease-out ${
            open ? 'rotate-180 text-foreground opacity-100' : ''
          }`}
        />
      )}

      {/* Active Route Subtle Dot */}
      {active && !hoveredNav && (
        <span className="absolute -bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-foreground/70 pointer-events-none" />
      )}

      {/* Silky Fluid Magnetic Pill Background */}
      {isHovered && (
        <motion.div
          layoutId="nav-dock-pill"
          className="absolute inset-0 z-0 rounded-full bg-foreground/6 dark:bg-white/9 shadow-xs pointer-events-none"
          transition={SPRING_SMOOTH}
        />
      )}
    </>
  );

  const btnClass = `relative flex items-center gap-1.5 px-2.5 lg:px-5 py-2.5 rounded-full transition-colors duration-150 cursor-pointer ${
    active || open
      ? 'text-foreground font-semibold'
      : 'text-muted-foreground hover:text-foreground'
  }`;

  return (
    <div className="relative" onMouseEnter={enter} onMouseLeave={leave}>
      {href ? (
        <Link href={href} className={btnClass}>
          {content}
        </Link>
      ) : (
        <button onClick={enter} aria-expanded={open} className={btnClass}>
          {content}
        </button>
      )}

      {/* Refined Dropdown Menu with Bigger, More Spacious Rows & Super-Smooth Slider */}
      {items && (
        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.98 }}
              transition={{ duration: 0.16, ease: EASE_LUXURY }}
              className="absolute left-1/2 top-full z-100 mt-2.5 w-64 -translate-x-1/2 origin-top"
            >
              <div className="overflow-hidden rounded-2xl border border-neutral-200/90 dark:border-neutral-800 bg-white/95 dark:bg-[#121212]/95 backdrop-blur-2xl p-2 shadow-[0_20px_45px_rgba(0,0,0,0.15)] dark:shadow-[0_20px_45px_rgba(0,0,0,0.6)] ring-1 ring-black/5 dark:ring-white/10">
                <div
                  className="relative space-y-1"
                  onMouseLeave={() => setHoveredSubItem(null)}
                >
                  {items.map((item) => {
                    const Icon = item.icon;
                    const isSubHovered = hoveredSubItem === item.href;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onMouseEnter={() => setHoveredSubItem(item.href)}
                        className="relative flex items-center justify-between rounded-xl px-3.5 py-2.5 text-[13.5px] transition-colors duration-150"
                      >
                        {/* Fluid Sub-Slider Pill that glides between dropdown options */}
                        {isSubHovered && (
                          <motion.div
                            layoutId={`subnav-pill-${id}`}
                            className="absolute inset-0 z-0 rounded-xl bg-foreground/6 dark:bg-white/8 pointer-events-none"
                            transition={SPRING_SUB}
                          />
                        )}

                        <div className="relative z-10 flex items-center gap-3">
                          <Icon
                            size={16}
                            strokeWidth={1.75}
                            className={`transition-opacity duration-150 ${
                              isSubHovered ? 'opacity-100 text-foreground' : 'opacity-70 text-muted-foreground'
                            }`}
                          />
                          <span
                            className={`transition-colors duration-150 ${
                              isSubHovered ? 'text-foreground font-medium' : 'text-muted-foreground'
                            }`}
                          >
                            {item.label}
                          </span>
                        </div>

                        <ArrowUpRight
                          size={14}
                          className={`relative z-10 transition-all duration-150 ${
                            isSubHovered
                              ? 'opacity-100 translate-x-0 translate-y-0 text-foreground'
                              : 'opacity-0 -translate-x-1 translate-y-1 text-muted-foreground'
                          }`}
                        />
                      </Link>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  );
}

// ─── Kinetic Morph Hamburger Button (Ultra-responsive editorial design) ───────

function AnimatedHamburger({ isOpen, toggle }: { isOpen: boolean; toggle: () => void }) {
  return (
    <motion.button
      whileTap={{ scale: 0.92 }}
      onClick={toggle}
      className={`relative z-50 flex h-10 w-10 items-center justify-center rounded-full border transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer ${
        isOpen
          ? 'border-foreground/20 bg-foreground text-background shadow-md'
          : 'border-border/60 bg-background/95 md:bg-background/80 md:backdrop-blur-md hover:bg-foreground/6 text-foreground'
      }`}
      aria-label={isOpen ? 'Close menu' : 'Open menu'}
      aria-expanded={isOpen}
      aria-controls={isOpen ? 'mobile-navigation' : undefined}
    >
      <div className="relative h-4 w-4.5 flex flex-col justify-between items-center py-0.5 pointer-events-none">
        <motion.span
          animate={isOpen ? { rotate: 45, y: 5.5, width: '100%' } : { rotate: 0, y: 0, width: '100%' }}
          transition={{ duration: 0.28, ease: EASE_LUXURY }}
          className={`h-[1.75px] rounded-full origin-center ${isOpen ? 'bg-background' : 'bg-foreground'}`}
        />
        <motion.span
          animate={isOpen ? { opacity: 0, scaleX: 0, x: -6 } : { opacity: 1, scaleX: 1, x: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className={`h-[1.75px] w-3/4 self-end rounded-full ${isOpen ? 'bg-background' : 'bg-foreground'}`}
        />
        <motion.span
          animate={isOpen ? { rotate: -45, y: -5.5, width: '100%' } : { rotate: 0, y: 0, width: '100%' }}
          transition={{ duration: 0.28, ease: EASE_LUXURY }}
          className={`h-[1.75px] rounded-full origin-center ${isOpen ? 'bg-background' : 'bg-foreground'}`}
        />
      </div>
    </motion.button>
  );
}

// ─── Signature CTA Nav Join Button ───────────────────────────────────────────

function NavJoinButton() {
  return (
    <motion.div
      whileHover={{ scale: 1.04, y: -1 }}
      whileTap={{ scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 400, damping: 25 }}
    >
      <Link
        href="/register"
        className="group relative inline-flex items-center justify-center gap-1 md:gap-2 h-10 md:h-auto min-w-[5.25rem] max-[340px]:min-w-[4.75rem] px-5 md:min-w-0 md:px-[0.95rem] lg:px-[1.85rem] py-2.5 rounded-full whitespace-nowrap bg-foreground text-background text-[15px] md:text-[13.5px] font-sans font-semibold tracking-normal md:tracking-tight overflow-hidden select-none cursor-pointer md:shadow-sm hover:shadow-md transition-shadow duration-300 focus-visible:outline-2 focus-visible:outline-offset-2"
        aria-label="Join Society (register for Excelsior)"
      >
        {/* Subtle Ambient Light Sweep Shimmer on Hover */}
        <span className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-in-out bg-linear-to-r from-transparent via-white/25 dark:via-white/10 to-transparent pointer-events-none" />

        {/* Text */}
        <span className="relative z-10 leading-none">
          Join<span className="hidden lg:inline"> Society</span>
        </span>


      </Link>
    </motion.div>
  );
}

// ─── Main Navbar Component ────────────────────────────────────────────────────

export default function Navbar() {
  const { data: session } = useSession();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [hoveredNav, setHoveredNav] = useState<string | null>(null);
  const [hoveredProfileItem, setHoveredProfileItem] = useState<string | null>(null);
  const [modalChromeHidden, setModalChromeHidden] = useState(false);

  const currentUser = session?.user;
  const userRole = currentUser?.role;
  const isStaffUser = currentUser ? isStaff(userRole) : false;

  // Listen for full-screen modal open state (Cardwall detail, gallery lightbox…)
  // so this header smoothly yields the screen — including the top-right corner
  // where modal close buttons live.
  useEffect(() => {
    const checkModal = () => {
      setModalChromeHidden(document.documentElement.dataset.cardwallModal === 'open');
    };
    checkModal();
    const observer = new MutationObserver(checkModal);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-cardwall-modal'],
    });
    window.addEventListener('cardwall-modal-toggle', checkModal);
    return () => {
      observer.disconnect();
      window.removeEventListener('cardwall-modal-toggle', checkModal);
    };
  }, []);

  const menuDrag = useDragControls();
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    if (!mobileOpen) return;
    const desktop = window.matchMedia('(min-width: 768px)');
    const previousOverflow = document.body.style.overflow;
    const background = Array.from(document.querySelectorAll<HTMLElement>('main:not([inert]), footer:not([inert])'));
    const closeOnResize = () => {
      if (desktop.matches) setMobileOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMobileOpen(false);
      document.querySelector<HTMLButtonElement>('[aria-controls="mobile-navigation"]')?.focus();
    };
    document.body.style.overflow = 'hidden';
    background.forEach(node => { node.inert = true; });
    desktop.addEventListener('change', closeOnResize);
    document.addEventListener('keydown', escape);
    return () => {
      document.body.style.overflow = previousOverflow;
      background.forEach(node => { node.inert = false; });
      desktop.removeEventListener('change', closeOnResize);
      document.removeEventListener('keydown', escape);
    };
  }, [mobileOpen]);

  // Route change auto-close (in useEffect to prevent hydration render side-effects)
  useEffect(() => {
    setMobileOpen(false);
    setDropdownOpen(false);
    setHoveredNav(null);
  }, [pathname]);

  useEffect(() => {
    if (!dropdownOpen) return;
    const handler = () => setDropdownOpen(false);
    document.addEventListener('click', handler);
    return () => document.removeEventListener('click', handler);
  }, [dropdownOpen]);

  useEffect(() => {
    if (pathname !== "/") return;
    let pastThreshold: boolean | undefined;
    const onScroll = () => {
      const isScrolled = window.scrollY > 15;
      if (isScrolled === pastThreshold) return;
      pastThreshold = isScrolled;
      setScrolled(isScrolled);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [pathname]);

  const isHome = pathname === '/';
  const isActive = (path: string) => pathname === path || pathname.startsWith(path + '/');

  // ── Curated Navigation Items ──
  const publicationsItems: NavSubItem[] = [
    { label: 'Articles', href: '/publications?category=Articles', icon: Newspaper },
    { label: 'Stories', href: '/publications?category=Stories', icon: Feather },
    { label: 'Poems', href: '/publications?category=Poems', icon: PenTool },
    { label: 'Reviews', href: '/publications?category=Reviews', icon: BookMarkedIcon },
    { label: 'All Publications', href: '/publications', icon: BookOpenIcon },
  ];

  const communityItems: NavSubItem[] = [
    { label: 'Activities', href: '/activities', icon: CalendarCheck },
    { label: 'Members', href: '/community/members', icon: UsersIcon },
    { label: 'Alumni', href: '/community/alumni', icon: GraduationCapIcon },
    { label: 'Gallery', href: '/community/gallery', icon: ImageIcon },
    { label: 'Library', href: '/community/library', icon: LibraryIcon },
    { label: 'Achievements', href: '/community/achievements', icon: TrophyIcon },
  ];

  // Keep one mobile section open at a time.
  const [mobileSubmenu, setMobileSubmenu] = useState<'publications' | 'community' | null>(null);

  // Close submenu on route or toggle change
  useEffect(() => {
    if (!mobileOpen) setMobileSubmenu(null);
  }, [mobileOpen]);

  // Primary Editorial Links for Full-Screen Mobile Curtain
  const mobilePrimaryLinks = [
    {
      title: 'Publications',
      hasSubmenu: true as const,
      submenuKey: 'publications' as const,
      items: publicationsItems,
    },
    {
      title: "Editor's Shelf",
      href: '/editors-shelf',
      hasSubmenu: false as const,
    },
    {
      title: 'Events & Slams',
      href: '/events',
      hasSubmenu: false as const,
    },
    {
      title: 'Community',
      hasSubmenu: true as const,
      submenuKey: 'community' as const,
      items: communityItems,
    },
    ...(isStaffUser
      ? [
          {
            title: 'Admin Console',
            href: '/admin',
            hasSubmenu: false as const,
          },
        ]
      : []),
  ];

  const rowClass = "flex w-full items-center gap-2 min-h-14 py-3 text-left transition-colors active:text-foreground/60";
  return (
    <>
      {/* ── High Z-Index Isolated Header (Stays cleanly above 3D Cardwall and canvas elements.
             Smoothly fades + slides away when a full-screen modal opens, and glides
             back down when it closes.) ── */}
      <motion.header
        initial={false}
        animate={{
          opacity: modalChromeHidden ? 0 : 1,
          y: modalChromeHidden ? -14 : 0,
        }}
        transition={{ duration: 0.32, ease: EASE_LUXURY }}
        inert={modalChromeHidden}
        className={`w-full transition-[background-color,border-color,box-shadow] duration-300 ${
          modalChromeHidden ? 'pointer-events-none' : 'z-600'
        } ${isHome ? 'fixed top-0 left-0 right-0' : 'sticky top-0'} ${
          mobileOpen ? 'bg-background border-b border-border' : isHome
            ? scrolled
              ? 'bg-white/95 dark:bg-[#0a0a0a]/95 md:bg-white/90 md:dark:bg-[#0a0a0a]/90 md:backdrop-blur-2xl border-b border-neutral-200/80 dark:border-neutral-800/80 shadow-xs'
              : 'bg-transparent border-b border-transparent'
            : 'bg-white/95 dark:bg-[#0a0a0a]/95 md:backdrop-blur-2xl border-b border-neutral-200/80 dark:border-neutral-800/80 shadow-xs'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2">
          <div className="flex items-center justify-between h-16">
            {/* ── Brand — Left with Liquid Hover (Pure Link with CSS transitions) ── */}
            <Link
              href="/"
              className="group relative inline-flex items-baseline select-none py-1 active:scale-[0.97] transition-transform duration-200 ease-out cursor-pointer outline-none"
              onClick={() => setMobileOpen(false)}
              aria-label="Excelsior Home"
            >
              <Wordmark />
            </Link>

            {/* ── Desktop Nav — Center Docked with LayoutGroup for Liquid Spring Pill Glide ── */}
            <LayoutGroup id="navbar-dock-group">
              <nav
                className="hidden md:flex items-center justify-center gap-1.5 bg-foreground/2 dark:bg-white/2 border border-border/40 px-3 py-1.5 rounded-full backdrop-blur-md"
                onMouseLeave={() => setHoveredNav(null)}
                aria-label="Primary"
              >
                <NavItem
                  id="publications"
                  label="Publications"
                  items={publicationsItems}
                  active={isActive('/publications')}
                  hoveredNav={hoveredNav}
                  setHoveredNav={setHoveredNav}
                />
                <NavItem
                  id="shelf"
                  label="Shelf"
                  href="/editors-shelf"
                  active={isActive('/editors-shelf')}
                  hoveredNav={hoveredNav}
                  setHoveredNav={setHoveredNav}
                />
                <NavItem
                  id="events"
                  label="Events"
                  href="/events"
                  active={isActive('/events')}
                  hoveredNav={hoveredNav}
                  setHoveredNav={setHoveredNav}
                />
                <NavItem
                  id="community"
                  label="Community"
                  items={communityItems}
                  active={pathname.startsWith('/community') || isActive('/activities')}
                  hoveredNav={hoveredNav}
                  setHoveredNav={setHoveredNav}
                />
              </nav>
            </LayoutGroup>

            {/* ── Right side actions (Spacious & clean) ── */}
            <div className="hidden md:flex items-center justify-end gap-1 lg:gap-3.5">
              <ThemeToggle />

              {currentUser && <NotificationBell />}

              {currentUser ? (
                <div className="relative" onClick={(e) => e.stopPropagation()}>
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    transition={SPRING_TAP}
                    onClick={() => setDropdownOpen((v) => !v)}
                    className="flex items-center gap-1.5 rounded-full border border-border/70 bg-background/80 p-1.5 pr-2.5 shadow-xs transition-colors hover:border-foreground/30 hover:bg-foreground/5 cursor-pointer"
                    aria-expanded={dropdownOpen}
                    aria-haspopup="true"
                    aria-label="User menu"
                  >
                    {currentUser.image ? (
                      <img
                        src={getOptimizedAvatarUrl(currentUser.image, 64)}
                        alt={currentUser.name ?? 'Avatar'}
                        className="h-7 w-7 rounded-full object-cover ring-1 ring-border/80"
                      />
                    ) : (
                      <div className="flex h-7 w-7 items-center justify-center rounded-full bg-foreground text-[11px] font-bold text-background">
                        {(currentUser.name ?? currentUser.username ?? 'U')[0].toUpperCase()}
                      </div>
                    )}
                    <ChevronDownIcon
                      size={12}
                      className={`text-muted-foreground transition-transform duration-200 ${dropdownOpen ? 'rotate-180 text-foreground' : ''}`}
                    />
                  </motion.button>

                  {/* ── Editorial User Dropdown with Glassmorphic Card & Fluid Sub-Slider ── */}
                  <AnimatePresence>
                    {dropdownOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 6, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.98 }}
                        transition={{ duration: 0.16, ease: EASE_LUXURY }}
                        className="absolute right-0 top-full z-100 mt-2.5 w-64 overflow-hidden rounded-2xl border border-neutral-200/90 dark:border-neutral-800 bg-white/95 dark:bg-[#121212]/95 backdrop-blur-2xl shadow-[0_20px_45px_rgba(0,0,0,0.15)] dark:shadow-[0_20px_45px_rgba(0,0,0,0.6)] ring-1 ring-black/5 dark:ring-white/10 p-2 origin-top-right"
                      >
                        {/* Compact User Header */}
                        <div className="px-3.5 py-3 border-b border-border/50 mb-1">
                          <div className="flex items-center gap-3">
                            {currentUser.image ? (
                              <img
                                src={getOptimizedAvatarUrl(currentUser.image, 64)}
                                alt={currentUser.name ?? 'Avatar'}
                                className="h-8 w-8 rounded-full object-cover ring-1 ring-border/80 shrink-0"
                              />
                            ) : (
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-foreground text-xs font-bold text-background">
                                {(currentUser.name ?? currentUser.username ?? 'U')[0].toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[13.5px] font-semibold text-foreground leading-tight">
                                {currentUser.name ?? currentUser.username}
                              </p>
                              <p className="truncate text-[11px] text-muted-foreground font-mono mt-0.5">
                                @{currentUser.username}
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Navigation Links with Gliding Sub-Slider */}
                        <div
                          className="relative space-y-1"
                          onMouseLeave={() => setHoveredProfileItem(null)}
                        >
                          <DropdownMenuLink
                            id="workspace"
                            href="/workspace"
                            icon={PenLineIcon}
                            label="Writer Workspace"
                            hoveredId={hoveredProfileItem}
                            setHoveredId={setHoveredProfileItem}
                            onClick={() => setDropdownOpen(false)}
                          />
                          <DropdownMenuLink
                            id="profile"
                            href={currentUser?.username ? `/profile/${encodeURIComponent(currentUser.username)}` : "/profile"}
                            icon={UserIcon}
                            label="Profile"
                            hoveredId={hoveredProfileItem}
                            setHoveredId={setHoveredProfileItem}
                            onClick={() => setDropdownOpen(false)}
                          />
                          <DropdownMenuLink
                            id="notifications"
                            href="/profile/notifications"
                            icon={BellIcon}
                            label="Notifications"
                            hoveredId={hoveredProfileItem}
                            setHoveredId={setHoveredProfileItem}
                            onClick={() => setDropdownOpen(false)}
                          />
                          <DropdownMenuLink
                            id="loans"
                            href="/profile/issue-requests"
                            icon={BookMarkedIcon}
                            label="Book Loans"
                            hoveredId={hoveredProfileItem}
                            setHoveredId={setHoveredProfileItem}
                            onClick={() => setDropdownOpen(false)}
                          />

                          {isStaffUser && (
                            <>
                              <div className="my-1 border-t border-border/40" />
                              <DropdownMenuLink
                                id="admin"
                                href="/admin"
                                icon={LayoutDashboardIcon}
                                label="Admin Console"
                                hoveredId={hoveredProfileItem}
                                setHoveredId={setHoveredProfileItem}
                                onClick={() => setDropdownOpen(false)}
                              />
                            </>
                          )}

                          <div className="my-1 border-t border-border/40" />

                          <button
                            onClick={() => signOut({ callbackUrl: '/' })}
                            onMouseEnter={() => setHoveredProfileItem('logout')}
                            className="relative flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-[13.5px] transition-colors duration-150 cursor-pointer"
                          >
                            {hoveredProfileItem === 'logout' && (
                              <motion.div
                                layoutId="profile-sub-pill"
                                className="absolute inset-0 z-0 rounded-xl bg-red-500/10 dark:bg-red-500/15 pointer-events-none"
                                transition={SPRING_SUB}
                              />
                            )}
                            <div className="relative z-10 flex items-center gap-3">
                              <LogOutIcon
                                size={16}
                                strokeWidth={1.75}
                                className={`transition-opacity duration-150 ${
                                  hoveredProfileItem === 'logout' ? 'text-red-500 opacity-100' : 'text-red-500/70 opacity-70'
                                }`}
                              />
                              <span
                                className={`transition-colors duration-150 ${
                                  hoveredProfileItem === 'logout' ? 'text-red-500 font-medium' : 'text-red-500/80'
                                }`}
                              >
                                Log out
                              </span>
                            </div>
                            <ArrowUpRight
                              size={14}
                              className={`relative z-10 text-red-500 transition-all duration-150 ${
                                hoveredProfileItem === 'logout'
                                  ? 'opacity-100 translate-x-0 translate-y-0'
                                  : 'opacity-0 -translate-x-1 translate-y-1'
                              }`}
                            />
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ) : (
                <>
                  <Link href="/login" className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-1.5 text-[13.5px] font-semibold tracking-tight text-foreground/80 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2">
                    Sign in
                  </Link>
                  <NavJoinButton />
                </>
              )}
            </div>

            {/* ── Mobile Action Bar ── */}
            <div className="md:hidden flex items-center justify-end gap-1.5 min-[390px]:gap-2.5">
              {!currentUser && !mobileOpen && <NavJoinButton />}
              <ThemeToggle />
              {currentUser && <NotificationBell />}
              <AnimatedHamburger isOpen={mobileOpen} toggle={() => setMobileOpen((v) => !v)} />
            </div>
          </div>
        </div>
      </motion.header>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            className="fixed inset-0 z-550 flex items-end justify-center bg-black/40 px-3 pt-[5.75rem] pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.2 }}
            onClick={event => {
              if (event.target === event.currentTarget) setMobileOpen(false);
            }}
          >
            <motion.nav
              id="mobile-navigation"
              aria-label="Mobile navigation"
              data-lenis-prevent
              initial={{ y: reduceMotion ? 0 : 36 }}
              animate={{ y: 0 }}
              exit={{ y: reduceMotion ? 0 : '100%' }}
              transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 33 }}
              drag="y"
              dragControls={menuDrag}
              dragListener={false}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0, bottom: 0.9 }}
              dragMomentum={false}
              onDragEnd={(_, info) => {
                if (info.offset.y > 80 || (info.offset.y > 20 && info.velocity.y > 450)) setMobileOpen(false);
              }}
              className="flex max-h-full w-full max-w-xl flex-col overflow-hidden rounded-[2rem] bg-background text-foreground [corner-shape:squircle]"
            >
              <div aria-hidden="true" onPointerDown={event => menuDrag.start(event)}
                className="grid h-10 shrink-0 touch-none cursor-grab place-items-center">
                <span className="h-1 w-10 rounded-full bg-foreground/20" />
              </div>
              <div className="overflow-y-auto overscroll-contain px-[clamp(1rem,5vw,2rem)] pb-6">
                <div className="pb-5">
                    {mobilePrimaryLinks.map((item, index) => {
                      const expanded = item.hasSubmenu && mobileSubmenu === item.submenuKey;
                      const active = mobileSubmenu ? expanded : item.hasSubmenu
                        ? item.items.some(link => isActive(link.href.split('?')[0]))
                        : isActive(item.href);
                      const label = (
                        <span className={`flex flex-1 flex-wrap gap-x-[0.21em] font-display text-[clamp(1.75rem,10.25vw,3.75rem)] leading-[1.2] tracking-[-0.045em] ${active ? 'italic' : ''}`}>
                          {item.title.split(' ').map((word, i) => (
                            <span key={word} className="-mx-[0.08em] overflow-hidden px-[0.08em]">
                              <motion.span
                                className="block"
                                initial={reduceMotion ? false : { y: '110%' }}
                                animate={{ y: 0 }}
                                transition={{ duration: 0.5, delay: 0.05 + index * 0.06 + i * 0.035, ease: EASE_LUXURY }}
                              >
                                {word}
                              </motion.span>
                            </span>
                          ))}
                        </span>
                      );
                      return (
                        <motion.div key={item.title}
                          initial={false}
                          animate={{ y: 0, opacity: mobileSubmenu && !expanded ? 0.55 : 1 }}
                          transition={{ duration: reduceMotion ? 0 : 0.3, delay: reduceMotion ? 0 : index * 0.035 }}>
                          {item.hasSubmenu ? (
                            <>
                              <button type="button" className={rowClass + " group"}
                                aria-expanded={expanded}
                                aria-controls={expanded ? item.submenuKey + '-links' : undefined}
                                onClick={() => setMobileSubmenu(expanded ? null : item.submenuKey)}>
                                {label}
                                <ChevronDownIcon size={21} strokeWidth={1.6} aria-hidden="true"
                                  className={expanded ? 'rotate-180 motion-safe:transition-transform' : 'motion-safe:transition-transform'} />
                              </button>
                              <AnimatePresence initial={false}>
                                {expanded && (
                                  <motion.div id={item.submenuKey + '-links'}
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: 'auto', opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    transition={{ duration: reduceMotion ? 0 : 0.26, ease: EASE_LUXURY }}
                                    className="overflow-hidden">
                                    <div className="grid grid-cols-2 gap-x-3 pb-4">
                                      {item.items.map(({ href, label }) => (
                                        <Link key={href} href={href} onClick={() => setMobileOpen(false)}
                                          className="flex min-h-11 items-center border-b border-foreground/10 text-sm font-medium text-foreground/80 active:text-foreground">
                                          {label}
                                        </Link>
                                      ))}
                                    </div>
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </>
                          ) : (
                            <Link href={item.href} className={rowClass}
                              aria-current={isActive(item.href) ? 'page' : undefined}
                              onPointerDown={item.href === '/editors-shelf' ? prewarmShelfAssets : undefined}
                              onFocus={item.href === '/editors-shelf' ? prewarmShelfAssets : undefined}
                              onClick={() => setMobileOpen(false)}>
                              {label}
                            </Link>
                          )}
                        </motion.div>
                      );
                    })}
                </div>
              {currentUser ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      {currentUser.image ? (
                        <img
                          src={getOptimizedAvatarUrl(currentUser.image, 80)}
                          alt={currentUser.name ?? 'Avatar'}
                          className="h-10 w-10 rounded-full object-cover"
                        />
                      ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-foreground text-sm font-bold text-background">
                          {(currentUser.name ?? currentUser.username ?? 'U')[0].toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-semibold text-foreground leading-tight">
                          {currentUser.name}
                        </p>
                        <p className="truncate text-[11px] font-mono text-muted-foreground tracking-wide mt-0.5">
                          @{currentUser.username}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Link
                        href="/workspace"
                        onClick={() => setMobileOpen(false)}
                        className="inline-flex min-h-11 items-center px-3.5 py-2 rounded-full bg-foreground text-background text-xs font-semibold hover:opacity-90 active:scale-95 transition-all shadow-sm"
                      >
                        Workspace
                      </Link>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 [&>*]:min-h-11 max-[360px]:[&_svg]:hidden">
                    <Link
                      href={currentUser?.username ? `/profile/${encodeURIComponent(currentUser.username)}` : "/profile"}
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center justify-center gap-2 py-2.5 rounded-xl bg-foreground/4 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
                    >
                      <UserIcon size={14} />
                      Profile
                    </Link>
                    <Link
                      href="/profile/issue-requests"
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center justify-center gap-2 py-2.5 rounded-xl bg-foreground/4 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
                    >
                      <BookMarkedIcon size={14} />
                      Loans
                    </Link>
                    <button
                      onClick={() => signOut({ callbackUrl: '/' })}
                      className="flex items-center justify-center gap-2 py-2.5 rounded-xl bg-red-500/10 text-xs font-medium text-red-500 hover:bg-red-500/20 transition-colors cursor-pointer"
                    >
                      <LogOutIcon size={14} />
                      Log out
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex gap-3 text-sm font-medium">
                  <Link href="/login" onClick={() => setMobileOpen(false)}
                    className="flex min-h-12 flex-1 items-center justify-center rounded-full border border-foreground/20">
                    Sign in
                  </Link>
                  <Link href="/register" onClick={() => setMobileOpen(false)}
                    className="flex min-h-12 flex-[1.5] items-center justify-center gap-2 rounded-full bg-foreground text-background">
                    Join Excelsior
                  </Link>
                </div>
              )}
              </div>
            </motion.nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

// ─── Helper Components ────────────────────────────────────────────────────────

function DropdownMenuLink({
  id,
  href,
  icon: Icon,
  label,
  hoveredId,
  setHoveredId,
  onClick,
}: {
  id: string;
  href: string;
  icon: LucideIcon;
  label: string;
  hoveredId: string | null;
  setHoveredId: (id: string | null) => void;
  onClick?: () => void;
}) {
  const isHovered = hoveredId === id;
  return (
    <Link
      href={href}
      onClick={onClick}
      onMouseEnter={() => setHoveredId(id)}
      className="relative flex items-center justify-between rounded-xl px-3.5 py-2.5 text-[13.5px] transition-colors duration-150"
    >
      {isHovered && (
        <motion.div
          layoutId="profile-sub-pill"
          className="absolute inset-0 z-0 rounded-xl bg-foreground/6 dark:bg-white/8 pointer-events-none"
          transition={SPRING_SUB}
        />
      )}

      <div className="relative z-10 flex items-center gap-3">
        <Icon
          size={16}
          strokeWidth={1.75}
          className={`transition-opacity duration-150 ${
            isHovered ? 'opacity-100 text-foreground' : 'opacity-70 text-muted-foreground'
          }`}
        />
        <span
          className={`transition-colors duration-150 ${
            isHovered ? 'text-foreground font-medium' : 'text-muted-foreground'
          }`}
        >
          {label}
        </span>
      </div>

      <ArrowUpRight
        size={14}
        className={`relative z-10 transition-all duration-150 ${
          isHovered
            ? 'opacity-100 translate-x-0 translate-y-0 text-foreground'
            : 'opacity-0 -translate-x-1 translate-y-1 text-muted-foreground'
        }`}
      />
    </Link>
  );
}
