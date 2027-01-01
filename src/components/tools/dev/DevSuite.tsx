import { useState } from 'react';
import YAML from 'yaml';
import { Lock, Unlock, RefreshCw, Send } from 'lucide-react';
import { CopyButton } from '../../common/CopyButton';
import { FileDropzone } from '../../common/FileDropzone';
import { downloadBlob, isSafeHttpUrl } from '../../../lib/security';

const HTTP_CODES = [
  { code: 200, name: 'OK', desc: 'Permintaan berhasil dan respons dikirim.' },
  { code: 201, name: 'Created', desc: 'Resource baru berhasil dibuat di server.' },
  { code: 204, name: 'No Content', desc: 'Berhasil namun tidak ada body respons.' },
  { code: 301, name: 'Moved Permanently', desc: 'URL pindah permanen ke lokasi baru.' },
  { code: 302, name: 'Found', desc: 'Redirect sementara ke URL lain.' },
  { code: 304, name: 'Not Modified', desc: 'Cache klien masih segar, tidak perlu unduh ulang.' },
  { code: 400, name: 'Bad Request', desc: 'Format input atau parameter klien tidak valid.' },
  { code: 401, name: 'Unauthorized', desc: 'Memerlukan autentikasi/token yang valid.' },
  { code: 403, name: 'Forbidden', desc: 'Server menolak akses meski sudah autentikasi.' },
  { code: 404, name: 'Not Found', desc: 'Resource yang diminta tidak ditemukan.' },
  { code: 409, name: 'Conflict', desc: 'Konflik dengan state resource saat ini.' },
  { code: 422, name: 'Unprocessable Entity', desc: 'Struktur valid tetapi gagal validasi semantik.' },
  { code: 429, name: 'Too Many Requests', desc: 'Melebihi batas rate limit permintaan.' },
  { code: 500, name: 'Internal Server Error', desc: 'Kesalahan tak terduga pada sisi server.' },
  { code: 502, name: 'Bad Gateway', desc: 'Upstream server mengirim respons tidak valid.' },
  { code: 503, name: 'Service Unavailable', desc: 'Server sedang sibuk atau pemeliharaan.' },
  { code: 504, name: 'Gateway Timeout', desc: 'Server upstream terlalu lama merespons.' },
];

const TW_CHEATS = [
  { cls: 'flex items-center justify-between', css: 'display: flex; align-items: center; justify-content: space-between;' },
  { cls: 'grid grid-cols-1 sm:grid-cols-3 gap-4', css: 'Responsive 3-column CSS grid with 1rem gap' },
  { cls: 'backdrop-blur-md bg-white/75', css: 'Glassmorphism translucent surface' },
  { cls: 'rounded-2xl shadow-lg border', css: '1rem border radius + elevation shadow' },
  { cls: 'truncate / line-clamp-2', css: 'Single-line ellipsis or 2-line clamp' },
  { cls: 'sticky top-0 z-30', css: 'Sticky navigation header' },
  { cls: 'sr-only / focus-visible:outline-2', css: 'Screen reader only / keyboard focus ring' },
  { cls: 'aspect-video object-cover', css: '16:9 media frame without distortion' },
];

const WORDS_PASS = ['mawar', 'tulip', 'kelopak', 'taman', 'kaca', 'embun', 'senja', 'harum', 'pelangi', 'bintang', 'daun', 'cahaya', 'angin', 'lembut', 'mekar', 'indah'];

