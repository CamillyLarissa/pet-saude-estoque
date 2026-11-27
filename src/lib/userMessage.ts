/** Translate service failures without exposing database details to the person using the UBS app. */
export function userMessage(error: unknown): string {
  const value =
    error && typeof error === 'object' ? (error as { message?: unknown; code?: unknown }) : {};
  const message =
    typeof error === 'string' ? error : typeof value.message === 'string' ? value.message : '';
  const text = message
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const code = String(value.code ?? '');
  if (/acao foi atualizada|ação foi atualizada/.test(text))
    return 'Outra pessoa atualizou esta ação. Feche o formulário e atualize a lista antes de editar novamente.';
  if (/ja possui historico/.test(text))
    return 'Este material já teve uma contagem ou movimentação. Use Corrigir saldo para registrar diferenças.';
  if (/contagem inicial|informe a contagem/.test(text))
    return 'Confira a quantidade total contada e distribua esse total entre os lotes das embalagens antes de confirmar.';
  if (/responsavel nao esta ativo/.test(text))
    return 'Escolha um responsável com acesso ativo ou deixe o campo sem atribuição.';
  if (/confira os dados da acao/.test(text))
    return 'Confira as datas e descreva a providência. O prazo deve ser igual ou posterior à data do alerta.';
  if (/codigo foi atualizado/.test(text))
    return 'Outra pessoa alterou este código. Cancele a edição, confira o código atual e tente novamente.';
  if (/codigo deve ter/.test(text)) return 'Use um código com até 120 caracteres.';
  if (/expired.*(jwt|token)|(jwt|token).*expired|sessao.*expir/.test(text) || code === 'PGRST301')
    return 'Seu acesso expirou. Entre novamente na sua conta para continuar.';
  if (
    /acesso negado|usuario nao autorizado|apenas administrador|permission denied|row.level security|42501|perfil ativo nao encontrado|perfil nao encontrado|exigem responsavel/.test(
      text,
    ) ||
    code === '42501'
  )
    return 'Seu acesso não permite esta ação. Peça ajuda ao responsável pelo estoque ou ao administrador da UBS.';
  if (/failed to fetch|fetch failed|network|load failed|internet|conectar/.test(text))
    return 'Não foi possível conectar ao sistema. Confira sua internet. Antes de repetir um registro, consulte o histórico para verificar se ele foi salvo.';
  if (/timeout|timed out|demorou demais|tempo.*esgot/.test(text))
    return 'O sistema demorou para responder. Antes de repetir um registro, consulte o histórico para verificar se ele foi salvo. Para consultas, tente novamente.';
  if (/saldo.*insuficiente|quantidade.*disponivel/.test(text))
    return 'A quantidade disponível não é suficiente. Confira a quantidade, a unidade e o lote. Lotes vencidos ou bloqueados não podem ser retirados.';
  if (/idempotencia|chave reutilizada|lancamento ja pertence|reserva expirada/.test(text))
    return 'Este registro precisa ser conferido. Consulte o histórico para verificar se ele já foi salvo antes de iniciar um novo preenchimento.';
  if (/soma dos lotes|concilie o saldo|lotes conferidos/.test(text))
    return 'Confira as quantidades das embalagens. A soma dos lotes deve ser igual ao total já registrado. Cadastre os lotes do estoque existente antes de continuar.';
  if (/ative o controle por lote|precisa ter saldo.*controle por lote/.test(text))
    return 'O material precisa de configuração dos lotes. Peça ao responsável pelo estoque para abrir o material e conferir os lotes antes de continuar.';
  if (/lote bloqueado|validade divergente/.test(text))
    return 'O lote está bloqueado ou a validade informada é diferente da cadastrada. Confira a embalagem e o detalhe do lote com o responsável pelo estoque.';
  if (/informe.*(numero|lote|validade)|entre 1 e 200 lotes/.test(text))
    return 'Preencha o número, a validade e a quantidade de cada lote conforme a embalagem. Use quantidades maiores que zero.';
  if (/some as quantidades/.test(text))
    return 'Há números de lote repetidos. Some as quantidades do mesmo lote e informe uma única linha para cada número.';
  if (/saldo em lotes.*controle ativo/.test(text))
    return 'Há material registrado em lotes. Mantenha o controle por lote ativo e confira as quantidades antes de alterar a configuração.';
  if (/marque a reposicao/.test(text))
    return 'Antes de receber a entrega, abra Reposições e registre o envio do pedido ao almoxarifado.';
  if (/quantidade dentro do saldo a receber/.test(text))
    return 'A quantidade recebida deve ser maior que zero e não pode ultrapassar o que falta entregar. Confira o pedido em Reposições.';
  if (/reposicao nao esta aberta|reposicao nao encontrada/.test(text))
    return 'Este pedido não está disponível para a ação. Atualize a consulta em Reposições e confira a situação do pedido.';
  if (/registre o recebimento/.test(text))
    return 'Para concluir o pedido, registre a entrega pela ação Registrar recebimento em Reposições.';
  if (/prazo.*hoje|prazo.*futura/.test(text))
    return 'Escolha hoje ou uma data futura como previsão de recebimento.';
  if (/informe.*(motivo|providencia)|ajuste exige|registre a conferencia/.test(text))
    return 'Descreva o motivo ou a conferência realizada no campo indicado antes de salvar.';
  if (/material.*(indisponivel|nao encontrado)|insumo inativo/.test(text))
    return 'O material não está disponível para esta ação. Atualize a lista e peça ao responsável para conferir o cadastro.';
  if (/setor obrigatorio/.test(text))
    return 'Informe o setor em que o material será usado para registrar a retirada.';
  if (/historico imutavel/.test(text))
    return 'Registros do histórico não podem ser alterados. Peça ao responsável para registrar uma correção com justificativa.';
  if (/pelo menos um administrador/.test(text))
    return 'Mantenha pelo menos um administrador ativo. Ative outro administrador antes de desativar esta conta.';
  if (/duplicate|unique constraint|ja existe/.test(text) || code === '23505')
    return 'Já existe um registro com esses dados. Confira a lista antes de cadastrar novamente.';
  if (/foreign key/.test(text) || code === '23503')
    return 'Este cadastro está ligado a outros registros. Peça ao responsável para conferir essas informações antes de alterar.';
  if (/password|senha/.test(text))
    return 'Não foi possível atualizar a senha. Confira os requisitos informados e use uma senha diferente da anterior. Se o acesso expirou, entre novamente.';
  if (/informe um nome valido/.test(text))
    return 'Informe um nome com 2 a 100 caracteres e tente salvar novamente.';
  if (/texto.*(longo|tamanho)|excede o tamanho/.test(text))
    return 'Um dos textos ultrapassa o tamanho permitido. Reduza o conteúdo dos campos e tente novamente.';
  if (/limite de 5 testes/.test(text))
    return 'O limite de cinco testes por destinatário nesta hora foi atingido. Aguarde antes de enviar outro teste.';
  if (/destinatario nao autorizado/.test(text))
    return 'Este destinatário ainda não está autorizado para testes. Confira a autorização nas configurações de alertas.';
  if (/demonstracao/.test(text))
    return 'Não foi possível executar a demonstração. Confira os dados e as simulações ativas antes de tentar novamente.';
  if (/50.000|limite.*registros|volume/.test(text))
    return 'Há muitos registros para carregar de uma vez. Peça ao administrador para verificar o carregamento das informações.';
  if (
    /dados invalidos|operacao invalida|check constraint|invalid input/.test(text) ||
    code === '23514' ||
    code === '22P02'
  )
    return 'Confira os campos obrigatórios, as datas e as quantidades antes de tentar novamente.';
  return 'Não foi possível concluir a ação. Confira os dados e tente novamente. Antes de repetir um registro, consulte o histórico. Se continuar, peça ajuda ao administrador da UBS.';
}
