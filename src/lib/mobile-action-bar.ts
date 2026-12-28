import type { QuickCreateAction } from '@/config/quick-create';

/**
 * Regras da bottom bar de ações do backoffice mobile (PV-224).
 *
 * A barra mostra os atalhos mais usados direto e manda o resto para um botão
 * "Mais". Os atalhos vêm das mesmas ações do menu "+ Novo"
 * (`QUICK_CREATE_ACTIONS`), já filtradas pela permissão do usuário.
 */

/** Ordem de prioridade dos atalhos que ficam sempre visíveis na barra. */
export const ATALHOS_PRIORITARIOS = [
  'appointment',
  'patient',
  'medical-record',
  'prescription',
] as const;

/** Máximo de botões lado a lado na barra (incluindo o "Mais", se houver). */
export const MAX_BOTOES_NA_BARRA = 5;

/**
 * Telas que ocupam o rodapé por conta própria (carrinho do Balcão, campo de
 * mensagem do WhatsApp, editor de fluxos em tela cheia): a barra some nelas
 * em vez de brigar pelo mesmo espaço.
 */
const ROTAS_SEM_BARRA = ['/balcao', '/whatsapp', '/chatbot-workflows'];

export function rotaSemBarra(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return ROTAS_SEM_BARRA.some(
    (rota) => pathname === rota || pathname.startsWith(`${rota}/`),
  );
}

export type AtalhosDaBarra = {
  /** Botões fixos da barra, na ordem em que aparecem. */
  visiveis: QuickCreateAction[];
  /** Tudo o que não coube, para a lista do "Mais". Vazio = sem botão "Mais". */
  restantes: QuickCreateAction[];
};

/**
 * Cabendo tudo na barra, mostra tudo e não cria o "Mais". Senão, fixa os
 * prioritários que o usuário pode usar, completa com as demais ações na ordem
 * original e deixa o último espaço para o "Mais".
 */
export function escolherAtalhos(actions: QuickCreateAction[]): AtalhosDaBarra {
  if (actions.length <= MAX_BOTOES_NA_BARRA) {
    return { visiveis: actions, restantes: [] };
  }

  const vagas = MAX_BOTOES_NA_BARRA - 1; // o último botão é o "Mais"
  const prioritarios = ATALHOS_PRIORITARIOS.map((key) =>
    actions.find((a) => a.key === key),
  ).filter((a): a is QuickCreateAction => !!a);

  const visiveis = prioritarios.slice(0, vagas);
  for (const action of actions) {
    if (visiveis.length >= vagas) break;
    if (!visiveis.includes(action)) visiveis.push(action);
  }

  return {
    visiveis,
    restantes: actions.filter((a) => !visiveis.includes(a)),
  };
}
