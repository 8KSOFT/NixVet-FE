'use client';

import { useNoCliente } from '@/hooks/useNoCliente';
import { getStoredUserRole, podeGerirAssinatura } from '@/lib/role-permissions';

/**
 * `undefined` até estar no cliente: o papel vem do navegador, e decidir antes
 * divergiria do HTML do servidor. Quem barra de verdade é a API.
 */
export function usePodeGerirAssinatura(): boolean | undefined {
  const noCliente = useNoCliente();
  return noCliente ? podeGerirAssinatura(getStoredUserRole()) : undefined;
}
