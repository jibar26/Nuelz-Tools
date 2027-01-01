import { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { FileTransferProvider } from './lib/FileTransferContext';
import { HomePage } from './pages/HomePage';
import { ToolPage } from './pages/ToolPage';
import { SharedQrPage } from './pages/SharedQrPage';

export function App() {
  const [activeCategory, setActiveCategory] = useState('all');

  return (
    <BrowserRouter>
      <FileTransferProvider>
        <AppShell activeCategory={activeCategory} onSelectCategory={setActiveCategory}>
          <Routes>
            <Route path="/" element={<HomePage onCategoryChange={setActiveCategory} />} />
            <Route path="/tool/:toolId" element={<ToolPage />} />
            <Route path="/q/:slug" element={<SharedQrPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
      </FileTransferProvider>
    </BrowserRouter>
  );
}

export default App;
