import { useEffect, useRef, useState } from 'react';
import { GIFEncoder, quantize, applyPalette } from 'gifenc';
import { Download, Mic, Square, Monitor, Play } from 'lucide-react';
import { FileDropzone } from '../../common/FileDropzone';
import { CopyButton } from '../../common/CopyButton';
import { downloadBlob, formatBytes } from '../../../lib/security';
import { useFileTransfer } from '../../../lib/FileTransferContext';

/** Encode AudioBuffer into 16-bit PCM WAV Blob */
function audioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length * numChannels * 2;
  const ab = new ArrayBuffer(44 + length);
  const view = new DataView(ab);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + length, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, length, true);
  let offset = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, buffer.getChannelData(c)[i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([ab], { type: 'audio/wav' });
}

function parseSrtTime(t: string): number {
  const m = t.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
  if (!m) return 0;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;
}

function fmtSub(sec: number, comma: boolean): string {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = Math.floor(s % 60);
  const ms = Math.round((s - Math.floor(s)) * 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}${comma ? ',' : '.'}${String(ms).padStart(3, '0')}`;
}

export function MediaSuite({ toolId }: { toolId: string }) {
  const { consumePendingFile } = useFileTransfer();
  const [file, setFile] = useState<File | null>(null);
  const [mediaUrl, setMediaUrl] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  // Audio state
  const [audioInfo, setAudioInfo] = useState<{ duration: number; sampleRate: number; channels: number; peakDb: string; rmsDb: string } | null>(null);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(10);
  const [fadeSec, setFadeSec] = useState(0.5);
  const [waveColor, setWaveColor] = useState('#A23D64');
  const [waveBg, setWaveBg] = useState('#FDF8F6');
  const waveCanvasRef = useRef<HTMLCanvasElement>(null);

  // Recorder state
  const [recording, setRecording] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState('');
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Video state
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoMeta, setVideoMeta] = useState<{ width: number; height: number; duration: number } | null>(null);
  const [gifFps, setGifFps] = useState(8);
  const [gifWidth, setGifWidth] = useState(360);
  const [videoScale, setVideoScale] = useState(0.75);
  const [frames, setFrames] = useState<string[]>([]);

  // Subtitle & Timecode state
  const [subInput, setSubInput] = useState('1\n00:00:01,000 --> 00:00:04,200\nHalo dari Nuelz Toolz!\n\n2\n00:00:04,800 --> 00:00:08,000\nSemua alat berjalan lokal di browser.');
  const [subShift, setSubShift] = useState(0);
  const [subFormat, setSubFormat] = useState<'srt' | 'vtt' | 'txt'>('vtt');
  const [burnText, setBurnText] = useState('Nuelz Toolz Floral Subtitle');

  // Timecode calculator
  const [tcA, setTcA] = useState('00:01:24:12');
  const [tcB, setTcB] = useState('00:00:38:18');
  const [tcFps, setTcFps] = useState(30);
  const [tcOp, setTcOp] = useState<'add' | 'sub'>('add');

  useEffect(() => {
    setStatus('');
    setAudioInfo(null);
    setVideoMeta(null);
    setFrames([]);
    const f = consumePendingFile();
    if (f) handlePickFile(f);
    return () => {
      if (mediaUrl) URL.revokeObjectURL(mediaUrl);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [toolId]);

  async function handlePickFile(f: File) {
    setFile(f);
    if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    const u = URL.createObjectURL(f);
    setMediaUrl(u);
    setStatus('');

    if (['audio-atlas', 'audio-normaliser', 'audio-trimmer', 'waveform-genny', 'audio-extractor'].includes(toolId)) {
      try {
        const ctx = new AudioContext();
        const buf = await ctx.decodeAudioData((await f.arrayBuffer()).slice(0));
        await ctx.close();
        const ch = buf.getChannelData(0);
        let peak = 0;
        let sq = 0;
        for (let i = 0; i < ch.length; i++) {
          const v = Math.abs(ch[i]);
          if (v > peak) peak = v;
          sq += ch[i] * ch[i];
        }
        const rms = Math.sqrt(sq / ch.length);
        setAudioInfo({
          duration: buf.duration,
          sampleRate: buf.sampleRate,
          channels: buf.numberOfChannels,
          peakDb: (20 * Math.log10(Math.max(peak, 1e-6))).toFixed(1),
          rmsDb: (20 * Math.log10(Math.max(rms, 1e-6))).toFixed(1),
        });
        setTrimStart(0);
        setTrimEnd(Number(buf.duration.toFixed(2)));
        setTimeout(() => drawWaveform(buf), 60);
      } catch {
        setStatus('Format audio/video tidak bisa didekode langsung oleh browser ini.');
      }
    }
  }

  function drawWaveform(buf: AudioBuffer) {
    const c = waveCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    const data = buf.getChannelData(0);
    ctx.fillStyle = waveBg;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = waveColor;
    const bars = 160;
    const step = Math.floor(data.length / bars);
    const barW = c.width / bars;
    for (let i = 0; i < bars; i++) {
      let max = 0;
      for (let j = 0; j < step; j++) {
        const v = Math.abs(data[i * step + j] || 0);
        if (v > max) max = v;
      }
      const h = Math.max(4, max * (c.height - 20));
      ctx.fillRect(i * barW + 1, (c.height - h) / 2, Math.max(1, barW - 2), h);
    }
  }

  async function processAudioExport(mode: 'extract' | 'normalize' | 'trim') {
    if (!file) return;
    setBusy(true);
    setStatus('Memproses audio di browser...');
    try {
      const ctx = new AudioContext();
      const src = await ctx.decodeAudioData((await file.arrayBuffer()).slice(0));
      let outBuf = src;

      if (mode === 'normalize') {
        let peak = 0;
        for (let c = 0; c < src.numberOfChannels; c++) {
          const d = src.getChannelData(c);
          for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
        }
        const gain = peak > 0 ? 0.96 / peak : 1;
        outBuf = ctx.createBuffer(src.numberOfChannels, src.length, src.sampleRate);
        for (let c = 0; c < src.numberOfChannels; c++) {
          const inp = src.getChannelData(c);
          const out = outBuf.getChannelData(c);
          for (let i = 0; i < inp.length; i++) out[i] = inp[i] * gain;
        }
      } else if (mode === 'trim') {
        const sSample = Math.max(0, Math.floor(trimStart * src.sampleRate));
        const eSample = Math.min(src.length, Math.floor(trimEnd * src.sampleRate));
        const len = Math.max(1, eSample - sSample);
        outBuf = ctx.createBuffer(src.numberOfChannels, len, src.sampleRate);
        const fadeSamples = Math.min(Math.floor(fadeSec * src.sampleRate), Math.floor(len / 2));
        for (let c = 0; c < src.numberOfChannels; c++) {
          const inp = src.getChannelData(c);
          const out = outBuf.getChannelData(c);
          for (let i = 0; i < len; i++) {
            let mult = 1;
            if (fadeSamples > 0 && i < fadeSamples) mult = i / fadeSamples;
            else if (fadeSamples > 0 && i > len - fadeSamples) mult = (len - i) / fadeSamples;
            out[i] = inp[sSample + i] * mult;
          }
        }
      }

      const wav = audioBufferToWav(outBuf);
      await ctx.close();
      downloadBlob(wav, `nuelz-${mode}.wav`);
      setStatus(`Audio WAV berhasil diunduh (${formatBytes(wav.size)}).`);
    } catch {
      setStatus('Gagal mengekspor audio.');
    } finally {
      setBusy(false);
    }
  }

  async function startRecording(kind: 'voice' | 'screen') {
    try {
      const stream =
        kind === 'voice'
          ? await navigator.mediaDevices.getUserMedia({ audio: true })
          : await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      streamRef.current = stream;
      const chunks: Blob[] = [];
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
      mr.onstop = () => {
        const blob = new Blob(chunks, { type: kind === 'voice' ? 'audio/webm' : 'video/webm' });
        setRecordedBlob(blob);
        setRecordedUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };
      mr.start();
      recorderRef.current = mr;
      setRecording(true);
      setStatus(kind === 'voice' ? 'Sedang merekam suara...' : 'Sedang merekam layar...');
    } catch {
      setStatus('Izin mikrofon/layar ditolak atau tidak tersedia di browser.');
    }
  }

  function stopRecording() {
    recorderRef.current?.stop();
    setRecording(false);
    setStatus('Rekaman selesai! Putar pratinjau atau unduh di bawah.');
  }

  async function handleVideoToGif() {
    const v = videoRef.current;
    if (!v || !videoMeta) return;
    setBusy(true);
    setStatus('Mengambil frame video dan menyusun animasi GIF...');
    try {
      const start = Math.max(0, trimStart);
      const end = Math.min(videoMeta.duration, Math.max(start + 0.5, trimEnd));
      const duration = Math.min(8, end - start);
      const totalFrames = Math.max(4, Math.floor(duration * gifFps));
      const h = Math.round((videoMeta.height / videoMeta.width) * gifWidth);
      const c = document.createElement('canvas');
      c.width = gifWidth;
      c.height = h;
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      const gif = GIFEncoder();

      for (let i = 0; i < totalFrames; i++) {
        v.currentTime = start + (i / gifFps);
        await new Promise((r) => {
          const onSeek = () => {
            v.removeEventListener('seeked', onSeek);
            r(null);
          };
          v.addEventListener('seeked', onSeek);
        });
        ctx.drawImage(v, 0, 0, gifWidth, h);
        const { data } = ctx.getImageData(0, 0, gifWidth, h);
        const palette = quantize(data, 128);
        const index = applyPalette(data, palette);
        gif.writeFrame(index, gifWidth, h, { palette, delay: Math.round(1000 / gifFps) });
      }
      gif.finish();
      const bytes = gif.bytes();
      downloadBlob(new Blob([bytes.buffer as ArrayBuffer], { type: 'image/gif' }), 'nuelz-video.gif');
      setStatus(`GIF berhasil dibuat (${totalFrames} frame, ${formatBytes(bytes.byteLength)})!`);
    } catch {
      setStatus('Gagal membuat GIF dari video ini.');
    } finally {
      setBusy(false);
    }
  }

  async function handleExtractFrames() {
    const v = videoRef.current;
    if (!v || !videoMeta) return;
    setBusy(true);
    const out: string[] = [];
    const c = document.createElement('canvas');
    c.width = Math.min(640, videoMeta.width);
    c.height = Math.round((videoMeta.height / videoMeta.width) * c.width);
    const ctx = c.getContext('2d')!;
    const count = 6;
    for (let i = 0; i < count; i++) {
      v.currentTime = (videoMeta.duration * (i + 0.5)) / count;
      await new Promise((r) => {
        const fn = () => {
          v.removeEventListener('seeked', fn);
          r(null);
        };
        v.addEventListener('seeked', fn);
      });
      ctx.drawImage(v, 0, 0, c.width, c.height);
      out.push(c.toDataURL('image/png'));
    }
    setFrames(out);
    setBusy(false);
    setStatus('6 frame utama berhasil diekstrak!');
  }

  async function handleReencodeVideo(mode: 'mute' | 'compress' | 'trim' | 'subtitle') {
    const v = videoRef.current;
    if (!v || !videoMeta) return;
    setBusy(true);
    setStatus('Merekam ulang video secara lokal di browser (tunggu hingga klip selesai diputar)...');
    try {
      const c = document.createElement('canvas');
      const sc = mode === 'compress' ? videoScale : 1;
      c.width = Math.max(160, Math.round(videoMeta.width * sc));
      c.height = Math.max(120, Math.round(videoMeta.height * sc));
      const ctx = c.getContext('2d')!;
      const stream = c.captureStream(24);
      const chunks: Blob[] = [];
      const mr = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm',
        videoBitsPerSecond: mode === 'compress' ? 850_000 : 2_200_000,
      });
      mr.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
      const done = new Promise<Blob>((res) => {
        mr.onstop = () => res(new Blob(chunks, { type: 'video/webm' }));
      });

      const startT = mode === 'trim' ? trimStart : 0;
      const endT = mode === 'trim' ? Math.min(videoMeta.duration, trimEnd) : Math.min(videoMeta.duration, 15);
      v.muted = true;
      v.currentTime = startT;
      await v.play();
      mr.start();

      const drawLoop = () => {
        if (v.paused || v.ended || v.currentTime >= endT) {
          v.pause();
          mr.stop();
          return;
        }
        ctx.drawImage(v, 0, 0, c.width, c.height);
        if (mode === 'subtitle' && burnText.trim()) {
          ctx.fillStyle = 'rgba(45,27,36,0.75)';
          ctx.fillRect(c.width * 0.08, c.height - 54, c.width * 0.84, 38);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = `600 ${Math.max(14, Math.round(c.height * 0.045))}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(burnText, c.width / 2, c.height - 29);
        }
        requestAnimationFrame(drawLoop);
      };
      drawLoop();

      const blob = await done;
      downloadBlob(blob, `nuelz-${mode}.webm`);
      setStatus(`Video WebM berhasil diunduh (${formatBytes(blob.size)}).`);
    } catch {
      setStatus('Gagal memproses video di browser.');
    } finally {
      setBusy(false);
    }
  }

  // Timecode Calculator
  if (toolId === 'timecode-calc') {
    const parseTc = (s: string) => {
      const [h, m, sec, f] = s.split(':').map((n) => parseInt(n, 10) || 0);
      return ((h * 3600 + m * 60 + sec) * tcFps) + f;
    };
    const toTc = (totalFrames: number) => {
      const fSafe = Math.max(0, Math.round(totalFrames));
      const f = fSafe % tcFps;
      const totalSec = Math.floor(fSafe / tcFps);
      const s = totalSec % 60;
      const m = Math.floor(totalSec / 60) % 60;
      const h = Math.floor(totalSec / 3600);
      return [h, m, s, f].map((x) => String(x).padStart(2, '0')).join(':');
    };
    const resFrames = tcOp === 'add' ? parseTc(tcA) + parseTc(tcB) : Math.max(0, parseTc(tcA) - parseTc(tcB));
    const resTc = toTc(resFrames);
    return (
      <div className="space-y-4 max-w-xl">
        <div className="grid sm:grid-cols-3 gap-3 text-xs">
          <label className="space-y-1">
            <span className="font-semibold">Timecode A (HH:MM:SS:FF)</span>
            <input value={tcA} onChange={(e) => setTcA(e.target.value)} className="input-floral w-full font-mono-code" />
          </label>
          <label className="space-y-1">
            <span className="font-semibold">Operasi &amp; FPS</span>
            <div className="flex gap-1.5">
              <select value={tcOp} onChange={(e) => setTcOp(e.target.value as 'add' | 'sub')} className="input-floral flex-1">
                <option value="add">+</option>
                <option value="sub">−</option>
              </select>
              <select value={tcFps} onChange={(e) => setTcFps(Number(e.target.value))} className="input-floral flex-1">
                {[24, 25, 30, 50, 60].map((f) => (
                  <option key={f} value={f}>{f} fps</option>
                ))}
              </select>
            </div>
          </label>
          <label className="space-y-1">
            <span className="font-semibold">Timecode B (HH:MM:SS:FF)</span>
            <input value={tcB} onChange={(e) => setTcB(e.target.value)} className="input-floral w-full font-mono-code" />
          </label>
        </div>
        <div className="p-5 rounded-2xl bg-[var(--canvas-alt)] border border-[var(--glass-border)] flex items-center justify-between">
          <div>
            <span className="text-xs text-[var(--ink-muted)] block">Hasil Timecode ({resFrames} frames · {(resFrames / tcFps).toFixed(2)} dtk)</span>
            <strong className="font-mono-code text-3xl text-[var(--berry)]">{resTc}</strong>
          </div>
          <CopyButton text={resTc} />
        </div>
      </div>
    );
  }

  // Subtitle Converter
  if (toolId === 'subtitle-converter') {
    const blocks = subInput
      .trim()
      .split(/\n\s*\n/)
      .map((b) => {
        const lines = b.split('\n').map((l) => l.trim()).filter(Boolean);
        const timeIdx = lines.findIndex((l) => l.includes('-->'));
        if (timeIdx === -1) return null;
        const [a, bStr] = lines[timeIdx].split('-->');
        return {
          start: Math.max(0, parseSrtTime(a) + subShift),
          end: Math.max(0.1, parseSrtTime(bStr) + subShift),
          text: lines.slice(timeIdx + 1).join('\n'),
        };
      })
      .filter(Boolean) as { start: number; end: number; text: string }[];

    const converted =
      subFormat === 'txt'
        ? blocks.map((b) => b.text).join('\n')
        : subFormat === 'vtt'
        ? 'WEBVTT\n\n' + blocks.map((b) => `${fmtSub(b.start, false)} --> ${fmtSub(b.end, false)}\n${b.text}`).join('\n\n')
        : blocks.map((b, i) => `${i + 1}\n${fmtSub(b.start, true)} --> ${fmtSub(b.end, true)}\n${b.text}`).join('\n\n');

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-2 font-semibold">
            Format Tujuan:
            <select value={subFormat} onChange={(e) => setSubFormat(e.target.value as 'srt' | 'vtt' | 'txt')} className="input-floral py-1">
              <option value="vtt">WebVTT (.vtt)</option>
              <option value="srt">SubRip (.srt)</option>
              <option value="txt">Plain Text (.txt)</option>
            </select>
          </label>
          <label className="flex items-center gap-2 font-semibold">
            Geser Waktu (detik):
            <input type="number" step={0.5} value={subShift} onChange={(e) => setSubShift(Number(e.target.value))} className="input-floral w-24 py-1" />
          </label>
          <CopyButton text={converted} />
          <button
            type="button"
            onClick={() => downloadBlob(new Blob([converted], { type: 'text/plain;charset=utf-8' }), `nuelz-subtitle.${subFormat}`)}
            className="btn-primary px-3.5 py-1.5 rounded-xl text-xs inline-flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> Unduh .{subFormat}
          </button>
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          <textarea rows={11} value={subInput} onChange={(e) => setSubInput(e.target.value)} className="input-floral font-mono-code text-xs" placeholder="Tempel SRT atau VTT di sini..." />
          <textarea rows={11} readOnly value={converted} className="input-floral font-mono-code text-xs bg-[var(--canvas-alt)]" />
        </div>
      </div>
    );
  }

  // Voice & Screen Recorders
  if (toolId === 'voice-recorder' || toolId === 'screen-recorder') {
    const isVoice = toolId === 'voice-recorder';
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-3">
          {!recording ? (
            <button type="button" onClick={() => startRecording(isVoice ? 'voice' : 'screen')} className="btn-primary px-5 py-2.5 rounded-xl text-sm inline-flex items-center gap-2">
              {isVoice ? <Mic className="w-4 h-4" /> : <Monitor className="w-4 h-4" />}
              {isVoice ? 'Mulai Rekam Suara' : 'Mulai Rekam Layar'}
            </button>
          ) : (
            <button type="button" onClick={stopRecording} className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-[var(--terracotta)] text-white inline-flex items-center gap-2 cursor-pointer">
              <Square className="w-4 h-4" /> Hentikan Rekaman
            </button>
          )}
          {recordedBlob && (
            <button
              type="button"
              onClick={() => downloadBlob(recordedBlob, isVoice ? 'nuelz-voice.webm' : 'nuelz-screen.webm')}
              className="btn-secondary px-4 py-2.5 rounded-xl text-sm inline-flex items-center gap-2"
            >
              <Download className="w-4 h-4" /> Unduh Rekaman ({formatBytes(recordedBlob.size)})
            </button>
          )}
        </div>
        {recordedUrl && (isVoice ? <audio controls src={recordedUrl} className="w-full" /> : <video controls src={recordedUrl} className="w-full max-h-96 rounded-xl bg-black" />)}
        {status && <p className="text-xs text-[var(--sage-ink)] font-medium">{status}</p>}
      </div>
    );
  }

  const isAudioTool = ['audio-atlas', 'audio-extractor', 'audio-normaliser', 'audio-trimmer', 'waveform-genny'].includes(toolId);

  return (
    <div className="space-y-5">
      <FileDropzone
        accept={toolId === 'audio-extractor' || !isAudioTool ? 'video/*,audio/*' : 'audio/*,video/*'}
        compact={Boolean(file)}
        label={file ? `File aktif: ${file.name} (${formatBytes(file.size)})` : 'Pilih atau tarik file Audio / Video ke sini'}
        onFiles={(picked) => picked[0] && handlePickFile(picked[0])}
      />

      {file && isAudioTool && (
        <div className="space-y-4">
          <audio controls src={mediaUrl} className="w-full" />
          <canvas ref={waveCanvasRef} width={760} height={150} className="w-full h-36 rounded-xl border border-[var(--glass-border)]" />

          {audioInfo && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">Durasi<strong className="block text-sm">{audioInfo.duration.toFixed(2)} dtk</strong></div>
              <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">Sample Rate<strong className="block text-sm">{audioInfo.sampleRate} Hz</strong></div>
              <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">Kanal<strong className="block text-sm">{audioInfo.channels === 2 ? 'Stereo' : `${audioInfo.channels}ch`}</strong></div>
              <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">Peak<strong className="block text-sm">{audioInfo.peakDb} dB</strong></div>
              <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">RMS<strong className="block text-sm">{audioInfo.rmsDb} dB</strong></div>
            </div>
          )}

          {toolId === 'audio-trimmer' && (
            <div className="grid sm:grid-cols-3 gap-3 text-xs max-w-xl">
              <label className="space-y-1"><span className="font-semibold">Mulai (dtk)</span><input type="number" step={0.1} min={0} value={trimStart} onChange={(e) => setTrimStart(Number(e.target.value))} className="input-floral w-full" /></label>
              <label className="space-y-1"><span className="font-semibold">Selesai (dtk)</span><input type="number" step={0.1} min={0.1} value={trimEnd} onChange={(e) => setTrimEnd(Number(e.target.value))} className="input-floral w-full" /></label>
              <label className="space-y-1"><span className="font-semibold">Fade In/Out (dtk)</span><input type="number" step={0.1} min={0} value={fadeSec} onChange={(e) => setFadeSec(Number(e.target.value))} className="input-floral w-full" /></label>
            </div>
          )}

          {toolId === 'waveform-genny' && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-1.5">Warna Gelombang <input type="color" value={waveColor} onChange={(e) => setWaveColor(e.target.value)} /></label>
              <label className="flex items-center gap-1.5">Latar <input type="color" value={waveBg} onChange={(e) => setWaveBg(e.target.value)} /></label>
              <button
                type="button"
                onClick={() => waveCanvasRef.current?.toBlob((b) => b && downloadBlob(b, 'nuelz-waveform.png'))}
                className="btn-primary px-4 py-2 rounded-xl text-xs inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Unduh Waveform PNG
              </button>
            </div>
          )}

          {['audio-extractor', 'audio-normaliser', 'audio-trimmer'].includes(toolId) && (
            <button
              type="button"
              disabled={busy}
              onClick={() => processAudioExport(toolId === 'audio-normaliser' ? 'normalize' : toolId === 'audio-trimmer' ? 'trim' : 'extract')}
              className="btn-primary px-5 py-2.5 rounded-xl text-sm inline-flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              {busy ? 'Memproses...' : 'Ekspor WAV Lokal'}
            </button>
          )}
        </div>
      )}

      {file && !isAudioTool && (
        <div className="space-y-4">
          <video
            ref={videoRef}
            controls
            src={mediaUrl}
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              setVideoMeta({ width: v.videoWidth, height: v.videoHeight, duration: v.duration });
              setTrimEnd(Math.min(6, Number(v.duration.toFixed(1))));
            }}
            className="w-full max-h-80 rounded-xl bg-black"
          />

          {videoMeta && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">Resolusi<strong className="block text-sm">{videoMeta.width} × {videoMeta.height}</strong></div>
              <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">Durasi<strong className="block text-sm">{videoMeta.duration.toFixed(2)} dtk</strong></div>
              <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">Rasio<strong className="block text-sm">{(videoMeta.width / Math.max(1, videoMeta.height)).toFixed(2)}</strong></div>
              <div className="p-3 rounded-xl bg-[var(--canvas-alt)]">Ukuran<strong className="block text-sm">{formatBytes(file.size)}</strong></div>
            </div>
          )}

          {toolId === 'video-to-gif' && (
            <div className="flex flex-wrap items-end gap-3 text-xs">
              <label className="space-y-1"><span className="font-semibold block">Mulai (dtk)</span><input type="number" min={0} step={0.5} value={trimStart} onChange={(e) => setTrimStart(Number(e.target.value))} className="input-floral w-24" /></label>
              <label className="space-y-1"><span className="font-semibold block">Selesai (dtk)</span><input type="number" min={0.5} step={0.5} value={trimEnd} onChange={(e) => setTrimEnd(Number(e.target.value))} className="input-floral w-24" /></label>
              <label className="space-y-1"><span className="font-semibold block">FPS</span><input type="number" min={4} max={15} value={gifFps} onChange={(e) => setGifFps(Number(e.target.value))} className="input-floral w-20" /></label>
              <label className="space-y-1"><span className="font-semibold block">Lebar (px)</span><input type="number" min={160} max={640} value={gifWidth} onChange={(e) => setGifWidth(Number(e.target.value))} className="input-floral w-24" /></label>
              <button type="button" disabled={busy} onClick={handleVideoToGif} className="btn-primary px-4 py-2 rounded-xl text-xs inline-flex items-center gap-1.5">
                <Play className="w-3.5 h-3.5" /> Buat GIF
              </button>
            </div>
          )}

          {toolId === 'frame-extractor' && (
            <div className="space-y-3">
              <button type="button" disabled={busy} onClick={handleExtractFrames} className="btn-primary px-4 py-2 rounded-xl text-xs">
                Ekstrak 6 Frame Utama
              </button>
              {frames.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {frames.map((src, i) => (
                    <a key={i} href={src} download={`frame-${i + 1}.png`} className="block rounded-xl overflow-hidden border border-[var(--glass-border)]">
                      <img src={src} alt={`Frame ${i + 1}`} className="w-full aspect-video object-cover" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}

          {toolId === 'video-compressor' && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="font-semibold">Skala Resolusi ({Math.round(videoScale * 100)}%):
                <input type="range" min={0.35} max={1} step={0.05} value={videoScale} onChange={(e) => setVideoScale(Number(e.target.value))} className="ml-2 accent-[var(--berry)]" />
              </label>
              <button type="button" disabled={busy} onClick={() => handleReencodeVideo('compress')} className="btn-primary px-4 py-2 rounded-xl text-xs">Kompres &amp; Unduh WebM</button>
            </div>
          )}

          {toolId === 'video-muter' && (
            <button type="button" disabled={busy} onClick={() => handleReencodeVideo('mute')} className="btn-primary px-4 py-2 rounded-xl text-xs">Hilangkan Suara &amp; Unduh WebM</button>
          )}

          {toolId === 'video-trimmer' && (
            <div className="flex flex-wrap items-end gap-3 text-xs">
              <label className="space-y-1"><span className="font-semibold block">Mulai (dtk)</span><input type="number" min={0} step={0.5} value={trimStart} onChange={(e) => setTrimStart(Number(e.target.value))} className="input-floral w-24" /></label>
              <label className="space-y-1"><span className="font-semibold block">Selesai (dtk)</span><input type="number" min={0.5} step={0.5} value={trimEnd} onChange={(e) => setTrimEnd(Number(e.target.value))} className="input-floral w-24" /></label>
              <button type="button" disabled={busy} onClick={() => handleReencodeVideo('trim')} className="btn-primary px-4 py-2 rounded-xl text-xs">Potong &amp; Unduh WebM</button>
            </div>
          )}

          {toolId === 'subtitle-studio' && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <input value={burnText} onChange={(e) => setBurnText(e.target.value)} className="input-floral flex-1 min-w-[220px]" placeholder="Teks subtitle yang akan ditempel ke video..." />
              <button type="button" disabled={busy} onClick={() => handleReencodeVideo('subtitle')} className="btn-primary px-4 py-2 rounded-xl text-xs">Tempel Subtitle &amp; Unduh WebM</button>
            </div>
          )}
        </div>
      )}

      {status && <p role="status" className="text-xs font-medium text-[var(--sage-ink)]">{status}</p>}
    </div>
  );
}
