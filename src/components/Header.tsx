import React, { useState, useRef, useEffect } from 'react';
import {
  Church,
  ChevronDown,
  Menu,
  X,
  LogOut,
  User,
  Calendar,
  Clock,
  Users,
  CheckSquare,
  MessageSquare,
  UserCheck,
  BookOpen,
  Settings as SettingsIcon,
  Home,
  StickyNote,
  Inbox,
  MessageSquarePlus,
  Sun,
  Moon,
  Facebook,
  Sparkles,
  Megaphone
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { HeaderLiveClock } from './HeaderLiveClock';
import { getValidAiStudioHref } from './GitHubAiNoticeBanner';
import { ColorScheme } from '../types';

interface HeaderProps {
  currentTab: string;
  onNavigate: (tab: string) => void;
  onOpenViewerNote?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ currentTab, onNavigate, onOpenViewerNote }) => {
  const { username, logout, isViewer, publicBranding } = useAuth();
  const { settings, updateSettings, viewerNotes } = useData();
  const newViewerNotesCount = isViewer ? 0 : viewerNotes.filter(n => n.status !== 'done').length;
  const displayChurchName = settings.churchName || publicBranding.churchName || 'Our Church';
  const rawFacebookLink = (settings.facebookLink || '').trim();
  const facebookHref = rawFacebookLink
    ? (/^https?:\/\//i.test(rawFacebookLink) ? rawFacebookLink : `https://${rawFacebookLink}`)
    : '';
  const aiStudioHref = !isViewer ? getValidAiStudioHref(settings.aiStudioLink) : '';

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [drawerMounted, setDrawerMounted] = useState(false);
  const [drawerVisible, setDrawerVisible] = useState(false);

  // Desktop dropdown states
  const [servicesDropdownOpen, setServicesDropdownOpen] = useState(false);
  const [peopleDropdownOpen, setPeopleDropdownOpen] = useState(false);
  const [tasksDropdownOpen, setTasksDropdownOpen] = useState(false);

  // Mobile accordion states
  const [mobileServicesExpanded, setMobileServicesExpanded] = useState(false);
  const [mobilePeopleExpanded, setMobilePeopleExpanded] = useState(false);
  const [mobileTasksExpanded, setMobileTasksExpanded] = useState(false);

  const servicesRef = useRef<HTMLDivElement>(null);
  const peopleRef = useRef<HTMLDivElement>(null);
  const tasksRef = useRef<HTMLDivElement>(null);

  // Close dropdowns on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (servicesRef.current && !servicesRef.current.contains(target)) {
        setServicesDropdownOpen(false);
      }
      if (peopleRef.current && !peopleRef.current.contains(target)) {
        setPeopleDropdownOpen(false);
      }
      if (tasksRef.current && !tasksRef.current.contains(target)) {
        setTasksDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Ensure Secretary mobile drawer closes if switching to Viewer mode
  useEffect(() => {
    if (isViewer) {
      setMobileMenuOpen(false);
    }
  }, [isViewer]);

  // Mount/unmount lifecycle for 250ms slide-in & slide-out drawer animation
  useEffect(() => {
    if (!isViewer && mobileMenuOpen) {
      setDrawerMounted(true);
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setDrawerVisible(true));
      });
      return () => {
        cancelAnimationFrame(raf1);
        if (raf2) cancelAnimationFrame(raf2);
      };
    }
    setDrawerVisible(false);
    const timer = setTimeout(() => setDrawerMounted(false), 260);
    return () => clearTimeout(timer);
  }, [mobileMenuOpen, isViewer]);

  // Escape key, page scroll lock, and desktop resize guard while mobile drawer is open
  useEffect(() => {
    if (isViewer || !mobileMenuOpen) return;

    const prevBodyOverflow = document.body.style.overflow;
    const prevDocOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };

    const mql = typeof window.matchMedia === 'function' ? window.matchMedia('(min-width: 1024px)') : null;
    const handleMediaChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setMobileMenuOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    if (mql?.addEventListener) {
      mql.addEventListener('change', handleMediaChange);
    }

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevDocOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      if (mql?.removeEventListener) {
        mql.removeEventListener('change', handleMediaChange);
      }
    };
  }, [mobileMenuOpen, isViewer]);

  const handleNavClick = (tab: string) => {
    onNavigate(tab);
    setMobileMenuOpen(false);
    setServicesDropdownOpen(false);
    setPeopleDropdownOpen(false);
    setTasksDropdownOpen(false);
  };

  const currentColorScheme: ColorScheme = settings.colorScheme === 'dark' ? 'dark' : 'light';

  const handleToggleViewerColorScheme = () => {
    const nextScheme: ColorScheme = currentColorScheme === 'dark' ? 'light' : 'dark';
    updateSettings({ colorScheme: nextScheme }).catch((err) => {
      console.warn('Viewer color scheme toggle warning:', err);
    });
  };

  // Group active checks
  const isServicesActive = isViewer
    ? currentTab === 'schedules'
    : currentTab === 'regular-services' || currentTab === 'schedules' || currentTab === 'announcements' || currentTab === 'portal-lessons';
  const isPeopleActive = currentTab === 'people-ministries' || currentTab === 'visitors';
  const isTasksActive =
    currentTab === 'tasks' ||
    currentTab === 'quick-notes' ||
    currentTab === 'viewer-notes' ||
    currentTab === 'forerunner-studio' ||
    currentTab === 'sunday-school';
  const isMessagingActive = currentTab === 'message-templates';

  const isOverHero = false;

  const headerClassName = !isViewer
    ? 'sticky top-0 z-40 w-full bg-surface border-b border-subtle shadow-xs select-none'
    : 'sticky top-0 z-40 w-full bg-surface text-main border-b border-subtle select-none';

  const viewerFocusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50';

  return (
    <>
    <header className={headerClassName}>
      <div
        className={`${
          isViewer ? 'max-w-[1100px] h-14 sm:h-16' : 'max-w-7xl h-16'
        } mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4`}
      >
        {/* Left: Church Logo and Name */}
        <button
          type="button"
          onClick={() => handleNavClick('home')}
          className={`flex items-center gap-2.5 sm:gap-3 cursor-pointer group text-left rounded-lg ${
            isViewer
              ? `shrink-0 min-h-[44px] pr-2 ${viewerFocusRing}`
              : 'min-w-0 flex-1 lg:flex-initial lg:shrink-0'
          }`}
        >
          {settings.churchLogo ? (
            <img
              src={settings.churchLogo}
              alt={displayChurchName}
              className="w-9 h-9 object-contain shrink-0"
            />
          ) : (
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center border transition-transform group-hover:scale-105 shrink-0 ${
                isOverHero
                  ? 'bg-white/15 text-white border-white/25'
                  : 'bg-accent-tint text-accent border-accent/20'
              }`}
            >
              <Church className="w-5 h-5" />
            </div>
          )}
          <div className="flex flex-col min-w-0">
            <span
              className={`font-semibold text-base sm:text-lg tracking-tight transition-colors ${
                isViewer ? 'line-clamp-1' : 'truncate'
              } ${
                isOverHero
                  ? 'text-white'
                  : 'text-main group-hover:text-accent'
              }`}
            >
              {displayChurchName}
            </span>
            <span className={`text-[11px] font-medium -mt-1 ${isViewer ? 'hidden sm:block' : 'hidden lg:block'} ${
              isViewer && isOverHero ? 'text-white/80' : 'text-mut'
            }`}>
              {isViewer ? 'Church Portal' : 'Secretary Companion'}
            </span>
          </div>
        </button>

        {/* Desktop Navigation */}
        <nav className={`relative hidden ${isViewer ? 'md:flex' : 'lg:flex'} items-center gap-1 text-sm font-medium`}>
          {/* 1. Home */}
          <button
            onClick={() => handleNavClick('home')}
            data-nav-active={currentTab === 'home' ? 'true' : undefined}
            className={`relative group px-3 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              isViewer ? `min-h-[44px] inline-flex items-center ${viewerFocusRing}` : 'py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40'
            } ${
              currentTab === 'home'
                ? isOverHero
                  ? 'bg-white/20 text-white font-semibold'
                  : 'bg-accent-tint text-accent font-semibold'
                : isOverHero
                  ? 'text-white/85 hover:text-white hover:bg-white/10'
                  : 'text-sec hover:text-main'
            }`}
          >
            <span>Home</span>
            <span className={`nav-underline-bar absolute bottom-0.5 left-1/2 -translate-x-1/2 h-[2px] rounded-full transition-all duration-150 ease-out w-0 group-hover:w-3/4 group-focus-visible:w-3/4 pointer-events-none ${isOverHero ? 'bg-white' : 'bg-accent'}`} />
          </button>

          {/* 2. Calendar */}
          <button
            onClick={() => handleNavClick('calendar')}
            data-nav-active={currentTab === 'calendar' ? 'true' : undefined}
            className={`relative group px-3 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              isViewer ? `min-h-[44px] inline-flex items-center ${viewerFocusRing}` : 'py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40'
            } ${
              currentTab === 'calendar'
                ? isOverHero
                  ? 'bg-white/20 text-white font-semibold'
                  : 'bg-accent-tint text-accent font-semibold'
                : isOverHero
                  ? 'text-white/85 hover:text-white hover:bg-white/10'
                  : 'text-sec hover:text-main'
            }`}
          >
            <span>Calendar</span>
            <span className={`nav-underline-bar absolute bottom-0.5 left-1/2 -translate-x-1/2 h-[2px] rounded-full transition-all duration-150 ease-out w-0 group-hover:w-3/4 group-focus-visible:w-3/4 pointer-events-none ${isOverHero ? 'bg-white' : 'bg-accent'}`} />
          </button>

          {/* 3. Schedules (Viewer plain link) / Programs Dropdown (Secretary) */}
          {isViewer ? (
            <button
              onClick={() => handleNavClick('schedules')}
              data-nav-active={currentTab === 'schedules' ? 'true' : undefined}
              className={`relative group px-3 min-h-[44px] inline-flex items-center rounded-lg transition-colors whitespace-nowrap ${viewerFocusRing} cursor-pointer ${
                currentTab === 'schedules'
                  ? isOverHero
                    ? 'bg-white/20 text-white font-semibold'
                    : 'bg-accent-tint text-accent font-semibold'
                  : isOverHero
                    ? 'text-white/85 hover:text-white hover:bg-white/10'
                    : 'text-sec hover:text-main'
              }`}
            >
              <span>Schedules</span>
              <span className={`nav-underline-bar absolute bottom-0.5 left-1/2 -translate-x-1/2 h-[2px] rounded-full transition-all duration-150 ease-out w-0 group-hover:w-3/4 group-focus-visible:w-3/4 pointer-events-none ${isOverHero ? 'bg-white' : 'bg-accent'}`} />
            </button>
          ) : (
            <div className="relative" ref={servicesRef}>
              <button
                onClick={() => {
                  setServicesDropdownOpen(!servicesDropdownOpen);
                  setPeopleDropdownOpen(false);
                  setTasksDropdownOpen(false);
                }}
                data-nav-active={isServicesActive ? 'true' : undefined}
                className={`relative group flex items-center gap-1 px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 cursor-pointer ${
                  isServicesActive
                    ? 'bg-accent-tint text-accent font-semibold'
                    : 'text-sec hover:text-main'
                }`}
              >
                <span>Programs</span>
                <ChevronDown className={`w-4 h-4 transition-transform duration-150 ${servicesDropdownOpen ? 'rotate-180' : ''}`} />
                <span className="nav-underline-bar absolute bottom-0.5 left-1/2 -translate-x-1/2 h-[2px] bg-accent rounded-full transition-all duration-150 ease-out w-0 group-hover:w-3/4 group-focus-visible:w-3/4 pointer-events-none" />
              </button>

              {servicesDropdownOpen && (
                <div className="absolute left-0 mt-1.5 w-52 rounded-xl bg-surface border border-subtle shadow-dropdown py-1.5 z-50 motion-dropdown-in">
                  <button
                    onClick={() => handleNavClick('regular-services')}
                    className={`w-full text-left px-4 py-2 text-sm flex items-center gap-2.5 transition-colors cursor-pointer ${
                      currentTab === 'regular-services'
                        ? 'bg-accent-tint text-accent font-semibold'
                        : 'text-sec hover:text-main hover:bg-surface-hover'
                    }`}
                  >
                    <Clock className="w-4 h-4 text-accent" />
                    <span>Services & Activities</span>
                  </button>
                  <button
                    onClick={() => handleNavClick('schedules')}
                    className={`w-full text-left px-4 py-2 text-sm flex items-center gap-2.5 transition-colors cursor-pointer ${
                      currentTab === 'schedules'
                        ? 'bg-accent-tint text-accent font-semibold'
                        : 'text-sec hover:text-main hover:bg-surface-hover'
                    }`}
                  >
                    <Calendar className="w-4 h-4 text-accent" />
                    <span>Schedules</span>
                  </button>
                  <button
                    onClick={() => handleNavClick('announcements')}
                    className={`w-full text-left px-4 py-2 text-sm flex items-center gap-2.5 transition-colors cursor-pointer ${
                      currentTab === 'announcements'
                        ? 'bg-accent-tint text-accent font-semibold'
                        : 'text-sec hover:text-main hover:bg-surface-hover'
                    }`}
                  >
                    <Megaphone className="w-4 h-4 text-accent" />
                    <span>Announcements</span>
                  </button>
                  <button
                    onClick={() => handleNavClick('portal-lessons')}
                    className={`w-full text-left px-4 py-2 text-sm flex items-center gap-2.5 transition-colors cursor-pointer ${
                      currentTab === 'portal-lessons'
                        ? 'bg-accent-tint text-accent font-semibold'
                        : 'text-sec hover:text-main hover:bg-surface-hover'
                    }`}
                  >
                    <BookOpen className="w-4 h-4 text-accent" />
                    <span>Lessons</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 4. Ministries (Viewer direct link; Secretary Directory dropdown) */}
          {isViewer ? (
            <button
              onClick={() => handleNavClick('ministries')}
              data-nav-active={currentTab === 'ministries' ? 'true' : undefined}
              className={`relative group px-3 min-h-[44px] inline-flex items-center rounded-lg transition-colors whitespace-nowrap ${viewerFocusRing} cursor-pointer ${
                currentTab === 'ministries'
                  ? isOverHero
                    ? 'bg-white/20 text-white font-semibold'
                    : 'bg-accent-tint text-accent font-semibold'
                  : isOverHero
                    ? 'text-white/85 hover:text-white hover:bg-white/10'
                    : 'text-sec hover:text-main'
              }`}
            >
              <span>Ministries</span>
              <span className={`nav-underline-bar absolute bottom-0.5 left-1/2 -translate-x-1/2 h-[2px] rounded-full transition-all duration-150 ease-out w-0 group-hover:w-3/4 group-focus-visible:w-3/4 pointer-events-none ${isOverHero ? 'bg-white' : 'bg-accent'}`} />
            </button>
          ) : (
            <div className="relative" ref={peopleRef}>
              <button
                onClick={() => {
                  setPeopleDropdownOpen(!peopleDropdownOpen);
                  setServicesDropdownOpen(false);
                  setTasksDropdownOpen(false);
                }}
                className={`relative group flex items-center gap-1 px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 cursor-pointer ${
                  isPeopleActive
                    ? 'bg-accent-tint text-accent font-semibold'
                    : 'text-sec hover:text-main'
                }`}
              >
                <span>Directory</span>
                <ChevronDown className={`w-4 h-4 transition-transform duration-150 ${peopleDropdownOpen ? 'rotate-180' : ''}`} />
                <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 h-[2px] bg-accent rounded-full transition-all duration-150 ease-out w-0 group-hover:w-3/4 group-focus-visible:w-3/4 pointer-events-none" />
              </button>

              {peopleDropdownOpen && (
                <div className="absolute left-0 mt-1.5 w-52 rounded-xl bg-surface border border-subtle shadow-dropdown py-1.5 z-50 motion-dropdown-in">
                  <button
                    onClick={() => handleNavClick('people-ministries')}
                    className={`w-full text-left px-4 py-2 text-sm flex items-center gap-2.5 transition-colors cursor-pointer ${
                      currentTab === 'people-ministries'
                        ? 'bg-accent-tint text-accent font-semibold'
                        : 'text-sec hover:text-main hover:bg-surface-hover'
                    }`}
                  >
                    <Users className="w-4 h-4 text-accent" />
                    <span>Members & Ministries</span>
                  </button>
                  <button
                    onClick={() => handleNavClick('visitors')}
                    className={`w-full text-left px-4 py-2 text-sm flex items-center gap-2.5 transition-colors cursor-pointer ${
                      currentTab === 'visitors'
                        ? 'bg-accent-tint text-accent font-semibold'
                        : 'text-sec hover:text-main hover:bg-surface-hover'
                    }`}
                  >
                    <UserCheck className="w-4 h-4 text-accent" />
                    <span>Visitors</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 5. Tasks Dropdown (Secretary only) */}
          {!isViewer && (
            <div className="relative" ref={tasksRef}>
              <button
                onClick={() => {
                  setTasksDropdownOpen(!tasksDropdownOpen);
                  setServicesDropdownOpen(false);
                  setPeopleDropdownOpen(false);
                }}
                className={`relative group flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 cursor-pointer ${
                  isTasksActive
                    ? 'bg-accent-tint text-accent font-semibold'
                    : 'text-sec hover:text-main'
                }`}
              >
                <span>Tasks</span>
                {newViewerNotesCount > 0 && (
                  <span
                    className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-accent text-accent-contrast tabular-nums leading-none"
                    title={`${newViewerNotesCount} new viewer note${newViewerNotesCount === 1 ? '' : 's'}`}
                  >
                    {newViewerNotesCount}
                  </span>
                )}
                <ChevronDown className={`w-4 h-4 transition-transform duration-150 ${tasksDropdownOpen ? 'rotate-180' : ''}`} />
                <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 h-[2px] bg-accent rounded-full transition-all duration-150 ease-out w-0 group-hover:w-3/4 group-focus-visible:w-3/4 pointer-events-none" />
              </button>

              {tasksDropdownOpen && (
                <div className="absolute left-0 mt-1.5 w-56 rounded-xl bg-surface border border-subtle shadow-dropdown py-1.5 z-50 motion-dropdown-in">
                  <button
                    onClick={() => handleNavClick('tasks')}
                    className={`w-full text-left px-4 py-2 text-sm flex items-center gap-2.5 transition-colors cursor-pointer ${
                      currentTab === 'tasks'
                        ? 'bg-accent-tint text-accent font-semibold'
                        : 'text-sec hover:text-main hover:bg-surface-hover'
                    }`}
                  >
                    <CheckSquare className="w-4 h-4 text-accent" />
                    <span>Tasks</span>
                  </button>
                  <button
                    onClick={() => handleNavClick('quick-notes')}
                    className={`w-full text-left px-4 py-2 text-sm flex items-center gap-2.5 transition-colors cursor-pointer ${
                      currentTab === 'quick-notes'
                        ? 'bg-accent-tint text-accent font-semibold'
                        : 'text-sec hover:text-main hover:bg-surface-hover'
                    }`}
                  >
                    <StickyNote className="w-4 h-4 text-accent" />
                    <span>Quick Notes</span>
                  </button>
                  <button
                    onClick={() => handleNavClick('viewer-notes')}
                    className={`w-full text-left px-4 py-2 text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      currentTab === 'viewer-notes'
                        ? 'bg-accent-tint text-accent font-semibold'
                        : 'text-sec hover:text-main hover:bg-surface-hover'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Inbox className="w-4 h-4 text-accent" />
                      <span>Viewer Notes</span>
                    </span>
                    {newViewerNotesCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-accent text-accent-contrast tabular-nums leading-none">
                        {newViewerNotesCount}
                      </span>
                    )}
                  </button>
                  <button
                    onClick={() => handleNavClick('forerunner-studio')}
                    className={`w-full text-left px-4 py-2 text-sm flex items-center gap-2.5 transition-colors cursor-pointer ${
                      currentTab === 'forerunner-studio' || currentTab === 'sunday-school'
                        ? 'bg-accent-tint text-accent font-semibold'
                        : 'text-sec hover:text-main hover:bg-surface-hover'
                    }`}
                  >
                    <BookOpen className="w-4 h-4 text-accent" />
                    <span>Forerunner Studio</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 6. Messaging (Secretary only) */}
          {!isViewer && (
            <button
              onClick={() => handleNavClick('message-templates')}
              className={`relative group px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 cursor-pointer ${
                isMessagingActive
                  ? 'bg-accent-tint text-accent font-semibold'
                  : 'text-sec hover:text-main'
              }`}
            >
              <span>Messaging</span>
              <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 h-[2px] bg-accent rounded-full transition-all duration-150 ease-out w-0 group-hover:w-3/4 group-focus-visible:w-3/4 pointer-events-none" />
            </button>
          )}
          {/* 5. Lessons (Viewer only) */}
          {isViewer && (
            <button
              onClick={() => handleNavClick('lessons')}
              data-nav-active={currentTab === 'lessons' ? 'true' : undefined}
              className={`relative group px-3 min-h-[44px] inline-flex items-center rounded-lg transition-colors whitespace-nowrap ${viewerFocusRing} cursor-pointer ${
                currentTab === 'lessons'
                  ? isOverHero
                    ? 'bg-white/20 text-white font-semibold'
                    : 'bg-accent-tint text-accent font-semibold'
                  : isOverHero
                    ? 'text-white/85 hover:text-white hover:bg-white/10'
                    : 'text-sec hover:text-main'
              }`}
            >
              <span>Lessons</span>
              <span className={`nav-underline-bar absolute bottom-0.5 left-1/2 -translate-x-1/2 h-[2px] rounded-full transition-all duration-150 ease-out w-0 group-hover:w-3/4 group-focus-visible:w-3/4 pointer-events-none ${isOverHero ? 'bg-white' : 'bg-accent'}`} />
            </button>
          )}
          {/* Viewer sliding active nav underline (CSS anchor-positioned inside .viewer-motion) */}
          <span aria-hidden="true" className="viewer-nav-indicator" />
        </nav>

        {/* Right side: Live Header Clock, Settings (Secretary), User/Logout */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {/* Header Date and Time (Live isolated component) */}
          {isViewer ? (
            <HeaderLiveClock overHero={isOverHero} />
          ) : (
            <div className="hidden lg:flex items-center">
              <HeaderLiveClock overHero={isOverHero} />
            </div>
          )}

          {/* Viewer: Send a Note button (desktop/tablet header) */}
          {isViewer && onOpenViewerNote && (
            <button
              type="button"
              onClick={onOpenViewerNote}
              className={`hidden md:inline-flex items-center gap-1.5 px-3.5 min-h-[44px] rounded-lg bg-accent hover:bg-accent-hover text-accent-contrast text-xs font-semibold transition-colors cursor-pointer shrink-0 ${viewerFocusRing}`}
              title="Send a Note"
            >
              <MessageSquarePlus className="w-3.5 h-3.5 shrink-0" />
              <span>Send a Note</span>
            </button>
          )}

          {/* Viewer: Facebook icon button */}
          {isViewer && facebookHref && (
            <a
              href={facebookHref}
              target="_blank"
              rel="noopener noreferrer"
              className={`w-11 h-11 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0 ${viewerFocusRing} ${
                isOverHero
                  ? 'text-white/90 hover:text-white hover:bg-white/15'
                  : 'text-sec hover:text-accent hover:bg-surface-hover'
              }`}
              title="Facebook"
              aria-label="Facebook"
            >
              <Facebook className="w-4 h-4" />
            </a>
          )}

          {/* Viewer: Single dark/light mode toggle */}
          {isViewer && (
            <button
              type="button"
              onClick={handleToggleViewerColorScheme}
              className={`w-11 h-11 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0 ${viewerFocusRing} ${
                isOverHero
                  ? 'text-white/90 hover:text-white hover:bg-white/15'
                  : 'text-sec hover:text-main hover:bg-surface-hover'
              }`}
              title={currentColorScheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label={currentColorScheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-pressed={currentColorScheme === 'dark'}
            >
              {currentColorScheme === 'dark' ? (
                <Sun className="w-[18px] h-[18px]" />
              ) : (
                <Moon className="w-[18px] h-[18px]" />
              )}
            </button>
          )}

          {/* Secretary: Facebook & Google AI Studio icon buttons just before Settings (Desktop only) */}
          {!isViewer && facebookHref && (
            <a
              href={facebookHref}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden lg:flex w-8 h-8 rounded-full items-center justify-center text-sec hover:text-accent hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 transition-colors cursor-pointer shrink-0"
              title="Facebook"
              aria-label="Facebook"
            >
              <Facebook className="w-4 h-4" />
            </a>
          )}
          {!isViewer && aiStudioHref && (
            <a
              href={aiStudioHref}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden lg:flex w-8 h-8 rounded-full items-center justify-center text-sec hover:text-accent hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 transition-colors cursor-pointer shrink-0"
              title="Open Google AI Studio"
              aria-label="Open Google AI Studio"
            >
              <Sparkles className="w-4 h-4" />
            </a>
          )}

          {/* 7. Settings Icon (Secretary Desktop only) */}
          {!isViewer && (
            <button
              onClick={() => handleNavClick('settings')}
              className={`hidden lg:inline-flex items-center justify-center relative group p-2 rounded-lg transition-colors text-sec hover:text-main hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 cursor-pointer ${
                currentTab === 'settings' ? 'bg-accent-tint text-accent' : ''
              }`}
              title="Settings"
              aria-label="Settings"
            >
              <SettingsIcon className="w-4 h-4" />
              <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 h-[2px] bg-accent rounded-full transition-all duration-150 ease-out w-0 group-hover:w-3/4 group-focus-visible:w-3/4 pointer-events-none" />
            </button>
          )}

          {/* User Profile / Visible Log out (Secretary Desktop only) */}
          {!isViewer && (
            <div className="hidden lg:flex pl-2 ml-1 border-l border-subtle items-center gap-2">
              <span className="text-xs text-sec font-medium max-w-[90px] truncate" title={username}>
                {username}
              </span>
              <button
                onClick={logout}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-sec hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors flex items-center gap-1.5 cursor-pointer"
                title="Log out"
                aria-label="Log out"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Log out</span>
              </button>
            </div>
          )}

          {/* Mobile menu trigger (Secretary only; Viewers use bottom navigation bar) */}
          {!isViewer && (
            <div className="flex lg:hidden items-center">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="min-w-[44px] min-h-[44px] -mr-2 p-2 rounded-lg text-sec hover:text-main hover:bg-surface-hover transition-colors flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={mobileMenuOpen}
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>

    {/* Mobile Sliding Side Panel Menu (Secretary only) */}
    {!isViewer && drawerMounted && (
      <>
        {/* Dim backdrop covering the rest of the page below top bar */}
        <div
          aria-hidden="true"
          onClick={() => setMobileMenuOpen(false)}
          className={`fixed inset-x-0 top-[65px] bottom-0 z-40 lg:hidden bg-black/45 secretary-drawer-backdrop ${
            drawerVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        />

        {/* Sliding Right Side Panel */}
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          data-open={drawerVisible ? 'true' : 'false'}
          className={`fixed top-[65px] right-0 bottom-0 z-40 lg:hidden w-[clamp(240px,55vw,320px)] bg-surface border-l border-subtle shadow-2xl flex flex-col overflow-y-auto secretary-drawer-panel select-none ${
            drawerVisible ? '' : 'pointer-events-none'
          }`}
        >
          <nav className="p-3 space-y-1 flex-1">
            {/* Mobile 1. Home */}
            <button
              type="button"
              onClick={() => handleNavClick('home')}
              className={`w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                currentTab === 'home' ? 'bg-accent-tint text-accent font-semibold' : 'text-sec hover:text-main hover:bg-surface-hover'
              }`}
            >
              <Home className="w-4 h-4 shrink-0" />
              <span>Home</span>
            </button>

            {/* Mobile 2. Calendar */}
            <button
              type="button"
              onClick={() => handleNavClick('calendar')}
              className={`w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                currentTab === 'calendar' ? 'bg-accent-tint text-accent font-semibold' : 'text-sec hover:text-main hover:bg-surface-hover'
              }`}
            >
              <Calendar className="w-4 h-4 shrink-0" />
              <span>Calendar</span>
            </button>

            {/* Mobile 3. Programs */}
            <div>
              <button
                type="button"
                onClick={() => setMobileServicesExpanded(!mobileServicesExpanded)}
                aria-expanded={mobileServicesExpanded}
                className={`w-full min-h-[44px] flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  isServicesActive ? 'bg-accent-tint text-accent font-semibold' : 'text-sec hover:text-main hover:bg-surface-hover'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>Programs</span>
                </span>
                <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${mobileServicesExpanded ? 'rotate-180' : ''}`} />
              </button>
              {mobileServicesExpanded && (
                <div className="pl-7 pr-1 py-1 space-y-1">
                  <button
                    type="button"
                    onClick={() => handleNavClick('regular-services')}
                    className={`w-full min-h-[44px] text-left px-3 py-2 rounded-lg text-sm flex items-center gap-2.5 transition-colors cursor-pointer ${
                      currentTab === 'regular-services' ? 'text-accent font-semibold bg-accent-tint/50' : 'text-sec hover:text-main hover:bg-surface-hover'
                    }`}
                  >
                    <Clock className="w-4 h-4 text-accent shrink-0" />
                    <span>Services & Activities</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick('schedules')}
                    className={`w-full min-h-[44px] text-left px-3 py-2 rounded-lg text-sm flex items-center gap-2.5 transition-colors cursor-pointer ${
                      currentTab === 'schedules' ? 'text-accent font-semibold bg-accent-tint/50' : 'text-sec hover:text-main hover:bg-surface-hover'
                    }`}
                  >
                    <Calendar className="w-4 h-4 text-accent shrink-0" />
                    <span>Schedules</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick('announcements')}
                    className={`w-full min-h-[44px] text-left px-3 py-2 rounded-lg text-sm flex items-center gap-2.5 transition-colors cursor-pointer ${
                      currentTab === 'announcements' ? 'text-accent font-semibold bg-accent-tint/50' : 'text-sec hover:text-main hover:bg-surface-hover'
                    }`}
                  >
                    <Megaphone className="w-4 h-4 text-accent shrink-0" />
                    <span>Announcements</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick('portal-lessons')}
                    className={`w-full min-h-[44px] text-left px-3 py-2 rounded-lg text-sm flex items-center gap-2.5 transition-colors cursor-pointer ${
                      currentTab === 'portal-lessons' ? 'text-accent font-semibold bg-accent-tint/50' : 'text-sec hover:text-main hover:bg-surface-hover'
                    }`}
                  >
                    <BookOpen className="w-4 h-4 text-accent shrink-0" />
                    <span>Lessons</span>
                  </button>
                </div>
              )}
            </div>

            {/* Mobile 4. Directory */}
            <div>
              <button
                type="button"
                onClick={() => setMobilePeopleExpanded(!mobilePeopleExpanded)}
                aria-expanded={mobilePeopleExpanded}
                className={`w-full min-h-[44px] flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  isPeopleActive ? 'bg-accent-tint text-accent font-semibold' : 'text-sec hover:text-main hover:bg-surface-hover'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Users className="w-4 h-4 shrink-0" />
                  <span>Directory</span>
                </span>
                <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${mobilePeopleExpanded ? 'rotate-180' : ''}`} />
              </button>
              {mobilePeopleExpanded && (
                <div className="pl-7 pr-1 py-1 space-y-1">
                  <button
                    type="button"
                    onClick={() => handleNavClick('people-ministries')}
                    className={`w-full min-h-[44px] text-left px-3 py-2 rounded-lg text-sm flex items-center gap-2.5 transition-colors cursor-pointer ${
                      currentTab === 'people-ministries' ? 'text-accent font-semibold bg-accent-tint/50' : 'text-sec hover:text-main hover:bg-surface-hover'
                    }`}
                  >
                    <Users className="w-4 h-4 text-accent shrink-0" />
                    <span>Members & Ministries</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick('visitors')}
                    className={`w-full min-h-[44px] text-left px-3 py-2 rounded-lg text-sm flex items-center gap-2.5 transition-colors cursor-pointer ${
                      currentTab === 'visitors' ? 'text-accent font-semibold bg-accent-tint/50' : 'text-sec hover:text-main hover:bg-surface-hover'
                    }`}
                  >
                    <UserCheck className="w-4 h-4 text-accent shrink-0" />
                    <span>Visitors</span>
                  </button>
                </div>
              )}
            </div>

            {/* Mobile 5. Tasks */}
            <div>
              <button
                type="button"
                onClick={() => setMobileTasksExpanded(!mobileTasksExpanded)}
                aria-expanded={mobileTasksExpanded}
                className={`w-full min-h-[44px] flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  isTasksActive ? 'bg-accent-tint text-accent font-semibold' : 'text-sec hover:text-main hover:bg-surface-hover'
                }`}
              >
                <span className="flex items-center gap-3">
                  <CheckSquare className="w-4 h-4 shrink-0" />
                  <span>Tasks</span>
                  {newViewerNotesCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-accent text-accent-contrast tabular-nums leading-none">
                      {newViewerNotesCount}
                    </span>
                  )}
                </span>
                <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${mobileTasksExpanded ? 'rotate-180' : ''}`} />
              </button>
              {mobileTasksExpanded && (
                <div className="pl-7 pr-1 py-1 space-y-1">
                  <button
                    type="button"
                    onClick={() => handleNavClick('tasks')}
                    className={`w-full min-h-[44px] text-left px-3 py-2 rounded-lg text-sm flex items-center gap-2.5 transition-colors cursor-pointer ${
                      currentTab === 'tasks'
                        ? 'bg-accent-tint/50 text-accent font-semibold'
                        : 'text-sec hover:text-main hover:bg-surface-hover'
                    }`}
                  >
                    <CheckSquare className="w-4 h-4 text-accent shrink-0" />
                    <span>Tasks</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick('quick-notes')}
                    className={`w-full min-h-[44px] text-left px-3 py-2 rounded-lg text-sm flex items-center gap-2.5 transition-colors cursor-pointer ${
                      currentTab === 'quick-notes'
                        ? 'bg-accent-tint/50 text-accent font-semibold'
                        : 'text-sec hover:text-main hover:bg-surface-hover'
                    }`}
                  >
                    <StickyNote className="w-4 h-4 text-accent shrink-0" />
                    <span>Quick Notes</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick('viewer-notes')}
                    className={`w-full min-h-[44px] text-left px-3 py-2 rounded-lg text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      currentTab === 'viewer-notes'
                        ? 'bg-accent-tint/50 text-accent font-semibold'
                        : 'text-sec hover:text-main hover:bg-surface-hover'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Inbox className="w-4 h-4 text-accent shrink-0" />
                      <span>Viewer Notes</span>
                    </span>
                    {newViewerNotesCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-accent text-accent-contrast tabular-nums leading-none">
                        {newViewerNotesCount}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNavClick('forerunner-studio')}
                    className={`w-full min-h-[44px] text-left px-3 py-2 rounded-lg text-sm flex items-center gap-2.5 transition-colors cursor-pointer ${
                      currentTab === 'forerunner-studio' || currentTab === 'sunday-school'
                        ? 'bg-accent-tint/50 text-accent font-semibold'
                        : 'text-sec hover:text-main hover:bg-surface-hover'
                    }`}
                  >
                    <BookOpen className="w-4 h-4 text-accent shrink-0" />
                    <span>Forerunner Studio</span>
                  </button>
                </div>
              )}
            </div>

            {/* Mobile 6. Messaging */}
            <button
              type="button"
              onClick={() => handleNavClick('message-templates')}
              className={`w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                isMessagingActive ? 'bg-accent-tint text-accent font-semibold' : 'text-sec hover:text-main hover:bg-surface-hover'
              }`}
            >
              <MessageSquare className="w-4 h-4 shrink-0" />
              <span>Messaging</span>
            </button>
          </nav>

          {/* Bottom Utility Icons Row + Stacked Account & Log out */}
          <div className="mt-auto p-3 pt-3 border-t border-subtle space-y-3">
            {/* One row of utility icon buttons: Facebook, Google AI Studio, Settings */}
            <div className="flex items-center gap-2">
              {facebookHref && (
                <a
                  href={facebookHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-w-[44px] min-h-[44px] rounded-lg flex items-center justify-center text-sec hover:text-accent hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 transition-colors cursor-pointer"
                  title="Facebook"
                  aria-label="Facebook"
                >
                  <Facebook className="w-[18px] h-[18px]" />
                </a>
              )}
              {aiStudioHref && (
                <a
                  href={aiStudioHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-w-[44px] min-h-[44px] rounded-lg flex items-center justify-center text-sec hover:text-accent hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 transition-colors cursor-pointer"
                  title="Open Google AI Studio"
                  aria-label="Open Google AI Studio"
                >
                  <Sparkles className="w-[18px] h-[18px]" />
                </a>
              )}
              <button
                type="button"
                onClick={() => handleNavClick('settings')}
                className={`min-w-[44px] min-h-[44px] rounded-lg flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 cursor-pointer ${
                  currentTab === 'settings'
                    ? 'bg-accent-tint text-accent'
                    : 'text-sec hover:text-main hover:bg-surface-hover'
                }`}
                title="Settings"
                aria-label="Settings"
              >
                <SettingsIcon className="w-[18px] h-[18px]" />
              </button>
            </div>

            {/* Signed-in username and Log out button stacked */}
            <div className="pt-2.5 border-t border-subtle flex flex-col gap-2">
              <div className="flex items-center gap-2 px-1 min-w-0">
                <User className="w-4 h-4 text-sec shrink-0" />
                <span className="text-sm font-medium text-main truncate" title={username}>
                  {username}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  logout();
                }}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 text-sm font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 rounded-lg hover:bg-red-100 dark:hover:bg-red-950/60 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Log out</span>
              </button>
            </div>
          </div>
        </aside>
      </>
    )}
    </>
  );
};
