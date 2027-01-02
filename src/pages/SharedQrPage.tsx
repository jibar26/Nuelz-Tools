import { Suspense, lazy, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Loader2, Flower2 } from 'lucide-react';
import { resolveFloralQrShortlink, type FloralQrRecord } from '../lib/api';
import { decodeSharePayload } from '../lib/security';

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
      <div className="min-h-[100dvh] flex flex-col items-center justify-center gap-3 text-sm text-[var(--ink-muted)] bg-[var(--canvas)]">
        <Loader2 className="w-7 h-7 animate-spin text-[var(--berry)]" />
        <span>Menumbuhkan taman mawar &amp; tulip 3D...</span>
      </div>
    );
  }

  if (!record) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center p-6 bg-[var(--canvas)]">
        <div className="solid-workspace rounded-2xl p-8 max-w-md w-full text-center space-y-3">
          <h1 className="font-display text-3xl font-bold">Tautan Taman QR Tidak Ditemukan</h1>
          <p className="text-sm text-[var(--ink-muted)]">
            Shortlink <code className="font-mono-code">{slug}</code> tidak ditemukan atau sudah kedaluwarsa.
          </p>
          <Link to="/tool/floral-qr" className="btn-primary px-5 py-2.5 rounded-xl text-sm inline-flex items-center gap-2">
            <Flower2 className="w-4 h-4" />
            Buat Taman Floral QR Baru
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-screen h-[100dvh] overflow-hidden">
      <Suspense
        fallback={
          <div className="w-full h-full flex items-center justify-center text-sm text-[var(--ink-muted)]">
            Memuat Taman 3D WebGL...
          </div>
        }
      >
        <FloralQrGarden
          initialUrl={record.target_url}
          initialTheme={record.flower_theme}
          initialTitle={record.title}
          viewsCount={record.views}
          readOnlyShare
          immersiveFullscreen
        />
      </Suspense>

      {/* Subtle floating brand link back to Nuelz Toolz */}
      <Link
        to="/tool/floral-qr"
        className="fixed right-3 z-[10000] px-3 py-1.5 rounded-xl glass-strong text-xs font-semibold text-[var(--berry)] hover:underline inline-flex items-center gap-1.5"
        style={{ top: 'max(0.75rem, env(safe-area-inset-top))' }}
      >
        <Flower2 className="w-3.5 h-3.5" />
        Buat Milikmu
      </Link>
    </div>
  );
}
