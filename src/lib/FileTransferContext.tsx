import { createContext, useContext, useState } from 'react';

interface FileTransferState {
  pendingFile: File | null;
  pendingUrl: string | null;
  setPendingFile: (file: File | null) => void;
  setPendingUrl: (url: string | null) => void;
  consumePendingFile: () => File | null;
  consumePendingUrl: () => string | null;
}

const FileTransferContext = createContext<FileTransferState | null>(null);

export function FileTransferProvider({ children }: { children: React.ReactNode }) {
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingUrl, setPendingUrl] = useState<string | null>(null);

  function consumePendingFile(): File | null {
    const f = pendingFile;
    if (f) setPendingFile(null);
    return f;
  }

  function consumePendingUrl(): string | null {
    const u = pendingUrl;
    if (u) setPendingUrl(null);
    return u;
  }

  return (
    <FileTransferContext.Provider
      value={{
        pendingFile,
        pendingUrl,
        setPendingFile,
        setPendingUrl,
        consumePendingFile,
        consumePendingUrl,
      }}
    >
      {children}
    </FileTransferContext.Provider>
  );
}

export function useFileTransfer() {
  const ctx = useContext(FileTransferContext);
  if (!ctx) throw new Error('useFileTransfer must be used inside FileTransferProvider');
  return ctx;
}
