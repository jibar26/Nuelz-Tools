import { Suspense, lazy, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Loader2, Flower2, ExternalLink } from 'lucide-react';
import { resolveFloralQrShortlink, type FloralQrRecord } from '../lib/api';
import { decodeSharePayload, isSafeHttpUrl } from '../lib/security';

const FloralQrGarden = lazy(() =>
  import('../components/tools/flagship/FloralQrGarden').then((m) => ({ default: m.FloralQrGarden }))
);

export function SharedQrPage() {
  const { slug = '' } = useParams();
  const [record, setRecord] = useState<FloralQrRecord | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    document.title = 'Taman Floral 3D QR | Nuelz Toolz';
    let cancelled = false;

    (async () => {
      if (slug.startsWith('s-')) {
        const decoded = decodeSharePayload<{ u?: string; th?: string; ti?: string }>(slug.slice(2));
        if (decoded?.u && !cancelled) {
          setRecord({
            slug,
            target_url: decoded.u,
            flower_theme: decoded.th || 'rose-berry',
            title: decoded.ti || 'Taman Mawar & Tulip',
            storage: 'stateless',
          });
        }
        if (!cancelled) setLoading(false);
        return;
      }

      const found = await resolveFloralQrShortlink(slug);
      if (!cancelled) {
        setRecord(found);
        setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="solid-workspace rounded-2xl p-12 flex flex-col items-center gap-3 text-sm text-[var(--ink-muted)]">
        <Loader2 className="w-6 h-6 animate-spin text-[var(--berry)]" />
        <span>Menumbuhkan taman bunga 3D...</span>
      </div>
    );
  }

  if (!record) {
    return (
      <div className="solid-workspace rounded-2xl p-10 text-center space-y-3">
        <h1 className="font-display text-3xl font-bold">Tautan Taman QR Tidak Ditemukan</h1>
        <p className="text-sm text-[var(--ink-muted)]">
          Shortlink <code className="font-mono-code">{slug}</code> tidak ditemukan atau sudah kedaluwarsa.
        </p>
        <Link to="/tool/floral-qr" className="btn-primary px-5 py-2.5 rounded-xl text-sm inline-flex items-center gap-2">
          <Flower2 className="w-4 h-4" />
          Buat Taman Floral QR Baru
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold">{record.title || 'Taman Floral 3D QR'}</h1>
          <p className="text-xs text-[var(--ink-muted)]">
            Sentuh taman mawar &amp; tulip untuk membuka QR code yang bisa di-scan
            {typeof record.views === 'number' ? ` · ${record.views}× dibuka` : ''}.
          </p>
        </div>
        <div className="flex gap-2">
          {isSafeHttpUrl(record.target_url) && (
            <a
              href={record.target_url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary px-4 py-2 rounded-xl text-xs inline-flex items-center gap-1.5"
            >
              Buka Tautan Langsung
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          <Link to="/tool/floral-qr" className="btn-secondary px-4 py-2 rounded-xl text-xs">
            Buat Milikmu
          </Link>
        </div>
      </div>

      <div className="solid-workspace rounded-2xl p-4 sm:p-6">
        <Suspense fallback={<div className="py-12 text-center text-sm">Memuat 3D WebGL...</div>}>
          <FloralQrGarden
            initialUrl={record.target_url}
            initialTheme={record.flower_theme}
            initialTitle={record.title}
            readOnlyShare
          />
        </Suspense>
      </div>
    </div>
  );
}
