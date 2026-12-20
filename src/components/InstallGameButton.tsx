import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { useLocale } from '@/i18n/Locale';

interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

export function InstallGameButton() {
  const { t } = useLocale();
  const [offer, setOffer] = useState<InstallPromptEvent | null>(null);
  useEffect(() => {
    const onOffer = (event: Event) => {
      if (typeof (event as InstallPromptEvent).prompt !== 'function') return;
      event.preventDefault();
      setOffer(event as InstallPromptEvent);
    };
    const onInstall = () => setOffer(null);
    window.addEventListener('beforeinstallprompt', onOffer);
    window.addEventListener('appinstalled', onInstall);
    return () => {
      window.removeEventListener('beforeinstallprompt', onOffer);
      window.removeEventListener('appinstalled', onInstall);
    };
  }, []);
  if (!offer) return null;
  return (
    <button type="button" className="lobby-play__button" onClick={() => {
      setOffer(null);
      void offer.prompt().catch(() => { /* Chrome's own install menu still works. */ });
    }}>
      <span className="lobby-play__icon"><Download aria-hidden="true" /></span>
      <span><strong>{t('ติดตั้งเกม', 'Install game')}</strong>
        <small>{t('เปิดจากหน้าจอหลัก', 'Launch from your home screen')}</small></span>
    </button>
  );
}
