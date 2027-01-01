import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X, ArrowRight, ShieldCheck, Globe } from 'lucide-react';
import { TOOLS, CATEGORIES } from '../../data/tools';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return TOOLS.filter((t) => t.featured).concat(TOOLS.filter((t) => !t.featured).slice(0, 8));
    return TOOLS.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q) ||
        t.keywords.some((k) => k.toLowerCase().includes(q))
    ).slice(0, 18);
  }, [query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      setTimeout(() => inputRef.current?.focus(), 30);
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Safari fallback for closedby="any" (Modern Web Guidance)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onNativeClose = () => {
      setQuery('');
      onClose();
    };
    dialog.addEventListener('close', onNativeClose);

    const onBackdropClick = (event: MouseEvent) => {
      if ('closedBy' in HTMLDialogElement.prototype) return;
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) dialog.close();
    };
    dialog.addEventListener('click', onBackdropClick);
    return () => {
      dialog.removeEventListener('close', onNativeClose);
      dialog.removeEventListener('click', onBackdropClick);
    };
  }, [onClose]);

  function openTool(id: string) {
    dialogRef.current?.close();
    navigate(`/tool/${id}`);
  }

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby="cmd-palette-title"
      className="floral-dialog"
    >
      <div className="flex flex-col max-h-[82vh]">
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--glass-border)]">
          <Search className="w-5 h-5 text-[var(--berry)] shrink-0" aria-hidden="true" />
          <label htmlFor="cmd-search-input" id="cmd-palette-title" className="visually-hidden">
            Cari alat di Nuelz Toolz
          </label>
          <input
            ref={inputRef}
            id="cmd-search-input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((i) => Math.min(i + 1, Math.max(0, results.length - 1)));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((i) => Math.max(i - 1, 0));
              } else if (e.key === 'Enter' && results[selectedIndex]) {
                e.preventDefault();
                openTool(results[selectedIndex].id);
              }
            }}
            placeholder="Cari dari 120+ alat (misal: Edit PDF, QR Mawar, Whisper, Kompres)..."
            className="w-full bg-transparent text-[var(--ink)] placeholder:text-[var(--ink-subtle)] text-sm sm:text-base focus:outline-none"
          />
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Tutup pencarian"
            className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-[var(--ink-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-2 space-y-1">
          {results.length === 0 ? (
            <p className="py-10 text-center text-sm text-[var(--ink-muted)]">
              Alat tidak ditemukan untuk "{query}". Coba kata kunci seperti PDF, QR, gambar, warna, atau video.
            </p>
          ) : (
            results.map((tool, idx) => {
              const cat = CATEGORIES.find((c) => c.id === tool.category);
              const active = idx === selectedIndex;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => openTool(tool.id)}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-left transition-colors ${
                    active
                      ? 'bg-[var(--berry)]/12 text-[var(--ink)]'
                      : 'hover:bg-[var(--petal)]/20 text-[var(--ink)]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm truncate">{tool.name}</span>
                      <span className="text-[11px] px-2 py-0.5 rounded-md bg-[var(--petal)]/35 text-[var(--ink-muted)] shrink-0">
                        {cat?.shortLabel}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--ink-muted)] truncate mt-0.5">{tool.description}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {tool.networkMode === 'hybrid' ? (
                      <Globe className="w-3.5 h-3.5 text-[var(--terracotta)]" aria-label="Mode Hybrid" />
                    ) : (
                      <ShieldCheck className="w-3.5 h-3.5 text-[var(--sage-ink)]" aria-label="100% Lokal" />
                    )}
                    <ArrowRight className="w-4 h-4 text-[var(--berry)]" aria-hidden="true" />
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between px-4 py-2.5 text-xs text-[var(--ink-subtle)] border-t border-[var(--glass-border)]">
          <span>Gunakan panah atas/bawah & Enter untuk membuka</span>
          <span>Esc untuk tutup</span>
        </div>
      </div>
    </dialog>
  );
}
