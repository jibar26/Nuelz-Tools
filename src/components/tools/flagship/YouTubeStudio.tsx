import { useEffect, useState } from 'react';
import { Youtube, Download, Settings2, ExternalLink, Loader2, FileText } from 'lucide-react';
import { fetchYouTubeInfo, type YouTubeInfoResult } from '../../../lib/api';
import { downloadBlob, extractYouTubeVideoId, isSafeHttpUrl } from '../../../lib/security';
import { CopyButton } from '../../common/CopyButton';
import { useFileTransfer } from '../../../lib/FileTransferContext';

function formatStamp(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function YouTubeStudio() {
  const { consumePendingUrl } = useFileTransfer();
  const [url, setUrl] = useState('');
  const [lang, setLang] = useState('id');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState<YouTubeInfoResult | null>(null);

  // Optional Self-Hosted Worker URL (yt-dlp / Cobalt compatible) stored ONLY in browser localStorage
  const [showWorkerConfig, setShowWorkerConfig] = useState(false);
  const [workerUrl, setWorkerUrl] = useState(() => localStorage.getItem('nuelz-yt-worker-url') || '');
  const [workerFormat, setWorkerFormat] = useState<'mp3' | 'mp4'>('mp3');
  const [workerStatus, setWorkerStatus] = useState('');

  useEffect(() => {
    const pending = consumePendingUrl();
    if (pending) {
      setUrl(pending);
      handleFetch(pending);
    }
  }, []);

  async function handleFetch(targetUrl = url) {
    const id = extractYouTubeVideoId(targetUrl);
    if (!id) {
      setError('Masukkan link YouTube yang valid (contoh: https://www.youtube.com/watch?v=... atau https://youtu.be/...).');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await fetchYouTubeInfo(targetUrl, lang);
      setData(result);
    } catch (err) {
      // Fallback gracefully to direct thumbnails if API offline during static preview
      setData({
        videoId: id,
        title: `Video YouTube (${id})`,
        author: 'YouTube',
        thumbnails: [
          { quality: 'Max HD (1280×720)', url: `https://i.ytimg.com/vi/${id}/maxresdefault.jpg` },
          { quality: 'Standard (640×480)', url: `https://i.ytimg.com/vi/${id}/sddefault.jpg` },
          { quality: 'High (480×360)', url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` },
        ],
        transcript: [],
        transcriptAvailable: false,
        note: err instanceof Error ? err.message : 'Proxy transkrip belum merespons.',
      });
    } finally {
      setLoading(false);
    }
  }

  function saveWorkerUrl(val: string) {
    setWorkerUrl(val);
    localStorage.setItem('nuelz-yt-worker-url', val.trim());
  }

  async function triggerCustomWorker() {
    if (!data?.videoId) return;
    if (!isSafeHttpUrl(workerUrl)) {
      setWorkerStatus('Masukkan URL worker HTTP/HTTPS yang valid terlebih dahulu.');
      return;
    }
    setWorkerStatus('Menghubungi worker pribadi Anda...');
    try {
      const res = await fetch(workerUrl.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          url: `https://www.youtube.com/watch?v=${data.videoId}`,
          downloadMode: workerFormat === 'mp3' ? 'audio' : 'auto',
          audioFormat: 'mp3',
        }),
      });
      const json = await res.json();
      if (json.url && isSafeHttpUrl(json.url)) {
        window.open(json.url, '_blank', 'noopener,noreferrer');
        setWorkerStatus('Tautan unduhan dari worker pribadi Anda dibuka di tab baru.');
      } else {
        setWorkerStatus(json.text || json.error || 'Worker merespons tanpa tautan unduhan langsung.');
      }
    } catch {
      setWorkerStatus('Tidak dapat terhubung ke worker pribadi Anda (periksa CORS & URL endpoint).');
    }
  }

  const fullScript = data?.transcript.map((t) => `[${formatStamp(t.start)}] ${t.text}`).join('\n') || '';
  const cleanScript = data?.transcript.map((t) => t.text).join(' ') || '';

  return (
    <div className="space-y-5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleFetch();
        }}
        className="flex flex-col sm:flex-row gap-2.5"
      >
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Tempel URL YouTube (https://www.youtube.com/watch?v=... atau youtu.be/...)"
          className="input-floral flex-1"
          required
        />
        <select
          aria-label="Bahasa transkrip prioritas"
          value={lang}
          onChange={(e) => setLang(e.target.value)}
          className="input-floral sm:w-36"
        >
          <option value="id">Indonesia</option>
          <option value="en">English</option>
        </select>
        <button
          type="submit"
          disabled={loading}
          className="btn-primary px-5 py-2.5 rounded-xl text-sm inline-flex items-center justify-center gap-2 shrink-0"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Youtube className="w-4 h-4" />}
          Ambil Script &amp; Info
        </button>
      </form>

      {error && (
        <p role="alert" className="text-xs font-medium text-[var(--terracotta)]">
          {error}
        </p>
      )}

      {data && (
        <div className="space-y-5">
          {/* Metadata & Thumbnails */}
          <div className="grid md:grid-cols-12 gap-5 p-4 rounded-2xl bg-[var(--canvas-alt)] border border-[var(--glass-border)]">
            <div className="md:col-span-5 space-y-2">
              <img
                src={data.thumbnails[0]?.url}
                alt={`Thumbnail ${data.title}`}
                className="w-full aspect-video object-cover rounded-xl bg-black/10"
              />
              <div className="flex flex-wrap gap-2">
                {data.thumbnails.map((th) => (
                  <a
                    key={th.quality}
                    href={th.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary px-2.5 py-1.5 rounded-lg text-[11px] inline-flex items-center gap-1"
                  >
                    <Download className="w-3 h-3" />
                    {th.quality}
                  </a>
                ))}
              </div>
            </div>

            <div className="md:col-span-7 space-y-3">
              <div>
                <h2 className="font-display text-2xl font-bold text-[var(--ink)]">{data.title}</h2>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  Channel: <strong>{data.author}</strong> · ID: <code className="font-mono-code">{data.videoId}</code>
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <a
                  href={`https://www.youtube.com/watch?v=${data.videoId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary px-3 py-1.5 rounded-xl text-xs inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Buka di YouTube
                </a>
                <button
                  type="button"
                  onClick={() => setShowWorkerConfig((v) => !v)}
                  className="btn-secondary px-3 py-1.5 rounded-xl text-xs inline-flex items-center gap-1.5"
                >
                  <Settings2 className="w-3.5 h-3.5 text-[var(--berry)]" />
                  Konverter MP3/MP4 (Worker VPS Opsional)
                </button>
              </div>

              {/* Optional User-Supplied Self-Hosted Worker (yt-dlp / Cobalt) */}
              {showWorkerConfig && (
                <div className="p-3.5 rounded-xl bg-[var(--surface-solid)] border border-[var(--glass-border)] space-y-2.5 text-xs">
                  <p className="text-[var(--ink-muted)] leading-relaxed">
                    Untuk menghindari blokir YouTube di shared hosting cPanel &amp; Vercel gratis, Anda dapat
                    menghubungkan endpoint worker <strong>Cobalt / yt-dlp</strong> pribadi Anda di sini (disimpan hanya di browser Anda).
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="url"
                      value={workerUrl}
                      onChange={(e) => saveWorkerUrl(e.target.value)}
                      placeholder="https://worker-anda.domain.com/api/json"
                      className="input-floral flex-1 py-1.5 text-xs font-mono-code"
                    />
                    <select
                      value={workerFormat}
                      onChange={(e) => setWorkerFormat(e.target.value as 'mp3' | 'mp4')}
                      className="input-floral py-1.5 text-xs"
                    >
                      <option value="mp3">Audio MP3</option>
                      <option value="mp4">Video MP4</option>
                    </select>
                    <button
                      type="button"
                      onClick={triggerCustomWorker}
                      className="btn-primary px-3.5 py-1.5 rounded-xl text-xs shrink-0"
                    >
                      Konversi via Worker
                    </button>
                  </div>
                  {workerStatus && <p className="text-[var(--berry)] font-medium">{workerStatus}</p>}
                </div>
              )}
            </div>
          </div>

          {/* Transcript Section */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-[var(--berry)]" />
                Script / Transkrip YouTube {data.transcriptLanguage ? `(${data.transcriptLanguage})` : ''}
              </h3>
              {data.transcriptAvailable && (
                <div className="flex gap-2">
                  <CopyButton text={cleanScript} label="Salin Teks Bersih" />
                  <CopyButton text={fullScript} label="Salin + Timestamp" />
                  <button
                    type="button"
                    onClick={() =>
                      downloadBlob(
                        new Blob([fullScript], { type: 'text/plain;charset=utf-8' }),
                        `transcript-${data.videoId}.txt`
                      )
                    }
                    className="btn-secondary px-3 py-1.5 rounded-xl text-xs inline-flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Unduh TXT
                  </button>
                </div>
              )}
            </div>

            {data.transcriptAvailable ? (
              <textarea
                readOnly
                rows={11}
                value={fullScript}
                className="input-floral w-full font-mono-code text-xs leading-relaxed"
              />
            ) : (
              <div className="p-4 rounded-xl bg-[var(--canvas-alt)] border border-[var(--glass-border)] text-xs text-[var(--ink-muted)] space-y-1">
                <p className="font-semibold text-[var(--ink)]">
                  Subtitle/Caption publik tidak tersedia untuk video ini (atau sedang dibatasi YouTube).
                </p>
                {data.note && <p>{data.note}</p>}
                <p>
                  Tip: Anda tetap bisa menggunakan alat <strong>Video &amp; Audio to Script (Whisper Lokal)</strong> untuk
                  mentranskrip file video/audio lokal secara gratis tanpa batas!
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
