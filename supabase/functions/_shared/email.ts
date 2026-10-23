export type EmailContent = { titulo: string; descricao: string; demonstracao: boolean };
export const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!,
  );
export function renderAlertEmail(content: EmailContent) {
  const prefix = content.demonstracao ? '[DEMONSTRAÇÃO — NÃO OPERACIONAL] ' : '[PET Estoque] ';
  const subject = prefix + content.titulo;
  const text = `${subject}\n\n${content.descricao}\n\n${content.demonstracao ? 'Este é um teste autorizado, isolado dos dados operacionais.' : 'Consulte a central de notificações do PET Estoque e registre a providência adotada.'}\n\nPET-Saúde Digital`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;color:#173b60"><h1 style="font-size:22px">${escapeHtml(subject)}</h1><p style="line-height:1.7">${escapeHtml(content.descricao)}</p><p>${content.demonstracao ? 'Teste autorizado. Não representa estoque operacional.' : 'Abra a central de notificações para acompanhar a resolução.'}</p><hr><small>PET-Saúde Digital · Gestão de estoque</small></div>`;
  return { subject, text, html };
}
export type MailJob = {
  id: string;
  destinatario: string;
  lease_token: string;
  conteudo: EmailContent;
};
export async function sendMail(
  job: MailJob,
  apiKey: string,
  from: string,
  request: typeof fetch = fetch,
) {
  const content = renderAlertEmail(job.conteudo);
  const response = await request('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': `pet-estoque/${job.id}`,
    },
    body: JSON.stringify({ from, to: [job.destinatario], ...content }),
    signal: AbortSignal.timeout(15000),
  });
  const body = (await response.json().catch(() => ({}))) as { id?: string; message?: string };
  if (!response.ok || !body.id)
    throw new Error(
      `Provedor HTTP ${response.status}: ${(body.message || 'resposta inválida').slice(0, 300)}`,
    );
  return body.id;
}
