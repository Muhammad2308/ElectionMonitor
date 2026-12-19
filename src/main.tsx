import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import App from './App.tsx'
import ErrorBoundary from './components/ErrorBoundary.tsx'
import { useTheme } from './hooks/useTheme.ts';
import { syncManager } from './api/SyncManager';
import { registerSW } from 'virtual:pwa-register';

// Recover from stale lazy chunks after a redeploy: an open tab may request a
// chunk that no longer exists. Force a single guarded reload onto the new build.
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  const last = Number(sessionStorage.getItem('eip:chunk-reload-at') ?? '0');
  if (Date.now() - last < 10_000) return;
  sessionStorage.setItem('eip:chunk-reload-at', String(Date.now()));
  window.location.reload();
});

// Register service worker for offline app shell and asset caching
registerSW({ immediate: true });

// Start the offline sync queue listener (retries on 'online' event & intervals)
syncManager.init();

const ThemeInitializer = () => {
  useTheme();
  return null;
};

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: false,
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ThemeInitializer />
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </QueryClientProvider>
  </StrictMode>,
)
