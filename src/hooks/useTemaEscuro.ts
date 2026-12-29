'use client';

import { useSyncExternalStore } from 'react';

const lerClasse = () => document.documentElement.classList.contains('dark');

function assinar(aoMudar: () => void): () => void {
  const observador = new MutationObserver(aoMudar);
  observador.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => observador.disconnect();
}

/**
 * Diz se o escuro está APLICADO agora. Só para biblioteca que recebe o tema por
 * prop (avisos do sonner, editor de fluxos); o resto usa as variáveis do CSS.
 *
 * Observa a classe do `<html>`, que é a verdade final: os dois donos dela
 * (script do `<head>` e `<TemaDaAreaLogada />`) já resolveram a escolha e o sistema.
 */
export function useTemaEscuro(): boolean {
  return useSyncExternalStore(assinar, lerClasse, () => false);
}
