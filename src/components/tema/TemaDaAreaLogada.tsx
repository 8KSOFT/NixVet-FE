'use client';

import { useLayoutEffect } from 'react';
import { getStoredUserRole } from '@/lib/role-permissions';
import { CONSULTA_SISTEMA_ESCURO, assinarTema, deveFicarEscuro, lerTema } from '@/lib/tema';

/**
 * Mantém a classe `dark` do `<html>` em dia enquanto a área logada está na tela
 * e a remove ao sair dela (landing e login são sempre claros).
 *
 * Lê a escolha e o papel direto do `localStorage`, como o script do `<head>`, em
 * vez de receber o papel por prop: na hidratação a prop ainda é vazia e apagaria
 * por um instante a classe que o script já pôs.
 */
export function TemaDaAreaLogada() {
  // Layout effect: numa navegação sem recarregar, aplica antes da pintura.
  useLayoutEffect(() => {
    const raiz = document.documentElement;
    const sistema = window.matchMedia?.(CONSULTA_SISTEMA_ESCURO);
    const aplicar = () => {
      raiz.classList.toggle(
        'dark',
        deveFicarEscuro({ escolha: lerTema(), papel: getStoredUserRole(), sistemaEscuro: sistema?.matches ?? false }),
      );
    };

    aplicar();
    const cancelar = assinarTema(aplicar);
    sistema?.addEventListener('change', aplicar);
    return () => {
      cancelar();
      sistema?.removeEventListener('change', aplicar);
      raiz.classList.remove('dark');
    };
  }, []);

  return null;
}
