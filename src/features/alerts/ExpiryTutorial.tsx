import { useState } from 'react';

const steps = [
  ['Faltam 35 dias', 'O alerta ainda não aparece no sino.'],
  ['Faltam 30 dias', 'O primeiro alerta aparece no sino.'],
  ['Faltam 15 dias', 'O mesmo alerta é atualizado com a proximidade do vencimento.'],
  ['Faltam 7 dias', 'O alerta passa a aparecer como crítico.'],
  ['Venceu ontem', 'O sino indica lote vencido. O lote fica indisponível para retirada.'],
] as const;

export function ExpiryTutorial() {
  const [step, setStep] = useState(0);
  const [title, description] = steps[step];
  const lastStep = step === steps.length - 1;

  return (
    <details className="expiry-tutorial">
      <summary>Simular um aviso de vencimento</summary>
      <p className="help-text">Exemplo com prazos de 30, 15 e 7 dias.</p>
      <div className="expiry-tutorial-step" role="status" aria-atomic="true">
        <strong>{title}</strong>
        <p>{description}</p>
      </div>
      <div className="expiry-tutorial-actions">
        <button
          type="button"
          className="secondary"
          disabled={step === 0}
          onClick={() => setStep(step - 1)}
        >
          Voltar
        </button>
        <button type="button" className="primary" onClick={() => setStep(lastStep ? 0 : step + 1)}>
          {lastStep ? 'Recomeçar' : 'Avançar no tempo'}
        </button>
        <span className="help-text">
          {step + 1} de {steps.length}
        </span>
      </div>
    </details>
  );
}
