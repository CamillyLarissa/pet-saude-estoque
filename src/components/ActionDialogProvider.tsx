import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { CheckCircle2, HelpCircle, Info, TriangleAlert, XCircle } from 'lucide-react';

type Variant = 'success' | 'error' | 'info' | 'warning' | 'danger';
type Confirmation = {
  title: string;
  description: string;
  confirmLabel: string;
  variant?: 'warning' | 'danger';
};
type Request = {
  id: number;
  title: string;
  description: string;
  variant: Variant;
  confirmLabel?: string;
  resolve: (confirmed: boolean) => void;
};
type DialogActions = {
  notify: (description: string, variant?: 'success' | 'error' | 'info') => void;
  confirmAction: (options: Confirmation) => Promise<boolean>;
};

const DialogContext = createContext<DialogActions | null>(null);
const titles = {
  success: 'Ação concluída',
  error: 'Não foi possível concluir',
  info: 'Informação',
};
const icons = {
  success: CheckCircle2,
  error: XCircle,
  info: Info,
  warning: HelpCircle,
  danger: TriangleAlert,
};

export function ActionDialogProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<Request[]>([]);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const nextId = useRef(0);
  const resolvedId = useRef<number | null>(null);
  const current = queue[0];

  const enqueue = useCallback((request: Omit<Request, 'id' | 'resolve'>) => {
    return new Promise<boolean>((resolve) => {
      const entry = { ...request, id: ++nextId.current, resolve };
      setQueue((previous) => [...previous, entry]);
    });
  }, []);

  const notify = useCallback<DialogActions['notify']>(
    (description, variant = 'error') => {
      void enqueue({ title: titles[variant], description, variant });
    },
    [enqueue],
  );

  const confirmAction = useCallback<DialogActions['confirmAction']>(
    (options) => enqueue({ ...options, variant: options.variant ?? 'warning' }),
    [enqueue],
  );

  const dismiss = useCallback(
    (confirmed: boolean) => {
      if (!current || resolvedId.current === current.id) return;
      resolvedId.current = current.id;
      dialogRef.current?.close();
      current.resolve(confirmed);
      setQueue((previous) => previous.filter((request) => request.id !== current.id));
    },
    [current],
  );

  useEffect(() => {
    if (!current) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previousFocus = document.activeElement;
    dialog.showModal();
    cancelRef.current?.focus();
    return () => {
      dialog.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus();
      }
    };
  }, [current]);

  const Icon = current ? icons[current.variant] : Info;

  return (
    <DialogContext.Provider value={{ notify, confirmAction }}>
      {children}
      {current && (
        <dialog
          ref={dialogRef}
          className={'action-dialog ' + current.variant}
          role={current.confirmLabel ? 'alertdialog' : 'dialog'}
          aria-modal="true"
          aria-labelledby="action-dialog-title"
          aria-describedby="action-dialog-description"
          onCancel={(event) => {
            event.preventDefault();
            dismiss(false);
          }}
        >
          <span className="action-dialog-icon" aria-hidden="true">
            <Icon size={30} />
          </span>
          <h2 id="action-dialog-title">{current.title}</h2>
          <p id="action-dialog-description">{current.description}</p>
          <div className="action-dialog-buttons">
            {current.confirmLabel ? (
              <>
                <button
                  ref={cancelRef}
                  type="button"
                  className="secondary"
                  onClick={() => dismiss(false)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className={'primary ' + (current.variant === 'danger' ? 'critical-action' : '')}
                  onClick={() => dismiss(true)}
                >
                  {current.confirmLabel}
                </button>
              </>
            ) : (
              <button
                ref={cancelRef}
                type="button"
                className="primary"
                onClick={() => dismiss(false)}
              >
                Entendi
              </button>
            )}
          </div>
        </dialog>
      )}
    </DialogContext.Provider>
  );
}

export function useActionDialog() {
  const context = useContext(DialogContext);
  if (!context) throw new Error('useActionDialog requer ActionDialogProvider.');
  return context;
}
