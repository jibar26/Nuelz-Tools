import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Star, ShieldCheck, Globe } from 'lucide-react';
import type { ToolDefinition } from '../../data/tools';
import { CATEGORIES } from '../../data/tools';
import { trackToolUsage } from '../../lib/api';

interface ToolShellProps {
  tool: ToolDefinition;
  children: React.ReactNode;
}

export function ToolShell({ tool, children }: ToolShellProps) {
  const category = CATEGORIES.find((c) => c.id === tool.category);
  const [favorite, setFavorite] = useState(false);

  useEffect(() => {
    document.title = `${tool.name} | Nuelz Toolz`;
    trackToolUsage(tool.id);
    try {
      const favs: string[] = JSON.parse(localStorage.getItem('nuelz-favorites') || '[]');
      setFavorite(favs.includes(tool.id));
    } catch {
      setFavorite(false);
    }
  }, [tool.id, tool.name]);

  function toggleFavorite() {
    try {
      const favs: string[] = JSON.parse(localStorage.getItem('nuelz-favorites') || '[]');
      const next = favs.includes(tool.id) ? favs.filter((f) => f !== tool.id) : [...favs, tool.id];
      localStorage.setItem('nuelz-favorites', JSON.stringify(next));
      setFavorite(next.includes(tool.id));
    } catch {
      // ignore storage errors
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)]">
            <Link
              to="/"
              className="inline-flex items-center gap-1 hover:text-[var(--berry)] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Beranda
            </Link>
            <span aria-hidden="true">/</span>
            <Link
              to={`/?category=${tool.category}`}
              className="hover:text-[var(--berry)] transition-colors"
            >
              {category?.label}
            </Link>
          </div>

          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--ink)]">
            {tool.name}
          </h1>
          <p className="text-sm sm:text-base text-[var(--ink-muted)] max-w-3xl">
            {tool.description}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {tool.networkMode === 'hybrid' ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-[var(--terracotta)]/14 text-[var(--terracotta)] border border-[var(--terracotta)]/30">
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              Zero File Storage · Proxy Ringan
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-[var(--sage)]/18 text-[var(--sage-ink)] border border-[var(--sage)]/35">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              100% Lokal di Browser
            </span>
          )}

          <button
            type="button"
            onClick={toggleFavorite}
            aria-pressed={favorite}
            aria-label={favorite ? 'Hapus dari favorit' : 'Simpan ke favorit'}
            className="p-2 rounded-xl btn-secondary"
          >
            <Star
              className={`w-4 h-4 ${
                favorite ? 'fill-[var(--marigold)] text-[var(--marigold)]' : 'text-[var(--ink-muted)]'
              }`}
            />
          </button>
        </div>
      </div>

      <section className="solid-workspace rounded-2xl p-4 sm:p-6">{children}</section>
    </div>
  );
}
