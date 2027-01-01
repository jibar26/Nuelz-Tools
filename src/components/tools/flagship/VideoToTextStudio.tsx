import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Download, Sparkles, Loader2 } from 'lucide-react';
import { FileDropzone } from '../../common/FileDropzone';
import { CopyButton } from '../../common/CopyButton';
import { downloadBlob } from '../../../lib/security';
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

export function VideoToTextStudio() {
  const { consumePendingFile } = useFileTransfer();
  const [file, setFile] = useState<File | null>(null);
  const [language, setLanguage] = useState<'indonesian' | 'english'>('indonesian');
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [plainText, setPlainText] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [liveListening, setLiveListening] = useState(false);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    const f = consumePendingFile();
    if (f && (f.type.startsWith('video/') || f.type.startsWith('audio/'))) {
      setFile(f);
    }
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  async function decodeTo16kMono(mediaFile: File): Promise<Float32Array> {
    const arrayBuf = await mediaFile.arrayBuffer();
    const audioCtx = new AudioContext({ sampleRate: 16000 });
    try {
      const decoded = await audioCtx.decodeAudioData(arrayBuf.slice(0));
      const mono = new Float32Array(decoded.length);
      const chCount = decoded.numberOfChannels;
      for (let c = 0; c < chCount; c++) {
        const data = decoded.getChannelData(c);
        for (let i = 0; i < data.length; i++) mono[i] += data[i] / chCount;
      }
      return mono;
    } finally {
      await audioCtx.close();
    }
  }

  async function runLocalWhisper() {
    if (!file) return;
    setBusy(true);
    setProgress('Mengekstrak audio 16 kHz dari file video/audio secara lokal...');
    try {
      const audioSamples = await decodeTo16kMono(file);
      setProgress('Memuat model Whisper Tiny gratis (ONNX WebAssembly — pertama kali ~40 MB, lalu ter-cache di browser)...');

      // Load Transformers.js dynamically from jsDelivr CDN so bundle stays ultra-light and 100% free (no API key!)
      const modUrl = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1';
      const transformers = await import(/* @vite-ignore */ modUrl);
      const transcriber = await transformers.pipeline(
        'automatic-speech-recognition',
        'Xenova/whisper-tiny',
        {
          progress_callback: (info: { status?: string; progress?: number }) => {
            if (info?.progress) {
              setProgress(`Mengunduh model lokal gratis: ${Math.round(info.progress)}%`);
            }
          },
        }
      );

      setProgress('Mentranskripsi suara ke script teks di perangkat Anda...');
      const output = await transcriber(audioSamples, {
        language,
        task: 'transcribe',
        chunk_length_s: 30,
        stride_length_s: 5,
        return_timestamps: true,
      });

      const chunks: TranscriptSegment[] = (output.chunks || []).map(
        (c: { timestamp?: [number, number | null]; text?: string }, i: number) => ({
          start: c.timestamp?.[0] ?? i * 5,
          end: c.timestamp?.[1] ?? (c.timestamp?.[0] ?? i * 5) + 4,
          text: (c.text || '').trim(),
        })
      );

      if (chunks.length > 0) {
        setSegments(chunks);
        setPlainText(chunks.map((c) => c.text).join(' '));
      } else {
        const text = String(output.text || '').trim();
        setPlainText(text);
        setSegments([{ start: 0, end: 10, text }]);
      }
      setProgress('Transkripsi selesai 100% lokal tanpa biaya token API!');
    } catch (err) {
      setProgress(
        `Gagal memproses dengan Whisper lokal (${err instanceof Error ? err.message : 'Format tidak didukung'}). Coba gunakan mode Dikte / Live Speech di bawah atau konversi audio ke WAV terlebih dahulu.`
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
    rec.lang = language === 'indonesian' ? 'id-ID' : 'en-US';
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
        <strong className="text-[var(--sage-ink)]">100% Gratis Tanpa Token AI Berbayar:</strong> Transkripsi
        menggunakan model open-source <strong>Whisper Tiny ONNX</strong> langsung di browser perangkat Anda
        (tanpa upload file ke server), atau gunakan tombol <strong>Dikte Langsung</strong> untuk hasil instan.
      </div>

      <FileDropzone
        accept="video/*,audio/*"
        compact={Boolean(file)}
        label={file ? `File terpilih: ${file.name}` : 'Tarik file Video (MP4/WebM) atau Audio (MP3/WAV/M4A) ke sini'}
        hint="Audio diekstrak langsung di browser untuk dibuat script teks, SRT, atau VTT."
        onFiles={(picked) => setFile(picked[0] || null)}
      />

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs font-semibold">
          <span>Bahasa:</span>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as 'indonesian' | 'english')}
            className="input-floral py-1.5 text-xs"
          >
            <option value="indonesian">Bahasa Indonesia</option>
            <option value="english">English</option>
          </select>
        </label>

        <button
          type="button"
          disabled={!file || busy}
          onClick={runLocalWhisper}
          className="btn-primary px-4 py-2 rounded-xl text-xs inline-flex items-center gap-1.5"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {busy ? 'Mentranskripsi...' : 'Transkrip File (Whisper Lokal Gratis)'}
        </button>

        <button
          type="button"
          onClick={toggleLiveSpeech}
          className={`px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
            liveListening ? 'bg-[var(--terracotta)] text-white' : 'btn-secondary'
          }`}
        >
          {liveListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-[var(--berry)]" />}
          {liveListening ? 'Hentikan Dikte Mikrofon' : 'Dikte Langsung (Gratis Instan)'}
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
          <div className="flex flex-wrap gap-2">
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
