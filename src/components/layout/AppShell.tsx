import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Search,
  ShieldCheck,
  Moon,
  Sun,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Heart,
  MessageSquarePlus,
  Home,
  FileText,
  QrCode,
  Film,
  Image as ImageIcon,
  Share2,
  Palette,
  Type,
  Code2,
  Lock,
  Binary,
  Calculator,
  Sparkles,
} from 'lucide-react';
import { CATEGORIES, TOOLS, type ToolCategoryId } from '../../data/tools';
import { BrandBloomIcon, FloralBackdrop } from './FloralBackdrop';
import { CommandPalette } from './CommandPalette';
import { PrivacyModal } from './PrivacyModal';

const CAT_ICONS: Record<Exclude<ToolCategoryId, 'featured'>, typeof FileText> = {
  pdf: FileText,
  'floral-qr': QrCode,
  media: Film,
  image: ImageIcon,
  social: Share2,
  colour: Palette,
  text: Type,
  dev: Code2,
  security: Lock,
  codes: Binary,
  calc: Calculator,
  linguistics: Sparkles,
};

interface AppShellProps {
  children: React.ReactNode;
  activeCategory?: string;
  onSelectCategory?: (cat: string) => void;
}

export function AppShell({ children, activeCategory, onSelectCategory }: AppShellProps) {
  const location = useLocation();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [privacyTab, setPrivacyTab] = useState<'privacy' | 'feedback'>('privacy');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'light';
    const saved = localStorage.getItem('nuelz-theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('nuelz-theme', theme);
  }, [theme]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (e.key === 'Escape' && mobileOpen) {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  const isHome = location.pathname === '/';

  const navContent = (collapsed: boolean) => (
    <div className="flex flex-col h-full">
      <div className="p-3 space-y-1">
        <Link
          to="/"
          onClick={() => onSelectCategory?.('all')}
          aria-label="Beranda Nuelz Toolz"
          className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
            isHome && (!activeCategory || activeCategory === 'all')
              ? 'bg-[var(--berry)] text-white shadow-sm'
              : 'text-[var(--ink)] hover:bg-[var(--petal)]/30'
          }`}
        >
          <Home className="w-4 h-4 shrink-0" aria-hidden="true" />
          {!collapsed && <span className="truncate">Semua Alat ({TOOLS.length})</span>}
        </Link>

        <Link
          to="/tool/pdf-edit"
          aria-label="Edit PDF Studio"
          className={`flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
            location.pathname === '/tool/pdf-edit'
              ? 'bg-[var(--terracotta)] text-white'
              : 'text-[var(--ink)] hover:bg-[var(--petal)]/30'
          }`}
        >
          <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
          {!collapsed && <span className="truncate">Edit PDF Studio</span>}
        </Link>

        <Link
          to="/tool/floral-qr"
          aria-label="Floral 3D QR Garden"
          className={`flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
            location.pathname === '/tool/floral-qr'
              ? 'bg-[var(--tulip)] text-white'
              : 'text-[var(--ink)] hover:bg-[var(--petal)]/30'
          }`}
        >
          <QrCode className="w-4 h-4 shrink-0" aria-hidden="true" />
          {!collapsed && <span className="truncate">Floral 3D QR Mawar</span>}
        </Link>
      </div>

      {!collapsed && (
        <div className="px-4 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-subtle)]">
          Kategori
        </div>
      )}

      <nav aria-label="Kategori alat" className="flex-1 overflow-y-auto px-3 pb-4 space-y-0.5">
        {CATEGORIES.map((cat) => {
          const Icon = CAT_ICONS[cat.id as Exclude<ToolCategoryId, 'featured'>];
          const count = TOOLS.filter((t) => t.category === cat.id).length;
          const isCurrent = isHome && activeCategory === cat.id;
          return (
            <Link
              key={cat.id}
              to={`/?category=${cat.id}`}
              onClick={() => onSelectCategory?.(cat.id)}
              aria-label={cat.label}
              title={collapsed ? cat.label : undefined}
              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-sm transition-colors ${
                isCurrent
                  ? 'bg-[var(--berry)]/15 text-[var(--berry)] font-semibold'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--petal)]/25'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" style={{ color: isCurrent ? 'var(--berry)' : cat.accent }} aria-hidden="true" />
                {!collapsed && <span className="truncate">{cat.shortLabel}</span>}
              </span>
              {!collapsed && (
                <span className="text-[11px] px-1.5 py-0.5 rounded-md bg-black/5 dark:bg-white/10 text-[var(--ink-subtle)]">
                  {count}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[var(--glass-border)] space-y-1">
        <button
          type="button"
          onClick={() => {
            setPrivacyTab('privacy');
            setPrivacyOpen(true);
          }}
          aria-label="Disclaimer Privasi"
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[var(--sage-ink)] bg-[var(--sage)]/15 hover:bg-[var(--sage)]/25 transition-colors"
        >
          <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
          {!collapsed && <span className="truncate">Zero File Storage</span>}
        </button>
        {!collapsed && (
          <button
            type="button"
            onClick={() => {
              setPrivacyTab('feedback');
              setPrivacyOpen(true);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--petal)]/25 transition-colors"
          >
            <MessageSquarePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Kirim Saran / Request</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col">
      <a
        href="#main-content"
        className="visually-hidden fixed top-3 left-3 z-50 px-4 py-2 rounded-xl bg-[var(--berry)] text-white font-semibold"
      >
        Lompat ke konten utama
      </a>

      <FloralBackdrop />

      {/* Top Glass Header */}
      <header className="sticky top-0 z-30 glass-strong border-x-0 border-t-0">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5 h-15 sm:h-16 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu navigasi"
              aria-expanded={mobileOpen}
              className="lg:hidden w-10 h-10 inline-flex items-center justify-center rounded-xl hover:bg-[var(--petal)]/30 text-[var(--ink)] shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? 'Perlebar sidebar' : 'Perkecil sidebar'}
              aria-expanded={!sidebarCollapsed}
              className="hidden lg:inline-flex w-9 h-9 items-center justify-center rounded-xl hover:bg-[var(--petal)]/30 text-[var(--ink-muted)] shrink-0"
            >
              {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>

            <Link to="/" onClick={() => onSelectCategory?.('all')} className="flex items-center gap-2 shrink-0">
              <BrandBloomIcon className="w-7 h-7 sm:w-8 sm:h-8 shrink-0" />
              <span className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)] whitespace-nowrap">
                Nuelz Toolz
              </span>
            </Link>
          </div>

          {/* Desktop & Tablet Search Pill */}
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            className="hidden md:flex flex-1 min-w-0 max-w-md items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-[var(--surface-solid)]/85 border border-[var(--glass-border)] text-sm text-[var(--ink-muted)] hover:border-[var(--berry)] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Search className="w-4 h-4 text-[var(--berry)] shrink-0" aria-hidden="true" />
              <span className="truncate">Cari {TOOLS.length} alat (Edit PDF, QR Mawar, Transkrip)...</span>
            </span>
            <kbd className="px-1.5 py-0.5 text-[11px] font-mono-code rounded bg-[var(--petal)]/35 text-[var(--ink-muted)] shrink-0">
              Ctrl K
            </kbd>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Mobile Compact Search Trigger */}
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              aria-label="Cari alat"
              className="md:hidden w-10 h-10 inline-flex items-center justify-center rounded-xl btn-secondary shrink-0"
            >
              <Search className="w-4 h-4 text-[var(--berry)]" />
            </button>

            <button
              type="button"
              onClick={() => {
                setPrivacyTab('privacy');
                setPrivacyOpen(true);
              }}
              aria-label="Informasi Zero File Storage"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--sage)]/18 text-[var(--sage-ink)] border border-[var(--sage)]/30 hover:bg-[var(--sage)]/28 transition-colors cursor-pointer shrink-0"
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden lg:inline">File Tidak Disimpan</span>
              <span className="lg:hidden">Privasi</span>
            </button>

            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              aria-label={theme === 'light' ? 'Aktifkan mode gelap Midnight Rose' : 'Aktifkan mode terang Rose Garden'}
              className="w-10 h-10 inline-flex items-center justify-center rounded-xl btn-secondary shrink-0"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-[var(--marigold)]" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main layout */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto flex">
        {/* Desktop Sidebar */}
        <aside
          className={`hidden lg:block shrink-0 sticky top-16 h-[calc(100vh-4rem)] border-r border-[var(--glass-border)] bg-[var(--surface)]/70 backdrop-blur-md transition-all duration-200 ${
            sidebarCollapsed ? 'w-[70px]' : 'w-64'
          }`}
        >
          {navContent(sidebarCollapsed)}
        </aside>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/40 backdrop-blur-xs"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-10 w-72 max-w-[85vw] h-full glass-strong flex flex-col">
              <div className="flex items-center justify-between px-4 h-16 border-b border-[var(--glass-border)]">
                <div className="flex items-center gap-2">
                  <BrandBloomIcon className="w-7 h-7" />
                  <span className="font-display text-xl font-bold">Nuelz Toolz</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Tutup menu"
                  className="p-2 rounded-xl hover:bg-[var(--petal)]/30"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 overflow-hidden">{navContent(false)}</div>
            </aside>
          </div>
        )}

        {/* Page Content */}
        <main id="main-content" tabIndex={-1} className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6">
          {children}

          <footer className="mt-14 pt-6 pb-8 border-t border-[var(--glass-border)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[var(--ink-muted)]">
            <div className="space-y-1">
              <p className="font-semibold text-[var(--ink)] flex items-center gap-1.5">
                <Heart className="w-3.5 h-3.5 text-[var(--berry)]" aria-hidden="true" />
                Nuelz Toolz — 120+ Floral Creative &amp; Productivity Tools
              </p>
              <p>
                <strong>Disclaimer Privasi:</strong> File yang Anda proses (PDF, gambar, audio, video) berjalan lokal di browser dan <strong>tidak disimpan di database maupun server</strong>.
              </p>
            </div>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => {
                  setPrivacyTab('privacy');
                  setPrivacyOpen(true);
                }}
                className="underline underline-offset-4 hover:text-[var(--berry)] cursor-pointer"
              >
                Kebijakan Privasi
              </button>
              <button
                type="button"
                onClick={() => {
                  setPrivacyTab('feedback');
                  setPrivacyOpen(true);
                }}
                className="underline underline-offset-4 hover:text-[var(--berry)] cursor-pointer"
              >
                Saran Fitur
              </button>
            </div>
          </footer>
        </main>
      </div>

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
      <PrivacyModal open={privacyOpen} initialTab={privacyTab} onClose={() => setPrivacyOpen(false)} />
    </div>
  );
}