export function DevSuite({ toolId }: { toolId: string }) {
  const [jsonIn, setJsonIn] = useState('{\n  "app": "Nuelz Toolz",\n  "theme": "Rose & Tulip Glassmorphism",\n  "zeroFileStorage": true,\n  "palette": ["#EDCE62", "#D26C55", "#A23D64", "#BC3F9B", "#E5BED0", "#8E996E"]\n}');
  const [jsonOut, setJsonOut] = useState('');
  const [jsonErr, setJsonErr] = useState('');

  // Regex
  const [regexPat, setRegexPat] = useState('#[0-9A-Fa-f]{6}');
  const [regexFlags, setRegexFlags] = useState('g');
  const [regexSample, setRegexSample] = useState('Palet Nuelz: #EDCE62, #D26C55, #A23D64, #BC3F9B, #E5BED0, #8E996E');

  // Cron
  const [cronExpr, setCronExpr] = useState('0 9 * * 1-5');

  // Search filter
  const [searchQ, setSearchQ] = useState('');

  // Meta tags
  const [metaTitle, setMetaTitle] = useState('Nuelz Toolz — Floral Creative Toolkit');
  const [metaDesc, setMetaDesc] = useState('120+ alat produktivitas, Edit PDF, Floral 3D QR, dan Transkrip lokal.');
  const [metaUrl, setMetaUrl] = useState('https://nuelz-toolz.vercel.app');

  // Request builder
  const [reqMethod, setReqMethod] = useState('GET');
  const [reqUrl, setReqUrl] = useState('https://jsonplaceholder.typicode.com/todos/1');
  const [reqResp, setReqResp] = useState('');

  // UUID & Password
  const [uuids, setUuids] = useState<string[]>(() => [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()]);
  const [pwLen, setPwLen] = useState(20);
  const [pwSymbols, setPwSymbols] = useState(true);
  const [password, setPassword] = useState('');

  // File Encrypter AES-256-GCM
  const [encFile, setEncFile] = useState<File | null>(null);
  const [encPass, setEncPass] = useState('');
  const [encStatus, setEncStatus] = useState('');

  // JWT / Cert / IBAN
  const [jwtIn, setJwtIn] = useState('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJhcHAiOiJOdWVseiBUb29seiIsInJvbGUiOiJjcmVhdG9yIiwiaWF0IjoxNzY3MjI1NjAwfQ.demo-signature');
  const [pemIn, setPemIn] = useState('');
  const [ibanIn, setIbanIn] = useState('DE89 3704 0044 0532 0130 00');

  if (toolId === 'json-formatter') {
    const runJson = (mode: 'pretty' | 'minify' | 'yaml') => {
      try {
        const parsed = jsonIn.trim().startsWith('{') || jsonIn.trim().startsWith('[') ? JSON.parse(jsonIn) : YAML.parse(jsonIn);
        setJsonErr('');
        setJsonOut(mode === 'pretty' ? JSON.stringify(parsed, null, 2) : mode === 'minify' ? JSON.stringify(parsed) : YAML.stringify(parsed));
      } catch (e) {
        setJsonErr(e instanceof Error ? e.message : 'Sintaks JSON/YAML tidak valid.');
      }
    };
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2 text-xs">
          <button type="button" onClick={() => runJson('pretty')} className="btn-primary px-3.5 py-2 rounded-xl">Rapikan JSON</button>
          <button type="button" onClick={() => runJson('minify')} className="btn-secondary px-3.5 py-2 rounded-xl">Minify JSON</button>
          <button type="button" onClick={() => runJson('yaml')} className="btn-secondary px-3.5 py-2 rounded-xl">JSON ↔ YAML</button>
          <CopyButton text={jsonOut || jsonIn} />
        </div>
        {jsonErr && <p role="alert" className="text-xs text-[var(--terracotta)] font-semibold">{jsonErr}</p>}
        <div className="grid md:grid-cols-2 gap-4">
          <textarea rows={12} value={jsonIn} onChange={(e) => setJsonIn(e.target.value)} className="input-floral font-mono-code text-xs" />
          <textarea rows={12} readOnly value={jsonOut} placeholder="Hasil format/konversi tampil di sini..." className="input-floral font-mono-code text-xs bg-[var(--canvas-alt)]" />
        </div>
      </div>
    );
  }

  if (toolId === 'regex-tester') {
    let matches: string[] = [];
    let err = '';
    try {
      const re = new RegExp(regexPat, regexFlags.includes('g') ? regexFlags : regexFlags + 'g');
      matches = Array.from(regexSample.matchAll(re)).map((m) => m[0]);
    } catch (e) {
      err = e instanceof Error ? e.message : 'Regex invalid';
    }
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <input value={regexPat} onChange={(e) => setRegexPat(e.target.value)} className="input-floral flex-1 font-mono-code" placeholder="Pattern regex..." />
          <input value={regexFlags} onChange={(e) => setRegexFlags(e.target.value)} className="input-floral w-20 font-mono-code" placeholder="gi" />
        </div>
        {err && <p className="text-xs text-[var(--terracotta)]">{err}</p>}
        <textarea rows={5} value={regexSample} onChange={(e) => setRegexSample(e.target.value)} className="input-floral w-full font-mono-code text-xs" />
        <div className="space-y-1.5">
          <p className="text-xs font-semibold">Kecocokan ditemukan ({matches.length}):</p>
          <div className="flex flex-wrap gap-1.5">
            {matches.map((m, i) => <span key={i} className="px-2.5 py-1 rounded-lg bg-[var(--petal)]/40 font-mono-code text-xs">{m}</span>)}
          </div>
        </div>
      </div>
    );
  }

  if (toolId === 'cron-builder') {
    const parts = cronExpr.trim().split(/\s+/);
    const valid = parts.length === 5;
    const explain = valid
      ? `Menit: ${parts[0]} · Jam: ${parts[1]} · Tgl: ${parts[2]} · Bulan: ${parts[3]} · Hari: ${parts[4]}`
      : 'Gunakan 5 field standar: menit jam tanggal bulan hari (contoh: 0 9 * * 1-5)';
    return (
      <div className="space-y-4 max-w-2xl">
        <div className="flex gap-2">
          <input value={cronExpr} onChange={(e) => setCronExpr(e.target.value)} className="input-floral flex-1 font-mono-code text-lg font-bold" />
          <CopyButton text={cronExpr} />
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          {[
            { l: 'Setiap 15 menit', v: '*/15 * * * *' },
            { l: 'Hari kerja 09:00', v: '0 9 * * 1-5' },
            { l: 'Tengah malam harian', v: '0 0 * * *' },
            { l: 'Awal bulan', v: '0 8 1 * *' },
          ].map((p) => (
            <button key={p.v} type="button" onClick={() => setCronExpr(p.v)} className="btn-secondary px-3 py-1.5 rounded-xl">{p.l}</button>
          ))}
        </div>
        <div className="p-4 rounded-xl bg-[var(--canvas-alt)] text-sm font-medium">{explain}</div>
      </div>
    );
  }

  if (toolId === 'http-status') {
    const list = HTTP_CODES.filter((c) => `${c.code} ${c.name} ${c.desc}`.toLowerCase().includes(searchQ.toLowerCase()));
    return (
      <div className="space-y-4">
        <input value={searchQ} onChange={(e) => setSearchQ(e.target.value)} placeholder="Cari kode HTTP (contoh: 404, unauthorized, rate limit)..." className="input-floral w-full max-w-md" />
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {list.map((c) => (
            <div key={c.code} className="p-3.5 rounded-xl bg-[var(--canvas-alt)] border border-[var(--glass-border)]">
              <div className="flex items-center gap-2"><strong className="font-mono-code text-lg text-[var(--berry)]">{c.code}</strong><span className="font-semibold text-sm">{c.name}</span></div>
              <p className="text-xs text-[var(--ink-muted)] mt-1">{c.desc}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (toolId === 'meta-tag-genny') {
    const esc = (s: string) => s.replace(/"/g, '&quot;').replace(/</g, '&lt;');
    const tags = `<title>${esc(metaTitle)}</title>\n<meta name="description" content="${esc(metaDesc)}" />\n<meta property="og:title" content="${esc(metaTitle)}" />\n<meta property="og:description" content="${esc(metaDesc)}" />\n<meta property="og:url" content="${esc(metaUrl)}" />\n<meta name="twitter:card" content="summary_large_image" />`;
    return (
      <div className="space-y-4 max-w-2xl">
        <div className="space-y-2.5 text-xs">
          <input value={metaTitle} onChange={(e) => setMetaTitle(e.target.value)} placeholder="Judul halaman" className="input-floral w-full" />
          <textarea rows={2} value={metaDesc} onChange={(e) => setMetaDesc(e.target.value)} placeholder="Deskripsi SEO" className="input-floral w-full" />
          <input value={metaUrl} onChange={(e) => setMetaUrl(e.target.value)} placeholder="https://domain.com" className="input-floral w-full" />
        </div>
        <div className="flex justify-between items-center"><span className="text-xs font-semibold">HTML Meta Tags</span><CopyButton text={tags} label="Salin HTML" /></div>
        <pre className="p-4 rounded-xl bg-[var(--canvas-alt)] font-mono-code text-xs overflow-x-auto">{tags}</pre>
      </div>
    );
  }

  if (toolId === 'request-builder') {
    const curlCmd = `curl -X ${reqMethod} "${reqUrl}" -H "Accept: application/json"`;
    async function testFetch() {
      if (!isSafeHttpUrl(reqUrl)) {
        setReqResp('URL harus memakai protokol http:// atau https://.');
        return;
      }
      setReqResp('Mengirim permintaan...');
      try {
        const res = await fetch(reqUrl, { method: reqMethod });
        const txt = await res.text();
        setReqResp(`HTTP ${res.status} ${res.statusText}\n\n${txt.slice(0, 4000)}`);
      } catch (e) {
        setReqResp(`Gagal mengambil respons (kemungkinan dibatasi CORS oleh server tujuan): ${e instanceof Error ? e.message : ''}`);
      }
    }
    return (
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-2">
          <select value={reqMethod} onChange={(e) => setReqMethod(e.target.value)} className="input-floral sm:w-28 font-mono-code font-bold">
            {['GET', 'POST', 'PUT', 'DELETE'].map((m) => <option key={m}>{m}</option>)}
          </select>
          <input value={reqUrl} onChange={(e) => setReqUrl(e.target.value)} className="input-floral flex-1 font-mono-code text-xs" />
          <button type="button" onClick={testFetch} className="btn-primary px-4 py-2 rounded-xl text-xs inline-flex items-center gap-1.5"><Send className="w-3.5 h-3.5" /> Uji Fetch</button>
        </div>
        <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[var(--canvas-alt)]">
          <code className="font-mono-code text-xs truncate">{curlCmd}</code>
          <CopyButton text={curlCmd} label="Salin cURL" />
        </div>
        {reqResp && <pre className="p-4 rounded-xl bg-[var(--canvas-alt)] font-mono-code text-xs overflow-auto max-h-72">{reqResp}</pre>}
      </div>
    );
  }

  if (toolId === 'tailwind-cheatsheet') {
    const items = TW_CHEATS.filter((x) => `${x.cls} ${x.css}`.toLowerCase().includes(searchQ.toLowerCase()));
    return (
      <div className="space-y-4">
        <input value={searchQ} onChange={(e) => setSearchQ(e.target.value)} placeholder="Cari utilitas Tailwind (flex, grid, blur, truncate)..." className="input-floral w-full max-w-md" />
        <div className="space-y-2">
          {items.map((x) => (
            <div key={x.cls} className="p-3 rounded-xl bg-[var(--canvas-alt)] flex flex-wrap items-center justify-between gap-2 text-xs">
              <code className="font-mono-code font-bold text-[var(--berry)]">{x.cls}</code>
              <span className="text-[var(--ink-muted)]">{x.css}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (toolId === 'uuid-genny') {
    const genBatch = () => setUuids(Array.from({ length: 8 }, () => crypto.randomUUID()));
    return (
      <div className="space-y-4 max-w-xl">
        <div className="flex gap-2">
          <button type="button" onClick={genBatch} className="btn-primary px-4 py-2 rounded-xl text-xs inline-flex items-center gap-1.5"><RefreshCw className="w-3.5 h-3.5" /> Buat 8 UUID v4 Baru</button>
          <CopyButton text={uuids.join('\n')} label="Salin Semua" />
        </div>
        <div className="space-y-1.5">
          {uuids.map((u) => (
            <div key={u} className="px-3.5 py-2 rounded-xl bg-[var(--canvas-alt)] flex items-center justify-between font-mono-code text-xs">
              <span>{u}</span>
              <CopyButton text={u} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (toolId === 'password-genny') {
    const generatePw = (passphrase = false) => {
      if (passphrase) {
        const arr = new Uint32Array(4);
        crypto.getRandomValues(arr);
        setPassword(Array.from(arr, (n) => WORDS_PASS[n % WORDS_PASS.length]).join('-') + '-' + (arr[0] % 90 + 10));
        return;
      }
      const charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789' + (pwSymbols ? '!@#$%^&*()-_=+[]' : '');
      const arr = new Uint32Array(pwLen);
      crypto.getRandomValues(arr);
      setPassword(Array.from(arr, (n) => charset[n % charset.length]).join(''));
    };
    const activePw = password || 'Klik tombol buat sandi kriptografis';
    return (
      <div className="space-y-4 max-w-xl">
        <div className="p-4 rounded-2xl bg-[var(--canvas-alt)] border border-[var(--glass-border)] flex items-center justify-between gap-3">
          <code className="font-mono-code text-base font-bold break-all text-[var(--berry)]">{activePw}</code>
          <CopyButton text={password} />
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="font-semibold">Panjang ({pwLen}): <input type="range" min={8} max={64} value={pwLen} onChange={(e) => setPwLen(Number(e.target.value))} className="ml-1 accent-[var(--berry)]" /></label>
          <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={pwSymbols} onChange={(e) => setPwSymbols(e.target.checked)} /> Sertakan Simbol</label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => generatePw(false)} className="btn-primary px-4 py-2 rounded-xl text-xs">Buat Password Acak</button>
          <button type="button" onClick={() => generatePw(true)} className="btn-secondary px-4 py-2 rounded-xl text-xs">Buat Passphrase Bunga</button>
        </div>
      </div>
    );
  }

  if (toolId === 'file-encrypter') {
    async function deriveKey(pass: string, salt: Uint8Array) {
      const baseKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
      return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: 120000, hash: 'SHA-256' }, baseKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    }
    async function runCrypto(mode: 'encrypt' | 'decrypt') {
      if (!encFile || encPass.length < 4) {
        setEncStatus('Pilih file dan masukkan sandi minimal 4 karakter.');
        return;
      }
      try {
        const raw = new Uint8Array(await encFile.arrayBuffer());
        if (mode === 'encrypt') {
          const salt = crypto.getRandomValues(new Uint8Array(16));
          const iv = crypto.getRandomValues(new Uint8Array(12));
          const key = await deriveKey(encPass, salt);
          const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, raw));
          const combined = new Uint8Array(28 + cipher.byteLength);
          combined.set(salt, 0);
          combined.set(iv, 16);
          combined.set(cipher, 28);
          downloadBlob(new Blob([combined.buffer as ArrayBuffer], { type: 'application/octet-stream' }), `${encFile.name}.nuelzenc`);
          setEncStatus('File berhasil dienkripsi dengan AES-256-GCM 100% lokal!');
        } else {
          const salt = raw.slice(0, 16);
          const iv = raw.slice(16, 28);
          const cipher = raw.slice(28);
          const key = await deriveKey(encPass, salt);
          const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
          downloadBlob(new Blob([plain]), encFile.name.replace(/\.nuelzenc$/i, '') || 'decrypted-file');
          setEncStatus('File berhasil didekripsi!');
        }
      } catch {
        setEncStatus('Gagal mendekripsi — periksa kembali kata sandi atau file.');
      }
    }
    return (
      <div className="space-y-4 max-w-xl">
        <FileDropzone compact={Boolean(encFile)} label={encFile ? `File: ${encFile.name}` : 'Pilih file untuk dienkripsi / didekripsi AES-256-GCM'} onFiles={(fs) => setEncFile(fs[0] || null)} />
        <input type="password" value={encPass} onChange={(e) => setEncPass(e.target.value)} placeholder="Masukkan kata sandi enkripsi..." className="input-floral w-full" />
        <div className="flex gap-2">
          <button type="button" onClick={() => runCrypto('encrypt')} className="btn-primary px-4 py-2 rounded-xl text-xs inline-flex items-center gap-1.5"><Lock className="w-3.5 h-3.5" /> Enkripsi (.nuelzenc)</button>
          <button type="button" onClick={() => runCrypto('decrypt')} className="btn-secondary px-4 py-2 rounded-xl text-xs inline-flex items-center gap-1.5"><Unlock className="w-3.5 h-3.5" /> Dekripsi</button>
        </div>
        {encStatus && <p className="text-xs font-medium text-[var(--sage-ink)]">{encStatus}</p>}
      </div>
    );
  }

  if (toolId === 'jwt-decoder') {
    const decodePart = (p?: string) => {
      if (!p) return null;
      try {
        const norm = p.replace(/-/g, '+').replace(/_/g, '/');
        return JSON.stringify(JSON.parse(atob(norm)), null, 2);
      } catch {
        return 'Format Base64URL tidak valid';
      }
    };
    const [hdr, pay] = jwtIn.trim().split('.');
    return (
      <div className="space-y-4">
        <textarea rows={3} value={jwtIn} onChange={(e) => setJwtIn(e.target.value)} className="input-floral w-full font-mono-code text-xs" placeholder="Tempel JWT di sini..." />
        <div className="grid md:grid-cols-2 gap-4">
          <div className="space-y-1"><span className="text-xs font-semibold">Header</span><pre className="p-3.5 rounded-xl bg-[var(--canvas-alt)] font-mono-code text-xs overflow-auto">{decodePart(hdr) || '—'}</pre></div>
          <div className="space-y-1"><span className="text-xs font-semibold">Payload</span><pre className="p-3.5 rounded-xl bg-[var(--canvas-alt)] font-mono-code text-xs overflow-auto">{decodePart(pay) || '—'}</pre></div>
        </div>
      </div>
    );
  }

  if (toolId === 'cert-decoder') {
    const clean = pemIn.replace(/-----BEGIN [^-]+-----|-----END [^-]+-----|\s+/g, '');
    let summary = 'Tempel sertifikat X.509 PEM (-----BEGIN CERTIFICATE-----...) untuk melihat panjang byte & struktur ASCII.';
    if (clean.length > 20) {
      try {
        const bin = atob(clean);
        const readable = bin.replace(/[^\x20-\x7E]+/g, ' ').replace(/\s+/g, ' ').trim();
        summary = `Ukuran DER: ${bin.length} bytes\nString terdeteksi (CN/Issuer/SAN): ${readable.slice(0, 600)}`;
      } catch {
        summary = 'Format Base64 PEM tidak valid.';
      }
    }
    return (
      <div className="space-y-3">
        <textarea rows={6} value={pemIn} onChange={(e) => setPemIn(e.target.value)} placeholder="-----BEGIN CERTIFICATE-----" className="input-floral w-full font-mono-code text-xs" />
        <pre className="p-4 rounded-xl bg-[var(--canvas-alt)] font-mono-code text-xs whitespace-pre-wrap">{summary}</pre>
      </div>
    );
  }

  // IBAN Checker (MOD-97)
  const cleanIban = ibanIn.replace(/\s+/g, '').toUpperCase();
  const validFormat = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(cleanIban);
  let mod97Valid = false;
  if (validFormat) {
    const rearranged = cleanIban.slice(4) + cleanIban.slice(0, 4);
    const expanded = rearranged.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
    let rem = 0;
    for (const ch of expanded) rem = (rem * 10 + Number(ch)) % 97;
    mod97Valid = rem === 1;
  }
  return (
    <div className="space-y-4 max-w-lg">
      <input value={ibanIn} onChange={(e) => setIbanIn(e.target.value)} className="input-floral w-full font-mono-code text-base" placeholder="DE89 3704 0044 0532 0130 00" />
      <div className={`p-4 rounded-xl text-sm font-semibold ${mod97Valid ? 'bg-[var(--sage)]/20 text-[var(--sage-ink)]' : 'bg-[var(--terracotta)]/15 text-[var(--terracotta)]'}`}>
        {mod97Valid ? `IBAN Valid (Negara: ${cleanIban.slice(0, 2)}, Checksum MOD-97 lolos)` : 'IBAN belum valid menurut standar ISO 13616 MOD-97.'}
      </div>
    </div>
  );
}
