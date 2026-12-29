import React from 'react';
import ReactDOM from 'react-dom/client';
import {
  hydrateCardCatalog,
  NEEDS_CATALOG_HYDRATION,
  type CardCatalogPayload,
} from './engine/cardCatalogSource';
import { CARD_CATALOG_VERSION } from './engine/cardCatalogVersion';
import './index.css';
import './tavern-theme.css';

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => {
    // The game stays playable if the browser denies service worker registration.
  });
}

async function loadExternalCardCatalog(): Promise<void> {
  if (!NEEDS_CATALOG_HYDRATION) return;
  const relativePath = `${import.meta.env.BASE_URL}data/card-catalog.json?v=${CARD_CATALOG_VERSION}`;
  const catalogUrl =
    typeof window !== 'undefined' && window.location?.href
      ? new URL(relativePath, window.location.href).href
      : relativePath;
  const response = await fetch(catalogUrl, { credentials: 'same-origin' });
  if (!response.ok) {
    throw new Error(`Failed to load card catalog (${response.status})`);
  }
  const payload = (await response.json()) as CardCatalogPayload;
  hydrateCardCatalog(payload);
}

const rootEl = document.getElementById('root')!;
const root = ReactDOM.createRoot(rootEl);

async function bootstrap(): Promise<void> {
  try {
    await loadExternalCardCatalog();
    const [{ default: App }, { LocaleProvider }] = await Promise.all([
      import('./App'),
      import('./i18n/Locale'),
    ]);
    root.render(
      <React.StrictMode>
        <LocaleProvider><App /></LocaleProvider>
      </React.StrictMode>,
    );
  } catch (err) {
    console.error('[Arcane Tavern] Bootstrap failed:', err);
    root.render(
      <div
        role="alert"
        style={{
          minHeight: '100dvh',
          display: 'grid',
          placeItems: 'center',
          background: '#0e0a08',
          color: '#fce3ad',
          fontFamily: 'system-ui, sans-serif',
          padding: '2rem',
          textAlign: 'center',
        }}
      >
        <div style={{ maxWidth: 420 }}>
          <h1 style={{ fontSize: '1.35rem', marginBottom: '0.75rem' }}>Arcane Tavern</h1>
          <p style={{ marginBottom: '0.35rem', opacity: 0.9 }}>
            ไม่สามารถโหลดข้อมูลการ์ดได้ กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ต
          </p>
          <p lang="en" style={{ marginBottom: '1.25rem', opacity: 0.72, fontSize: '0.9rem' }}>
            Unable to load card catalog. Please check your connection and try again.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              padding: '0.6rem 1.4rem',
              borderRadius: '0.5rem',
              border: '1px solid #c9a364',
              background: '#2a1d14',
              color: '#fce3ad',
              cursor: 'pointer',
              fontWeight: 600,
            }}
          >
            ลองอีกครั้ง / Retry
          </button>
        </div>
      </div>,
    );
  }
}

void bootstrap();
