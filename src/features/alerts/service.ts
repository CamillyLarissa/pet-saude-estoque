import { readPages } from '../../lib/readPages';
import { supabase } from '../../lib/client';
export type Alert = {
  insumo_id: string | null;
  lote_id: string | null;
  id: string;
  tipo: string;
  titulo: string;
  descricao: string;
  severidade: 'info' | 'aviso' | 'critico';
  demonstracao: boolean;
  estado: 'aberto' | 'reconhecido' | 'resolvido';
  detectado_em: string;
  resolvido_em: string | null;
  reconhecido_por?: string | null;
};
export type Recipient = {
  email: string;
  demonstracao: boolean;
  operacional: boolean;
  ativo: boolean;
};
export type Mail = {
  id: string;
  alerta_id: string;
  destinatario: string;
  demonstracao: boolean;
  estado: string;
  tentativas: number;
  ultimo_erro: string | null;
  provedor_id: string | null;
  criado_em: string;
};
export type Settings = {
  validade_dias: number[];
  consumo_dias: number;
  reposicao_dias: number;
  email_ativo: boolean;
  intervalo_email_minutos: number;
};
export const alertsService = {
  async events() {
    return readPages((from, to) =>
      supabase
        .from('notificacao_eventos')
        .select('id,notificacao_id,estado,severidade,descricao,criado_em')
        .order('id', { ascending: false })
        .range(from, to),
    );
  },
  async list() {
    return readPages((from, to) =>
      supabase
        .from('notificacoes')
        .select('*')
        .order('atualizado_em', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to),
    );
  },
  async evaluate() {
    return supabase.rpc('avaliar_alertas');
  },
  async acknowledge(id: string) {
    return supabase.rpc('reconhecer_alerta', { p_id: id });
  },
  async demo(name: string, type: string) {
    return supabase.rpc('simular_alerta', { p_nome: name, p_tipo: type });
  },
  async resolveDemo(id: string) {
    return supabase.rpc('resolver_demo', { p_id: id });
  },
  async recipients() {
    return supabase.from('alerta_destinatarios').select('*').order('email');
  },
  async mails() {
    return readPages((from, to) =>
      supabase
        .from('email_fila')
        .select(
          'id,alerta_id,destinatario,demonstracao,estado,tentativas,ultimo_erro,provedor_id,criado_em',
        )
        .order('criado_em', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to),
    );
  },
  async attempts() {
    return readPages((from, to) =>
      supabase
        .from('email_tentativas')
        .select('*')
        .order('criado_em', { ascending: false })
        .order('id', { ascending: false })
        .range(from, to),
    );
  },
  async queueDemo(id: string, email: string) {
    return supabase.rpc('enfileirar_demo', { p_alerta: id, p_email: email });
  },
  async dispatch(action = 'process') {
    return supabase.functions.invoke('alert-dispatch', { body: { action } });
  },
  async settings() {
    return supabase.from('estoque_config').select('*').eq('id', true).single();
  },
  async saveSettings(settings: Settings) {
    return supabase.rpc('configurar_alertas', {
      p_dias: settings.validade_dias,
      p_email_ativo: settings.email_ativo,
      p_intervalo: settings.intervalo_email_minutos,
      p_reposicao_dias: settings.reposicao_dias,
      p_consumo_dias: settings.consumo_dias,
    });
  },
  async authorize(recipient: Recipient) {
    return supabase.rpc('autorizar_destinatario', {
      p_email: recipient.email,
      p_demo: recipient.demonstracao,
      p_operacional: recipient.operacional,
      p_ativo: recipient.ativo,
    });
  },
};
