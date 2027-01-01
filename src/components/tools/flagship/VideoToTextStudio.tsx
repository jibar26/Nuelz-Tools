import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Download, Sparkles, Loader2, Trash2 } from 'lucide-react';
import { FileDropzone } from '../../common/FileDropzone';
import { CopyButton } from '../../common/CopyButton';
import { downloadBlob, formatBytes } from '../../../lib/security';
import { useFileTransfer } from '../../../lib/FileTransferContext';

interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
}

function fmtSrtTime(sec: number): string {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = Math.floor(s % 60);
  const ms = Math.round((s - Math.floor(s)) * 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

function fmtVttTime(sec: number): string {
  return fmtSrtTime(sec).replace(',', '.');
}

/**
 * Clean stuck Whisper syllable/word repetition loops (e.g. "ENGENGENG..." or repeated phrases).
 */
export function cleanWhisperHallucinations(raw: string): string {
  return raw
    .replace(/(.{2,14}?)\1{4,}/gi, '$1')
    .replace(/\b(\w+(?:\s+\w+){0,3})(?:\s+\1){3,}\b/gi, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Deterministically resample any decoded AudioBuffer to EXACT 16,000 Hz mono Float32Array.
 * Avoids mobile AudioContext({ sampleRate: 16000 }) bug where browsers return 44.1/48kHz audio!
 */
async function decodeAndResampleTo16kMono(
  mediaFile: File
): Promise<{ samples: Float32Array; origRate: number; duration: number; peak: number }> {
  const arrayBuf = await mediaFile.arrayBuffer();
  const decodeCtx = new AudioContext();
  let decoded: AudioBuffer;
  try {
    decoded = await decodeCtx.decodeAudioData(arrayBuf.slice(0));
  } finally {
    await decodeCtx.close();
  }

  const origRate = decoded.sampleRate;
  const duration = decoded.duration;
  const targetRate = 16000;
  const targetLen = Math.max(1, Math.ceil(duration * targetRate));

  let mono16k: Float32Array;

  if (origRate === targetRate && decoded.numberOfChannels === 1) {
    mono16k = new Float32Array(decoded.getChannelData(0));
  } else {
    try {
      const offline = new OfflineAudioContext(1, targetLen, targetRate);
      const src = offline.createBufferSource();
      src.buffer = decoded;
      src.connect(offline.destination);
      src.start(0);
      const rendered = await offline.startRendering();
      mono16k = new Float32Array(rendered.getChannelData(0));
    } catch {
      // Pure JS linear interpolation fallback if OfflineAudioContext is restricted
      const monoOrig = new Float32Array(decoded.length);
      const chCount = decoded.numberOfChannels;
      for (let c = 0; c < chCount; c++) {
        const d = decoded.getChannelData(c);
        for (let i = 0; i < d.length; i++) monoOrig[i] += d[i] / chCount;
      }
      mono16k = new Float32Array(targetLen);
      const ratio = origRate / targetRate;
      for (let i = 0; i < targetLen; i++) {
        const pos = i * ratio;
        const idx = Math.floor(pos);
        const frac = pos - idx;
        const s0 = monoOrig[Math.min(idx, monoOrig.length - 1)] || 0;
        const s1 = monoOrig[Math.min(idx + 1, monoOrig.length - 1)] || s0;
        mono16k[i] = s0 + (s1 - s0) * frac;
      }
    }
  }

  // Normalize gentle gain if audio is quiet so Whisper hears clear speech
  let peak = 0;
  for (let i = 0; i < mono16k.length; i++) {
    const a = Math.abs(mono16k[i]);
    if (a > peak) peak = a;
  }
  if (peak > 0.001 && peak < 0.75) {
    const gain = Math.min(8, 0.88 / peak);
    for (let i = 0; i < mono16k.length; i++) {
      mono16k[i] = Math.max(-1, Math.min(1, mono16k[i] * gain));
    }
  }

  return { samples: mono16k, origRate, duration, peak };
}

export function VideoToTextStudio() {
  const { consumePendingFile } = useFileTransfer();
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [language, setLanguage] = useState<'indonesian' | 'english' | 'auto'>('indonesian');
  const [modelTier, setModelTier] = useState<'base' | 'tiny'>('base');
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [plainText, setPlainText] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [audioDiag, setAudioDiag] = useState('');
  const [liveListening, setLiveListening] = useState(false);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    const f = consumePendingFile();
    if (f && (f.type.startsWith('video/') || f.type.startsWith('audio/'))) {
      handleSelectFile(f);
    }
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function handleSelectFile(f: File | null) {
    setFile(f);
    setAudioDiag('');
    setProgress('');
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(f ? URL.createObjectURL(f) : '');
  }

  async function runLocalWhisper() {
    if (!file) return;
    setBusy(true);
    setProgress('Mengekstrak & resampling audio tepat ke 16.000 Hz mono...');
    try {
      const { samples, origRate, duration, peak } = await decodeAndResampleTo16kMono(file);
      setAudioDiag(`Audio siap: ${duration.toFixed(1)} dtk · ${origRate} Hz → 16.000 Hz Mono`);

      if (peak < 0.0005) {
        setProgress('Track audio pada file ini tampak hening/kosong. Pastikan video memiliki suara.');
        setBusy(false);
        return;
      }

      const modelId = modelTier === 'base' ? 'Xenova/whisper-base' : 'Xenova/whisper-tiny';
      setProgress(
        `Memuat model gratis ${modelTier === 'base' ? 'Whisper Base (Akurat Indonesia, ~75 MB pertama kali)' : 'Whisper Tiny (Cepat, ~40 MB)'} di browser...`
      );

      const modUrl = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1';
      const transformers = await import(/* @vite-ignore */ modUrl);
      if (transformers.env) {
        transformers.env.allowLocalModels = false;
      }

      const transcriber = await transformers.pipeline('automatic-speech-recognition', modelId, {
        dtype: 'q8',
        progress_callback: (info: { status?: string; file?: string; progress?: number }) => {
          if (typeof info?.progress === 'number') {
            setProgress(
              `Mengunduh model lokal gratis (${info.file ? info.file.split('/').pop() : 'ONNX'}): ${Math.round(info.progress)}%`
            );
          }
        },
      });

      setProgress('Mentranskripsi suara ke script teks secara lokal (mohon tunggu)...');

      const opts: Record<string, unknown> = {
        task: 'transcribe',
        chunk_length_s: 25,
        stride_length_s: 4,
        return_timestamps: true,
        no_repeat_ngram_size: 3,
        repetition_penalty: 1.15,
      };
      if (language !== 'auto') {
        opts.language = language;
      }

      const output = await transcriber(samples, opts);

      const rawChunks: TranscriptSegment[] = (output.chunks || [])
        .map((c: { timestamp?: [number, number | null]; text?: string }, i: number) => ({
          start: c.timestamp?.[0] ?? i * 5,
          end: c.timestamp?.[1] ?? (c.timestamp?.[0] ?? i * 5) + 4,
          text: cleanWhisperHallucinations(String(c.text || '')),
        }))
        .filter((c: TranscriptSegment) => c.text.length > 0);

      if (rawChunks.length > 0) {
        setSegments(rawChunks);
        setPlainText(rawChunks.map((c) => c.text).join(' '));
      } else {
        const cleaned = cleanWhisperHallucinations(String(output.text || ''));
        setPlainText(cleaned);
        setSegments(cleaned ? [{ start: 0, end: duration, text: cleaned }] : []);
      }
      setProgress('Transkripsi selesai 100% lokal di perangkat Anda!');
    } catch (err) {
      setProgress(
        `Gagal memproses Whisper lokal (${err instanceof Error ? err.message : 'Format media tidak didukung'}). Coba pilih model Whisper Tiny atau gunakan mode Dikte Langsung.`
      );
    } finally {
      setBusy(false);
    }
  }

  function toggleLiveSpeech() {
    if (liveListening) {
      recognitionRef.current?.stop();
      setLiveListening(false);
      return;
    }

    const SpeechRec =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;

    if (!SpeechRec) {
      setProgress('Browser Anda belum mendukung Web Speech API. Gunakan Chrome/Edge atau mode Whisper Lokal.');
      return;
    }

    const rec = new (SpeechRec as new () => {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      onresult: (e: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    })();
    rec.lang = language === 'english' ? 'en-US' : 'id-ID';
    rec.continuous = true;
    rec.interimResults = true;
    const startMs = Date.now();

    rec.onresult = (e) => {
      const finals: string[] = [];
      for (let i = 0; i < e.results.length; i++) {
        finals.push(e.results[i][0].transcript.trim());
      }
      const joined = finals.join(' ');
      setPlainText(joined);
      setSegments([{ start: 0, end: Math.max(1, (Date.now() - startMs) / 1000), text: joined }]);
    };
    rec.onerror = () => setLiveListening(false);
    rec.onend = () => setLiveListening(false);
    rec.start();
    recognitionRef.current = rec;
    setLiveListening(true);
    setProgress('Mendengarkan suara langsung dari mikrofon...');
  }

  function exportFormat(fmt: 'txt' | 'srt' | 'vtt') {
    if (fmt === 'txt') {
      downloadBlob(new Blob([plainText], { type: 'text/plain;charset=utf-8' }), 'nuelz-script.txt');
    } else if (fmt === 'srt') {
      const srt = segments
        .map((s, i) => `${i + 1}\n${fmtSrtTime(s.start)} --> ${fmtSrtTime(s.end)}\n${s.text}\n`)
        .join('\n');
      downloadBlob(new Blob([srt], { type: 'text/plain;charset=utf-8' }), 'nuelz-subtitle.srt');
    } else {
      const vtt =
        'WEBVTT\n\n' +
        segments
          .map((s) => `${fmtVttTime(s.start)} --> ${fmtVttTime(s.end)}\n${s.text}\n`)
          .join('\n');
      downloadBlob(new Blob([vtt], { type: 'text/vtt;charset=utf-8' }), 'nuelz-subtitle.vtt');
    }
  }

  return (
    <div className="space-y-5">
      <div className="p-4 rounded-xl bg-[var(--sage)]/15 border border-[var(--sage)]/30 text-xs text-[var(--ink-muted)] leading-relaxed">
        <strong className="text-[var(--sage-ink)]">100% Gratis Tanpa Token AI Berbayar:</strong> Audio
        diekstrak &amp; di-resample tepat ke <strong>16 kHz Mono</strong> lalu ditranskrip oleh{' '}
        <strong>Whisper Base ONNX</strong> langsung di browser (akurat untuk Bahasa Indonesia &amp; Inggris),
        atau gunakan tombol <strong>Dikte Langsung</strong> untuk hasil instan.
      </div>

      <FileDropzone
        accept="video/*,audio/*"
        compact={Boolean(file)}
        label={
          file
            ? `File terpilih: ${file.name} (${formatBytes(file.size)})`
            : 'Tarik file Video (MP4/WebM) atau Audio (MP3/WAV/M4A) ke sini'
        }
        hint="Audio diproses & di-resample 100% lokal di perangkatmu tanpa diunggah ke server."
        onFiles={(picked) => handleSelectFile(picked[0] || null)}
      />

      {previewUrl && file && (
        <div className="p-3 rounded-xl bg-[var(--canvas-alt)] border border-[var(--glass-border)] space-y-2">
          {file.type.startsWith('video/') ? (
            <video controls src={previewUrl} className="w-full max-h-56 rounded-lg bg-black" />
          ) : (
            <audio controls src={previewUrl} className="w-full" />
          )}
          {audioDiag && <p className="text-[11px] font-mono-code text-[var(--sage-ink)]">{audioDiag}</p>}
        </div>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end">
        <label className="space-y-1 text-xs font-semibold">
          <span>Bahasa Audio</span>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as 'indonesian' | 'english' | 'auto')}
            className="input-floral w-full py-2 text-xs"
          >
            <option value="indonesian">Bahasa Indonesia</option>
            <option value="english">English</option>
            <option value="auto">Deteksi Otomatis</option>
          </select>
        </label>

        <label className="space-y-1 text-xs font-semibold">
          <span>Model Whisper Lokal (Gratis)</span>
          <select
            value={modelTier}
            onChange={(e) => setModelTier(e.target.value as 'base' | 'tiny')}
            className="input-floral w-full py-2 text-xs"
          >
            <option value="base">Whisper Base (Akurat Indonesia)</option>
            <option value="tiny">Whisper Tiny (Lebih Ringan)</option>
          </select>
        </label>

        <button
          type="button"
          disabled={!file || busy}
          onClick={runLocalWhisper}
          className="btn-primary px-4 py-2.5 rounded-xl text-xs inline-flex items-center justify-center gap-1.5"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {busy ? 'Mentranskripsi...' : 'Transkrip File'}
        </button>

        <button
          type="button"
          onClick={toggleLiveSpeech}
          className={`px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
            liveListening ? 'bg-[var(--terracotta)] text-white' : 'btn-secondary'
          }`}
        >
          {liveListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-[var(--berry)]" />}
          {liveListening ? 'Stop Dikte' : 'Dikte Mikrofon'}
        </button>
      </div>

      {progress && (
        <p role="status" className="text-xs font-medium text-[var(--berry)]">
          {progress}
        </p>
      )}

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold">Hasil Script / Transkrip (Bisa Diedit Langsung)</span>
          <div className="flex flex-wrap gap-1.5">
            <CopyButton text={plainText} />
            <button
              type="button"
              disabled={!plainText}
              onClick={() => exportFormat('txt')}
              className="btn-secondary px-3 py-1.5 rounded-xl text-xs inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" /> TXT
            </button>
            <button
              type="button"
              disabled={segments.length === 0}
              onClick={() => exportFormat('srt')}
              className="btn-secondary px-3 py-1.5 rounded-xl text-xs inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" /> SRT
            </button>
            <button
              type="button"
              disabled={segments.length === 0}
              onClick={() => exportFormat('vtt')}
              className="btn-secondary px-3 py-1.5 rounded-xl text-xs inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" /> VTT
            </button>
            {plainText && (
              <button
                type="button"
                onClick={() => {
                  setPlainText('');
                  setSegments([]);
                }}
                aria-label="Bersihkan hasil"
                className="btn-secondary p-1.5 rounded-xl text-[var(--terracotta)]"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
        <textarea
          rows={10}
          value={plainText}
          onChange={(e) => setPlainText(e.target.value)}
          placeholder="Hasil transkrip video/audio akan tampil di sini..."
          className="input-floral w-full text-sm leading-relaxed"
        />
      </div>
    </div>
  );
}
