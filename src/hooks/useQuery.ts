'use client';

import {
  QueryClient,
  QueryObserver,
  useQuery as useQueryOriginal,
  useQueryClient,
  type UseQueryOptions,
  type UseQueryResult,
} from '@tanstack/react-query';
import { useNoCliente } from './useNoCliente';

/** O que o `useQuery` devolve com o cache vazio: exatamente o que o servidor desenhou. */
function resultadoDoServidor(options: UseQueryOptions, client: QueryClient): UseQueryResult {
  const vazio = new QueryClient({ defaultOptions: client.getDefaultOptions() });
  const opcoes = vazio.defaultQueryOptions(options);
  opcoes._optimisticResults = 'optimistic';
  const resultado = new QueryObserver(vazio, opcoes).getOptimisticResult(opcoes);
  vazio.clear();
  return resultado as UseQueryResult;
}

function useQueryNaHidratacao(options: UseQueryOptions, queryClient?: QueryClient): UseQueryResult {
  const client = useQueryClient(queryClient);
  const noCliente = useNoCliente();
  const resultado = useQueryOriginal(options, queryClient);
  if (noCliente) return resultado;
  const estado = client.getQueryState(options.queryKey);
  if (!estado || estado.status === 'pending') return resultado;
  return resultadoDoServidor(options, client);
}

/**
 * `useQuery` do projeto. Use este, não o do `@tanstack/react-query` (o lint cobra).
 *
 * Todo `loading.tsx` cria um Suspense em volta da página, e o React hidrata esse
 * pedaço DEPOIS do layout. O layout já buscou perfil, plano e dados da clínica; se
 * uma resposta chega nesse intervalo, o `useQuery` original lê o cache direto e a
 * página hidrata pronta onde o HTML do servidor tinha "carregando". O React acusa o
 * erro #418 e descarta o HTML da página. Era intermitente porque dependia de quem
 * chegava primeiro.
 *
 * Aqui o primeiro render é igual ao do servidor, e o dado entra logo em seguida.
 * Em navegação dentro do app não há hidratação e nada muda.
 */
export const useQuery = useQueryNaHidratacao as typeof useQueryOriginal;
