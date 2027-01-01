import { useEffect, useRef, useState } from 'react';
import { ShieldCheck, Database, Lock, X, Send, CheckCircle2 } from 'lucide-react';
import { submitFeedback } from '../../lib/api';

interface PrivacyModalProps {
  open: boolean;
  initialTab?: 'privacy' | 'feedback';
  onClose: () => void;
}

export function PrivacyModal({ open, initialTab = 'privacy', onClose }: PrivacyModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<'privacy' | 'feedback'>(initialTab);
  const [category, setCategory] = useState('suggestion');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [errorText, setErrorText] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onNativeClose = () => onClose();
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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (message.trim().length < 5) {
      setErrorText('Tulis minimal 5 karakter ya.');
      return;
    }
    setStatus('sending');
    setErrorText('');
    const res = await submitFeedback({ category, message: message.trim() });
    if (res.ok) {
      setStatus('sent');
      setMessage('');
    } else {
      setStatus('error');
      setErrorText(res.error || 'Gagal mengirim masukan.');
    }
  }

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby="privacy-modal-heading"
      className="floral-dialog"
    >
      <div className="flex flex-col max-h-[86vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--glass-border)]">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[var(--sage-ink)]" aria-hidden="true" />
            <h2 id="privacy-modal-heading" className="font-display text-2xl font-bold text-[var(--ink)]">
              Privasi &amp; Disclaimer Nuelz Toolz
            </h2>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Tutup jendela"
            className="p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 text-[var(--ink-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex gap-2 px-5 pt-3 border-b border-[var(--glass-border)]">
          <button
            type="button"
            onClick={() => setTab('privacy')}
            className={`pb-2.5 px-3 text-sm font-semibold border-b-2 transition-colors ${
              tab === 'privacy'
                ? 'border-[var(--berry)] text-[var(--berry)]'
                : 'border-transparent text-[var(--ink-muted)]'
            }`}
          >
            Disclaimer Privasi (Zero File Storage)
          </button>
          <button
            type="button"
            onClick={() => setTab('feedback')}
            className={`pb-2.5 px-3 text-sm font-semibold border-b-2 transition-colors ${
              tab === 'feedback'
                ? 'border-[var(--berry)] text-[var(--berry)]'
                : 'border-transparent text-[var(--ink-muted)]'
            }`}
          >
            Saran &amp; Request Fitur
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-4 text-sm leading-relaxed text-[var(--ink)]">
          {tab === 'privacy' ? (
            <>
              <div className="p-4 rounded-xl bg-[var(--sage)]/15 border border-[var(--sage)]/35 space-y-1.5">
                <p className="font-semibold text-[var(--sage-ink)] flex items-center gap-2">
                  <Lock className="w-4 h-4" aria-hidden="true" />
                  Jaminan Nol Penyimpanan File (Zero File Storage)
                </p>
                <p className="text-[var(--ink-muted)]">
                  Seluruh file yang Anda pilih atau tarik ke <strong>Nuelz Toolz</strong> (PDF, foto,
                  audio, video, font, atau dokumen teks) <strong>tidak pernah disimpan di database maupun disk server</strong>.
                  Pemrosesan dilakukan langsung di memori browser perangkat Anda (WebAssembly, Canvas, Web Crypto &amp; Web Audio).
                </p>
              </div>

              <div className="space-y-3">
                <div className="flex gap-3">
                  <ShieldCheck className="w-5 h-5 text-[var(--berry)] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h3 className="font-semibold">1. Alat 100% Lokal di Perangkat Anda</h3>
                    <p className="text-[var(--ink-muted)]">
                      Edit PDF, Merge/Split/Compress PDF, OCR lokal, Whisper Transkrip lokal, Enkripsi AES-256,
                      edit gambar, warna, dan kalkulator berjalan sepenuhnya di sisi klien. Begitu tab ditutup,
                      memori file langsung dilepaskan oleh browser.
                    </p>
                  </div>
                </div>

                <div className="flex gap-3">
                  <Database className="w-5 h-5 text-[var(--terracotta)] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h3 className="font-semibold">2. Apa Saja yang Disimpan di Database SQL?</h3>
                    <p className="text-[var(--ink-muted)]">
                      Database SQL hanya menyimpan metadata ringan non-file: (a) tautan pendek <em>Floral 3D QR</em> yang
                      Anda pilih sendiri untuk dibagikan, (b) angka total penggunaan alat secara anonim (tanpa nama file,
                      tanpa IP pribadi), dan (c) pesan masukan jika Anda mengirim form saran.
                    </p>
                  </div>
                </div>

                <div className="flex gap-3">
                  <Lock className="w-5 h-5 text-[var(--tulip)] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h3 className="font-semibold">3. Alat Berbasis Jaringan (YouTube Script Proxy)</h3>
                    <p className="text-[var(--ink-muted)]">
                      Khusus fitur ambil teks/transkrip &amp; thumbnail YouTube, URL publik YouTube diteruskan
                      secara sementara di memori server untuk membaca caption publik, lalu langsung dibuang tanpa
                      disimpan ke database.
                    </p>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <p className="text-[var(--ink-muted)]">
                Punya ide alat tambahan atau menemukan kendala? Kirimkan pesan singkat di bawah ini
                (jangan sertakan data rahasia/password).
              </p>

              <div>
                <label htmlFor="fb-category" className="block text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)] mb-1.5">
                  Kategori
                </label>
                <select
                  id="fb-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="input-floral w-full"
                >
                  <option value="suggestion">Request Fitur Baru</option>
                  <option value="bug">Laporan Bug</option>
                  <option value="praise">Kesan &amp; Masukan UI</option>
                </select>
              </div>

              <div>
                <label htmlFor="fb-message" className="block text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)] mb-1.5">
                  Pesan
                </label>
                <textarea
                  id="fb-message"
                  rows={4}
                  maxLength={1000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Tulis saran atau kendala Anda di sini..."
                  className="input-floral w-full resize-y"
                  required
                />
              </div>

              {errorText && (
                <p role="alert" className="text-xs font-medium text-[var(--terracotta)]">
                  {errorText}
                </p>
              )}

              {status === 'sent' && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-[var(--sage)]/15 text-[var(--sage-ink)] text-xs font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  Terima kasih! Masukan Anda berhasil tercatat.
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={status === 'sending'}
                  className="btn-primary px-5 py-2.5 rounded-xl text-sm inline-flex items-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  {status === 'sending' ? 'Mengirim...' : 'Kirim Masukan'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </dialog>
  );
}
