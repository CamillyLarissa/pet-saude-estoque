import { userMessage } from '../../lib/userMessage';
import { useState } from 'react';
import { supabase } from '../../lib/client';
import { useActionDialog } from '../../components/ActionDialogProvider';
export function AccountSecurity() {
  const { notify, confirmAction } = useActionDialog();
  const [password, setPassword] = useState(''),
    [repeat, setRepeat] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <form
      className="feature-form account-password-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        if (password !== repeat) {
          notify('As duas senhas devem ser iguais. Digite a mesma senha nos dois campos.');
          return;
        }
        if (
          !(await confirmAction({
            title: 'Definir nova senha?',
            description:
              'Sua senha de acesso será substituída. Use uma senha que não seja compartilhada com outras pessoas.',
            confirmLabel: 'Atualizar senha',
          }))
        )
          return;
        setBusy(true);
        try {
          const r = await supabase.auth.updateUser({ password });
          if (r.error) throw r.error;
          setPassword('');
          setRepeat('');
          notify('Senha atualizada.', 'success');
        } catch (e) {
          notify(userMessage(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Nova senha
        <input
          type="password"
          minLength={8}
          disabled={busy}
          required
          autoComplete="new-password"
          aria-describedby="account-password-help"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      <span id="account-password-help" className="help-text">
        Use pelo menos 8 caracteres.
      </span>
      <label>
        Confirme a nova senha
        <input
          type="password"
          minLength={8}
          disabled={busy}
          required
          autoComplete="new-password"
          value={repeat}
          onChange={(e) => setRepeat(e.target.value)}
        />
      </label>
      <button className="secondary" disabled={busy}>
        {busy ? 'Salvando…' : 'Salvar nova senha'}
      </button>
    </form>
  );
}
