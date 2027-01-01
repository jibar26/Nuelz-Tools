import { useId, useRef, useState } from 'react';
import { UploadCloud } from 'lucide-react';

interface FileDropzoneProps {
  accept?: string;
  multiple?: boolean;
  label?: string;
  hint?: string;
  onFiles: (files: File[]) => void;
  compact?: boolean;
}

export function FileDropzone({
  accept,
  multiple = false,
  label = 'Tarik & lepas file ke sini, atau klik untuk memilih',
  hint = 'Diproses 100% lokal di perangkatmu — tidak pernah disimpan ke database.',
  onFiles,
  compact = false,
}: FileDropzoneProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function handleList(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    onFiles(Array.from(fileList));
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        handleList(e.dataTransfer.files);
      }}
      className={`relative rounded-2xl border-2 border-dashed transition-colors text-center ${
        compact ? 'p-5' : 'p-8 sm:p-10'
      } ${
        dragging
          ? 'border-[var(--berry)] bg-[var(--petal)]/30'
          : 'border-[var(--berry)]/30 bg-[var(--canvas-alt)]/55 hover:border-[var(--berry)]/65'
      }`}
    >
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={(e) => {
          handleList(e.target.files);
          e.target.value = '';
        }}
        className="sr-only"
      />
      <label htmlFor={inputId} className="cursor-pointer flex flex-col items-center gap-2.5">
        <div className="w-12 h-12 rounded-2xl bg-[var(--berry)]/12 text-[var(--berry)] flex items-center justify-center">
          <UploadCloud className="w-6 h-6" aria-hidden="true" />
        </div>
        <span className="font-semibold text-sm sm:text-base text-[var(--ink)]">{label}</span>
        <span className="text-xs text-[var(--ink-muted)] max-w-md">{hint}</span>
      </label>
    </div>
  );
}
