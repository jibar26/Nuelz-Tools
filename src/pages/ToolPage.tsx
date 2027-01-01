import { Suspense, lazy } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Loader2, ArrowLeft } from 'lucide-react';
import { TOOL_MAP } from '../data/tools';
import { ToolShell } from '../components/common/ToolShell';

const PdfEditStudio = lazy(() =>
  import('../components/tools/flagship/PdfEditStudio').then((m) => ({ default: m.PdfEditStudio }))
);
const FloralQrGarden = lazy(() =>
  import('../components/tools/flagship/FloralQrGarden').then((m) => ({ default: m.FloralQrGarden }))
);
const VideoToTextStudio = lazy(() =>
  import('../components/tools/flagship/VideoToTextStudio').then((m) => ({ default: m.VideoToTextStudio }))
);
const YouTubeStudio = lazy(() =>
  import('../components/tools/flagship/YouTubeStudio').then((m) => ({ default: m.YouTubeStudio }))
);
const StyledQrStudio = lazy(() =>
  import('../components/tools/flagship/StyledQrStudio').then((m) => ({ default: m.StyledQrStudio }))
);
const PdfSuite = lazy(() =>
  import('../components/tools/pdf/PdfSuite').then((m) => ({ default: m.PdfSuite }))
);
const ImageSuite = lazy(() =>
  import('../components/tools/image/ImageSuite').then((m) => ({ default: m.ImageSuite }))
);
const MediaSuite = lazy(() =>
  import('../components/tools/media/MediaSuite').then((m) => ({ default: m.MediaSuite }))
);
const ColourSuite = lazy(() =>
  import('../components/tools/colour/ColourSuite').then((m) => ({ default: m.ColourSuite }))
);
const TextSuite = lazy(() =>
  import('../components/tools/text/TextSuite').then((m) => ({ default: m.TextSuite }))
);
const DevSuite = lazy(() =>
  import('../components/tools/dev/DevSuite').then((m) => ({ default: m.DevSuite }))
);
const CalcSuite = lazy(() =>
  import('../components/tools/calc/CalcSuite').then((m) => ({ default: m.CalcSuite }))
);

export function ToolPage() {
  const { toolId = '' } = useParams();
  const tool = TOOL_MAP[toolId];

  if (!tool) {
    return (
      <div className="solid-workspace rounded-2xl p-10 text-center space-y-3">
        <h1 className="font-display text-3xl font-bold">Alat Tidak Ditemukan</h1>
        <p className="text-sm text-[var(--ink-muted)]">
          Alat dengan kode <code className="font-mono-code">{toolId}</code> tidak tersedia.
        </p>
        <Link to="/" className="btn-primary px-5 py-2.5 rounded-xl text-sm inline-flex items-center gap-2">
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Semua Alat
        </Link>
      </div>
    );
  }

  function renderTool() {
    if (tool.id === 'pdf-edit') return <PdfEditStudio />;
    if (tool.id === 'floral-qr') return <FloralQrGarden />;
    if (tool.id === 'qr-genny') return <StyledQrStudio />;
    if (tool.id === 'video-to-text') return <VideoToTextStudio />;
    if (tool.id === 'youtube-tools') return <YouTubeStudio />;

    switch (tool.suite) {
      case 'pdf':
        return <PdfSuite toolId={tool.id} />;
      case 'image':
        return <ImageSuite toolId={tool.id} />;
      case 'media':
        return <MediaSuite toolId={tool.id} />;
      case 'colour':
        return <ColourSuite toolId={tool.id} />;
      case 'text':
        return <TextSuite toolId={tool.id} />;
      case 'dev':
        return <DevSuite toolId={tool.id} />;
      case 'calc':
        return <CalcSuite toolId={tool.id} />;
      default:
        return null;
    }
  }

  return (
    <ToolShell tool={tool}>
      <Suspense
        fallback={
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-sm text-[var(--ink-muted)]">
            <Loader2 className="w-6 h-6 animate-spin text-[var(--berry)]" />
            <span>Memuat modul {tool.name}...</span>
          </div>
        }
      >
        {renderTool()}
      </Suspense>
    </ToolShell>
  );
}
