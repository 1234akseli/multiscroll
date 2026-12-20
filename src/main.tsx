import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary';
import {initSavedTheme} from './utils/theme';
import {installGlobalErrorTelemetry} from './utils/errorReporter';
import './index.css';

initSavedTheme();
installGlobalErrorTelemetry();

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    registerSW({
      immediate: false,
      onRegisterError(err) {
        console.warn('PWA service worker registration error:', err);
      },
    });
  } else {
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => {
        regs.forEach((reg) => {
          const scriptUrl = reg.active?.scriptURL || reg.waiting?.scriptURL || reg.installing?.scriptURL || '';
          if (scriptUrl.includes('dev-sw')) {
            reg.unregister().catch(() => {});
          }
        });
      })
      .catch(() => {})
      .finally(() => {
        navigator.serviceWorker.register('/push-sw.js', { scope: '/' }).catch(() => {});
      });
  }
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
