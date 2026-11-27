import { useCallback, useEffect, useRef, useState } from 'react';
import { withReadTimeout } from '../../lib/withReadTimeout';
import { alertsService } from './service';
import type { Alert } from './service';
export function useAlerts(enabled: boolean) {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [error, setError] = useState('');
  const generation = useRef(0);
  const reload = useCallback(async () => {
    const request = ++generation.current;
    if (!enabled) {
      setAlerts([]);
      setError('');
      return;
    }
    try {
      const result = await withReadTimeout(alertsService.list());
      if (request !== generation.current) return;
      if (result.error) throw result.error;
      setAlerts(result.data || []);
      setError('');
    } catch (error) {
      if (request === generation.current)
        setError(
          error && typeof error === 'object' && 'message' in error
            ? String(error.message)
            : 'Não foi possível atualizar as notificações.',
        );
    }
  }, [enabled]);
  useEffect(() => {
    void reload();
    const timer = setInterval(() => {
      if (!document.hidden) void reload();
    }, 30000);
    return () => {
      generation.current++;
      clearInterval(timer);
    };
  }, [reload]);
  return { alerts, error, reload };
}
