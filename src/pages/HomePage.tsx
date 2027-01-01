import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  FileEdit,
  Flower2,
  Mic,
  Youtube,
  UploadCloud,
  Star,
  ShieldCheck,
  Search,
  Shuffle,
  X,
} from 'lucide-react';
import { CATEGORIES, TOOLS, suggestToolsForFile, type ToolDefinition } from '../data/tools';
import { fetchPopularTools } from '../lib/api';
import { extractYouTubeVideoId, isSafeHttpUrl } from '../lib/security';
import { useFileTransfer } from '../lib/FileTransferContext';

interface HomePageProps {
  onCategoryChange?: (cat: string) => void;
}

export function HomePage({ onCategoryChange }: HomePageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { setPendingFile, setPendingUrl } = useFileTransfer();

  const activeCategory = searchParams.get('category') || 'all';
  const [filterText, setFilterText] = useState('');
  const [droppedFile, setDroppedFile] = useState<File | null>(null);
  const [pastedUrl, setPastedUrl] = useState('');
  const [dragging, setDragging] = useState(false);
  const [popularMap, setPopularMap] = useState<Record<string, number>>({});
  const [favorites, setFavorites] = useState<string[]>([]);

  useEffect(() => {
    document.title =
      activeCategory === 'all'
        ? 'Nuelz Toolz — Floral Glassmorphism All-in-One Creative Toolkit'
        : `${CATEGORIES.find((c) => c.id === activeCategory)?.label || 'Kategori'} | Nuelz Toolz`;
    onCategoryChange?.(activeCategory);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeCategory, onCategoryChange]);

  useEffect(() => {
    fetchPopularTools().then(setPopularMap);
    try {
      setFavorites(JSON.parse(localStorage.getItem('nuelz-favorites') || '[]'));
    } catch {
      setFavorites([]);
    }
  }, []);

  const fileSuggestions = useMemo(
    () => (droppedFile ? suggestToolsForFile(droppedFile) : []),
    [droppedFile]
  );

  const visibleTools = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return TOOLS.filter((t) => {
      if (activeCategory === 'favorites') {
        if (!favorites.includes(t.id)) return false;
      } else if (activeCategory !== 'all' && t.category !== activeCategory) {
        return false;
      }
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.keywords.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [activeCategory, filterText, favorites]);

  const isCategoryFocused = activeCategory !== 'all' || filterText.trim().length > 0;
  const activeCatMeta = CATEGORIES.find((c) => c.id === activeCategory);

  function setCategory(cat: string) {
    if (cat === 'all') setSearchParams({});
    else setSearchParams({ category: cat });
  }

  function handleSmartUrlSubmit(e: React.FormEvent) {
    e.preventDefault();
    const raw = pastedUrl.trim();
    if (!raw) return;
    if (extractYouTubeVideoId(raw)) {
      setPendingUrl(raw);
      navigate('/tool/youtube-tools');
      return;
    }
    if (isSafeHttpUrl(raw)) {
      setPendingUrl(raw);
      navigate('/tool/floral-qr');
      return;
    }
    setFilterText(raw);
  }

  function launchToolWithFile(tool: ToolDefinition) {
    if (droppedFile) setPendingFile(droppedFile);
    navigate(`/tool/${tool.id}`);
  }

  function launchRandomTool() {
    const pick = TOOLS[Math.floor(Math.random() * TOOLS.length)];
    navigate(`/tool/${pick.id}`);
  }

  return (
    <div className="space-y-7 sm:space-y-9">
      {/* Show Hero & Flagship Spotlight ONLY on main unfiltered Home view */}
      {!isCategoryFocused && (
        <>
          {/* Hero with Smart Drop-First Glass Panel */}
          <section className="glass-panel rounded-2xl sm:rounded-3xl p-5 sm:p-8 lg:p-10 relative overflow-hidden">
            <div className="grid lg:grid-cols-12 gap-6 lg:gap-7 items-center">
              <div className="lg:col-span-7 space-y-4">
                <h1 className="font-display text-3xl sm:text-5xl lg:text-[3.35rem] font-bold leading-[1.08] tracking-tight text-[var(--ink)]">
                  Studio Alat Kreatif &amp; PDF dalam Balutan{' '}
                  <span className="text-[var(--berry)] italic">Mawar &amp; Tulip</span>
                </h1>

                <p className="text-sm sm:text-base text-[var(--ink-muted)] max-w-2xl leading-relaxed">
                  <strong>{TOOLS.length} alat produktivitas</strong> dalam satu tempat: Edit teks PDF,
                  Taman QR 3D Mawar &amp; Tulip, Transkrip Video ke Teks gratis, YouTube Script, hingga
                  seluruh utilitas gambar, warna, teks, dan kalkulator. Tanpa login, tanpa paywall,{' '}
                  <span className="font-semibold text-[var(--sage-ink)]">file tidak pernah disimpan di database</span>.
                </p>

                <form onSubmit={handleSmartUrlSubmit} className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  <label htmlFor="smart-hero-input" className="visually-hidden">
                    Tempel link YouTube, URL untuk Floral QR, atau cari alat
                  </label>
                  <input
                    id="smart-hero-input"
                    type="text"
                    value={pastedUrl}
                    onChange={(e) => setPastedUrl(e.target.value)}
                    placeholder="Tempel link YouTube, URL untuk Floral QR, atau cari alat..."
                    className="input-floral flex-1 min-w-0"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="btn-primary flex-1 sm:flex-none px-5 py-2.5 rounded-xl text-sm inline-flex items-center justify-center gap-2 shrink-0"
                    >
                      Mulai
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={launchRandomTool}
                      title="Buka alat acak"
                      className="btn-secondary px-3.5 py-2.5 rounded-xl text-sm inline-flex items-center gap-1.5 shrink-0"
                    >
                      <Shuffle className="w-4 h-4 text-[var(--tulip)]" aria-hidden="true" />
                      <span>Acak</span>
                    </button>
                  </div>
                </form>
              </div>

              {/* Smart Dropzone */}
              <div className="lg:col-span-5">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    const f = e.dataTransfer.files?.[0];
                    if (f) setDroppedFile(f);
                  }}
                  className={`rounded-2xl border-2 border-dashed p-5 transition-colors ${
                    dragging
                      ? 'border-[var(--berry)] bg-[var(--petal)]/35'
                      : 'border-[var(--berry)]/35 bg-[var(--surface-solid)]/80'
                  }`}
                >
                  {!droppedFile ? (
                    <label className="cursor-pointer flex flex-col items-center text-center gap-2.5 py-2">
                      <input
                        type="file"
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) setDroppedFile(f);
                          e.target.value = '';
                        }}
                      />
                      <div className="w-11 h-11 rounded-2xl bg-[var(--berry)]/12 text-[var(--berry)] flex items-center justify-center">
                        <UploadCloud className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <span className="font-semibold text-sm text-[var(--ink)]">
                        Pilih atau tarik file (PDF, Foto, Audio, Video)
                      </span>
                      <span className="text-xs text-[var(--ink-muted)]">
                        Otomatis menyarankan alat cocok — 100% lokal di perangkatmu.
                      </span>
                    </label>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--sage-ink)]">File terdeteksi lokal</p>
                          <p className="text-sm font-semibold truncate">{droppedFile.name}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDroppedFile(null)}
                          aria-label="Hapus file"
                          className="p-1.5 rounded-lg hover:bg-black/5 text-[var(--ink-muted)]"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {fileSuggestions.length > 0 ? (
                          fileSuggestions.map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => launchToolWithFile(t)}
                              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--berry)] text-white hover:bg-[var(--berry-hover)] transition-colors cursor-pointer"
                            >
                              {t.name}
                            </button>
                          ))
                        ) : (
                          <button
                            type="button"
                            onClick={() => launchToolWithFile(TOOLS.find((t) => t.id === 'file-encrypter')!)}
                            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--berry)] text-white cursor-pointer"
                          >
                            Buka di File Encrypter (AES-256)
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Flagship Studio Spotlight */}
          <section aria-labelledby="flagship-heading" className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="flagship-heading" className="font-display text-2xl sm:text-3xl font-bold text-[var(--ink)]">
                Studio Unggulan
              </h2>
              <span className="text-xs text-[var(--ink-muted)] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--sage-ink)]" aria-hidden="true" />
                Tanpa token AI berbayar · Tanpa simpan file
              </span>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <Link
                to="/tool/pdf-edit"
                className="group solid-workspace rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4 hover:border-[var(--terracotta)] transition-all"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <span className="inline-block text-xs font-semibold text-[var(--terracotta)]">
                      PDF Studio · Pro Editor
                    </span>
                    <h3 className="font-display text-2xl font-bold text-[var(--ink)] group-hover:text-[var(--berry)] transition-colors">
                      Edit PDF Studio (Ubah &amp; Tambah Teks)
                    </h3>
                    <p className="text-sm text-[var(--ink-muted)]">
                      Klik baris teks di PDF untuk mengedit langsung tanpa merusak tata letak, tambah teks, tanda tangan,
                      gambar, highlight, dan whiteout secara lokal.
                    </p>
                  </div>
                  <div className="w-11 h-11 rounded-2xl bg-[var(--terracotta)]/14 text-[var(--terracotta)] flex items-center justify-center shrink-0">
                    <FileEdit className="w-5 h-5" aria-hidden="true" />
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--berry)]">
                  Buka Edit PDF
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                </span>
              </Link>

              <Link
                to="/tool/floral-qr"
                className="group solid-workspace rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4 hover:border-[var(--tulip)] transition-all"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <span className="inline-block text-xs font-semibold text-[var(--tulip)]">
                      Interaktif 3D WebGL · Fullscreen
                    </span>
                    <h3 className="font-display text-2xl font-bold text-[var(--ink)] group-hover:text-[var(--tulip)] transition-colors">
                      Floral 3D QR Garden (Mawar &amp; Tulip)
                    </h3>
                    <p className="text-sm text-[var(--ink-muted)]">
                      Ubah tautan menjadi taman mawar &amp; tulip 3D lengkap dengan rumput lembut. Sentuh bunga untuk membuka QR
                      datar kontras tinggi atau bagikan langsung dalam mode layar penuh.
                    </p>
                  </div>
                  <div className="w-11 h-11 rounded-2xl bg-[var(--tulip)]/14 text-[var(--tulip)] flex items-center justify-center shrink-0">
                    <Flower2 className="w-5 h-5" aria-hidden="true" />
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--tulip)]">
                  Buat Taman QR 3D
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                </span>
              </Link>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <Link
                to="/tool/video-to-text"
                className="group solid-workspace rounded-2xl p-4 sm:p-5 flex items-center gap-4 hover:border-[var(--berry)] transition-colors"
              >
                <div className="w-11 h-11 rounded-xl bg-[var(--berry)]/12 text-[var(--berry)] flex items-center justify-center shrink-0">
                  <Mic className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold text-base text-[var(--ink)] group-hover:text-[var(--berry)]">
                    Video &amp; Audio to Script (Auto Subtitle)
                  </h3>
                  <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                    Transkrip gratis di browser (Whisper Base 16kHz + Dikte Langsung), ekspor TXT, SRT &amp; VTT.
                  </p>
                </div>
              </Link>

              <Link
                to="/tool/youtube-tools"
                className="group solid-workspace rounded-2xl p-4 sm:p-5 flex items-center gap-4 hover:border-[var(--berry)] transition-colors"
              >
                <div className="w-11 h-11 rounded-xl bg-[var(--marigold)]/25 text-[var(--terracotta)] flex items-center justify-center shrink-0">
                  <Youtube className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold text-base text-[var(--ink)] group-hover:text-[var(--berry)]">
                    YouTube Script &amp; Converter Hub
                  </h3>
                  <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                    Ambil transkrip &amp; thumbnail HD YouTube + slot opsional worker yt-dlp/Cobalt pribadi.
                  </p>
                </div>
              </Link>
            </div>
          </section>
        </>
      )}

      {/* Full Directory / Focused Category View */}
      <section aria-labelledby="directory-heading" className="space-y-4 sm:space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div className="space-y-1">
            {isCategoryFocused && activeCategory !== 'all' && (
              <button
                type="button"
                onClick={() => {
                  setFilterText('');
                  setCategory('all');
                }}
                className="text-xs font-semibold text-[var(--berry)] hover:underline cursor-pointer mb-1 inline-block"
              >
                ← Kembali ke Beranda &amp; Studio Unggulan
              </button>
            )}
            <h2 id="directory-heading" className="font-display text-3xl sm:text-4xl font-bold text-[var(--ink)]">
              {activeCategory === 'all'
                ? `Semua Alat (${visibleTools.length})`
                : activeCategory === 'favorites'
                ? `Favorit Kamu (${visibleTools.length})`
                : `${activeCatMeta?.label || 'Alat'} (${visibleTools.length})`}
            </h2>
            {activeCatMeta && (
              <p className="text-xs sm:text-sm text-[var(--ink-muted)]">{activeCatMeta.description}</p>
            )}
          </div>

          <div className="relative w-full md:w-72">
            <Search
              className="w-4 h-4 text-[var(--ink-subtle)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="directory-filter" className="visually-hidden">
              Saring daftar alat
            </label>
            <input
              id="directory-filter"
              type="search"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Saring alat di kategori ini..."
              className="input-floral w-full pl-9 py-2 text-sm"
            />
          </div>
        </div>

        {/* Category Filter Strip (horizontal scroll on mobile, wrap on desktop) */}
        <div
          className="flex gap-2 overflow-x-auto pb-1.5 -mx-1 px-1 sm:mx-0 sm:px-0 sm:flex-wrap sm:overflow-visible"
          role="tablist"
          aria-label="Filter kategori alat"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === 'all'}
            onClick={() => setCategory('all')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
              activeCategory === 'all'
                ? 'bg-[var(--berry)] text-white'
                : 'btn-secondary text-[var(--ink-muted)]'
            }`}
          >
            Semua ({TOOLS.length})
          </button>

          {favorites.length > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={activeCategory === 'favorites'}
              onClick={() => setCategory('favorites')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                activeCategory === 'favorites'
                  ? 'bg-[var(--berry)] text-white'
                  : 'btn-secondary text-[var(--ink-muted)]'
              }`}
            >
              <Star className="w-3.5 h-3.5 fill-[var(--marigold)] text-[var(--marigold)]" aria-hidden="true" />
              Favorit ({favorites.length})
            </button>
          )}

          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={activeCategory === cat.id}
              onClick={() => setCategory(cat.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                activeCategory === cat.id
                  ? 'bg-[var(--berry)] text-white'
                  : 'btn-secondary text-[var(--ink-muted)]'
              }`}
            >
              {cat.shortLabel}
            </button>
          ))}
        </div>

        {visibleTools.length === 0 ? (
          <div className="solid-workspace rounded-2xl p-10 text-center space-y-2">
            <p className="font-semibold text-[var(--ink)]">Tidak ada alat yang cocok dengan filter ini.</p>
            <p className="text-sm text-[var(--ink-muted)]">
              Hapus teks pencarian atau pilih kategori "Semua" untuk melihat seluruh {TOOLS.length} alat.
            </p>
            <button
              type="button"
              onClick={() => {
                setFilterText('');
                setCategory('all');
              }}
              className="btn-secondary px-4 py-2 rounded-xl text-xs mt-2"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {visibleTools.map((tool) => {
              const cat = CATEGORIES.find((c) => c.id === tool.category);
              const uses = popularMap[tool.id];
              return (
                <Link
                  key={tool.id}
                  to={`/tool/${tool.id}`}
                  className="group solid-workspace rounded-2xl p-4 hover:border-[var(--berry)]/65 transition-all flex flex-col justify-between gap-2.5"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-semibold text-[15px] text-[var(--ink)] group-hover:text-[var(--berry)] transition-colors truncate">
                        {tool.name}
                      </h3>
                      <span
                        className="text-[11px] font-medium px-2 py-0.5 rounded-md shrink-0"
                        style={{
                          backgroundColor: `${cat?.accent || '#A23D64'}1F`,
                          color: 'var(--ink-muted)',
                        }}
                      >
                        {cat?.shortLabel}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--ink-muted)] line-clamp-2 leading-relaxed">
                      {tool.description}
                    </p>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--ink-subtle)] pt-1">
                    <span>{tool.networkMode === 'hybrid' ? 'Hybrid · Zero File Storage' : '100% Lokal'}</span>
                    {typeof uses === 'number' && uses > 0 && (
                      <span>{uses.toLocaleString('id-ID')}× dipakai</span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
