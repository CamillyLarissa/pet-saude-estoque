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
      className="feature-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        if (password !== repeat) {
          notify('As senhas devem ser iguais.');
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
          notify(e instanceof Error ? e.message : String(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <h3>Definir ou alterar senha</h3>
      <label>
        Nova senha
        <input
          type="password"
          minLength={8}
          required
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      <label>
        Repita a nova senha
        <input
          type="password"
          minLength={8}
          required
          autoComplete="new-password"
          value={repeat}
          onChange={(e) => setRepeat(e.target.value)}
        />
      </label>
      <button className="secondary" disabled={busy}>
        Salvar nova senha
      </button>
    </form>
  );
}
