import { ROTAS_PROTEGIDAS } from '@/lib/portao-sessao';

/**
 * Tema claro/escuro (PV-215).
 *
 * O escuro existe só na área logada: landing, login e páginas legais são
 * sempre claras. Quem decide é a classe `dark` no `<html>`, posta por dois
 * caminhos que precisam concordar:
 *
 *   1. `scriptDoTema()`: script embutido no `<head>`, roda antes da primeira
 *      pintura (sem ele a tela piscaria branca a cada carregamento);
 *   2. `<TemaDaAreaLogada />`: cuida da navegação sem recarregar, da troca pelo
 *      seletor e da mudança de tema do sistema operacional.
 *
 * O `tema.test.ts` executa o script de verdade e confere os dois contra os
 * mesmos casos.
 */

export const TEMAS = ['claro', 'escuro', 'sistema'] as const;
export type Tema = (typeof TEMAS)[number];

export const TEMA_PADRAO: Tema = 'claro';
export const TEMA_STORAGE_KEY = 'nixvet_tema';
/** O evento `storage` só chega às OUTRAS abas; este avisa a própria. */
export const EVENTO_TEMA = 'nixvet:tema';
export const CONSULTA_SISTEMA_ESCURO = '(prefers-color-scheme: dark)';

/**
 * Enquanto as telas são convertidas, só o superadmin escolhe (e vê) o tema. A
 * trava olha o papel, não só a escolha guardada: no mesmo navegador, quem entra
 * depois de um superadmin não pode cair num escuro que não tem como desligar.
 * Vira `true` na última etapa do `tema-escuro-plano.md`.
 */
export const TEMA_LIBERADO_PARA_TODOS: boolean = false;

export function podeEscolherTema(papel: string | null | undefined): boolean {
  return TEMA_LIBERADO_PARA_TODOS || papel === 'superadmin';
}

export function isTema(valor: unknown): valor is Tema {
  return TEMAS.includes(valor as Tema);
}

export function deveFicarEscuro(opts: {
  escolha: Tema;
  papel: string | null | undefined;
  sistemaEscuro: boolean;
}): boolean {
  if (!podeEscolherTema(opts.papel)) return false;
  if (opts.escolha === 'sistema') return opts.sistemaEscuro;
  return opts.escolha === 'escuro';
}

export function lerTema(): Tema {
  try {
    const valor = localStorage.getItem(TEMA_STORAGE_KEY);
    return isTema(valor) ? valor : TEMA_PADRAO;
  } catch {
    return TEMA_PADRAO;
  }
}

export function salvarTema(tema: Tema): void {
  try {
    localStorage.setItem(TEMA_STORAGE_KEY, tema);
  } catch {
    /* armazenamento indisponível: a escolha não persiste */
  }
  window.dispatchEvent(new Event(EVENTO_TEMA));
}

/** Avisa quando a escolha muda, nesta aba ou em outra. */
export function assinarTema(aoMudar: () => void): () => void {
  window.addEventListener('storage', aoMudar);
  window.addEventListener(EVENTO_TEMA, aoMudar);
  return () => {
    window.removeEventListener('storage', aoMudar);
    window.removeEventListener(EVENTO_TEMA, aoMudar);
  };
}

/**
 * Mesma regra de `deveFicarEscuro`, em JS puro, só nas rotas da área logada.
 * Qualquer falha (armazenamento bloqueado, JSON inválido) deixa a tela clara.
 */
export function scriptDoTema(): string {
  const rotas = JSON.stringify(ROTAS_PROTEGIDAS);
  return (
    `(function(){try{` +
    `if(${rotas}.indexOf(location.pathname.split('/')[1])<0)return;` +
    (TEMA_LIBERADO_PARA_TODOS
      ? ''
      : `if((JSON.parse(localStorage.getItem('user')||'{}')||{}).role!=='superadmin')return;`) +
    `var t=localStorage.getItem('${TEMA_STORAGE_KEY}');` +
    `if(t==='escuro'||(t==='sistema'&&matchMedia('${CONSULTA_SISTEMA_ESCURO}').matches))` +
    `document.documentElement.classList.add('dark')` +
    `}catch(e){}})()`
  );
}
