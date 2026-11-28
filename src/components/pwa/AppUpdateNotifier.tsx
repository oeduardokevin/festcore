import { useEffect } from 'react';
import { toast } from 'sonner';
import { applyUpdate } from '@/lib/pwa';

/** Quando sai uma versão nova do FestCore, mostra "Nova versão disponível · Atualizar". */
export default function AppUpdateNotifier() {
  useEffect(() => {
    const onUpdate = (e: Event) => {
      const reg = (e as CustomEvent<ServiceWorkerRegistration>).detail;
      toast('Nova versão do FestCore disponível', {
        id: 'fc-update',
        description: 'Atualize para ver as novidades. Leva só um segundo.',
        duration: Infinity,
        action: { label: 'Atualizar', onClick: () => applyUpdate(reg) },
      });
    };
    window.addEventListener('fc:update-available', onUpdate);
    return () => window.removeEventListener('fc:update-available', onUpdate);
  }, []);
  return null;
}
