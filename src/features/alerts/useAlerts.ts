import { useCallback, useEffect, useState } from 'react';
import { alertsService } from './service';
import type { Alert } from './service';
export function useAlerts(enabled: boolean) {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    if (!enabled) {
      setAlerts([]);
      return;
    }
    const result = await alertsService.list();
    if (result.error)
      setError('Central indisponível: confira a aplicação das migrações e as permissões.');
    else {
      setAlerts(result.data || []);
      setError('');
    }
  }, [enabled]);
  useEffect(() => {
    void reload();
    const timer = setInterval(() => {
      if (!document.hidden) void reload();
    }, 30000);
    return () => clearInterval(timer);
  }, [reload]);
  return { alerts, error, reload };
}
