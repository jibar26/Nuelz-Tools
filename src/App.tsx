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
        <Routes>
          {/* Shared Floral 3D QR opens directly in full-viewport immersive mode */}
          <Route path="/q/:slug" element={<SharedQrPage />} />
          <Route
            path="*"
            element={
              <AppShell activeCategory={activeCategory} onSelectCategory={setActiveCategory}>
                <Routes>
                  <Route path="/" element={<HomePage onCategoryChange={setActiveCategory} />} />
                  <Route path="/tool/:toolId" element={<ToolPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </AppShell>
            }
          />
        </Routes>
      </FileTransferProvider>
    </BrowserRouter>
  );
}

export default App;
