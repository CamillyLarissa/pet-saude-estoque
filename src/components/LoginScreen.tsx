import conectaSaudeLogo from '../assets/logo.png';
import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  Boxes,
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
        <section className="login-intro" aria-labelledby="login-intro-title">
          <div className="login-app-brand">
            <img
              src={conectaSaudeLogo}
              alt="Conecta Saúde"
              width="44"
              height="44"
            />
            <span>Gestão de estoque</span>
          </div>
          <div className="login-intro-content">
            <span className="login-eyebrow">MATERIAIS ORGANIZADOS, EQUIPE CONECTADA</span>
            <h2 id="login-intro-title">
              Mais organização.
              <br />
              Mais tempo para cuidar.
            </h2>
            <p>Acompanhe os materiais da sua unidade em um só lugar, com clareza em cada etapa.</p>
            <ul className="login-benefits">
              <li>
                <span>
                  <Boxes size={21} aria-hidden="true" />
                </span>
                <div>
                  <strong>Estoque sempre à mão</strong>
                  <small>Consulte materiais e quantidades disponíveis.</small>
                </div>
              </li>
              <li>
                <span>
                  <ArrowDownLeft size={21} aria-hidden="true" />
                </span>
                <div>
                  <strong>Entradas e saídas organizadas</strong>
                  <small>Registre e acompanhe cada movimentação.</small>
                </div>
              </li>
            </ul>
          </div>
          <span className="login-intro-note">
            <ShieldCheck size={17} aria-hidden="true" /> Um acesso individual para cada
            profissional.
          </span>
        </section>

        <section className="login-access" aria-labelledby="login-title">
          <div className="login-mobile-brand">
            <img
              src={conectaSaudeLogo}
              alt="Conecta Saúde"
              width="40"
              height="40"
            />
            <span>Gestão de estoque</span>
          </div>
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
            <div>
              <strong>Precisa de acesso ou esqueceu a senha?</strong>
              <p>Peça ajuda ao administrador da sua unidade.</p>
            </div>
          </div>
          <span className="login-restricted">
            <ShieldCheck size={16} aria-hidden="true" /> Acesso restrito à equipe autorizada
          </span>
        </section>
      </div>
      <footer className="login-footer">
        <img
          src={import.meta.env.BASE_URL + 'pet-logo.png'}
          alt="PET-Saúde — Informação e Saúde Digital"
        />
        <span>Universidade Federal do Piauí</span>
      </footer>
    </main>
  );
}
