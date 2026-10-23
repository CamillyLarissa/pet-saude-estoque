import conectaSaudeLogo from '../assets/logo.png';
import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  HelpCircle,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';

type LoginScreenProps = {
  email: string;
  password: string;
  busy: boolean;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
};

export function LoginScreen({
  email,
  password,
  busy,
  onEmailChange,
  onPasswordChange,
  onSubmit,
}: LoginScreenProps) {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <main className="login-page">
      <div className="login-layout">
        <section className="login-access" aria-labelledby="login-title">
          <img
            className="login-logo"
            src={conectaSaudeLogo}
            alt="Conecta Saúde"
            width="64"
            height="64"
          />
          <div className="login-heading">
            <span className="login-eyebrow">BEM-VINDO DE VOLTA</span>
            <h1 id="login-title">Acesse sua conta</h1>
            <p>Informe seu e-mail e sua senha para continuar.</p>
          </div>
          <form className="login-form" onSubmit={onSubmit} aria-busy={busy}>
            <fieldset disabled={busy}>
              <label htmlFor="login-email">
                E-mail
                <input
                  id="login-email"
                  type="email"
                  inputMode="email"
                  required
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="voce@exemplo.com"
                  value={email}
                  onChange={(event) => onEmailChange(event.target.value)}
                />
              </label>
              <div className="login-password-group">
                <label htmlFor="login-password">Senha</label>
                <div className="login-password">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    placeholder="Digite sua senha"
                    value={password}
                    onChange={(event) => onPasswordChange(event.target.value)}
                  />
                  <button
                    type="button"
                    aria-controls="login-password"
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? (
                      <EyeOff size={20} aria-hidden="true" />
                    ) : (
                      <Eye size={20} aria-hidden="true" />
                    )}
                    <span>{showPassword ? 'Ocultar' : 'Mostrar'}</span>
                  </button>
                </div>
              </div>
              <button className="primary login-submit" type="submit">
                {busy ? (
                  <>
                    <RefreshCw size={19} className="spin" aria-hidden="true" /> Entrando…
                  </>
                ) : (
                  <>
                    Entrar no sistema <ArrowRight size={20} aria-hidden="true" />
                  </>
                )}
              </button>
            </fieldset>
          </form>
          <div className="login-help">
            <HelpCircle size={20} aria-hidden="true" />

          </div>

        </section>
      </div>
    </main>
  );
}
