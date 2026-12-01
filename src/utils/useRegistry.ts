import { useEffect, useState } from 'react';
import { REGISTRY_KEY, loadRegistry, type RegistryData } from './registry';

/** The registry, saved shortly after every change and right away when the window closes. */
export function useRegistry() {
  const [registry, setRegistry] = useState<RegistryData>(loadRegistry);

  useEffect(() => {
    const persist = () => {
      try {
        localStorage.setItem(REGISTRY_KEY, JSON.stringify(registry));
      } catch (error) {
        console.error('Registry save failed', error);
      }
    };
    const timer = window.setTimeout(persist, 250);
    window.addEventListener('pagehide', persist);
    window.addEventListener('beforeunload', persist);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pagehide', persist);
      window.removeEventListener('beforeunload', persist);
    };
  }, [registry]);

  return [registry, setRegistry] as const;
}
