import { QueryClient, QueryClientProvider, useQuery as useQueryOriginal } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useQuery } from './useQuery';

const buscar = vi.fn(async () => 'da rede');

type Hook = typeof useQueryOriginal;
let renders: string[] = [];

function Tela({ hook, extra = {} }: { hook: Hook; extra?: object }) {
  const { data, isLoading, isError } = hook({ queryKey: ['perfil'], queryFn: buscar, staleTime: 60_000, ...extra });
  const texto = isError ? 'erro' : isLoading ? 'carregando' : `dado: ${String(data ?? 'nenhum')}`;
  renders.push(texto);
  return isLoading ? <p>{texto}</p> : <strong>{texto}</strong>;
}

let raiz: Root | undefined;
afterEach(() => act(() => raiz?.unmount()));

/** HTML feito com cache vazio, hidratado com o que o layout já buscou: o que acontece na página dentro do Suspense. */
async function hidratar(hook: Hook, cache: (c: QueryClient) => unknown, extra?: object) {
  const arvore = (client: QueryClient) => (
    <QueryClientProvider client={client}>
      <Tela hook={hook} extra={extra} />
    </QueryClientProvider>
  );
  const caixa = document.createElement('div');
  caixa.innerHTML = renderToString(arvore(new QueryClient()));
  const doServidor = caixa.textContent;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await cache(client);
  renders = [];
  const erros: string[] = [];
  await act(async () => {
    raiz = hydrateRoot(caixa, arvore(client), { onRecoverableError: (e) => erros.push(String(e)) });
  });
  return { caixa, doServidor, erros, primeiro: renders[0] };
}

const comDado = (c: QueryClient) => c.setQueryData(['perfil'], 'do layout');

describe('useQuery do projeto', () => {
  it('o original quebra a hidratação quando o dado chega antes (motivo deste arquivo)', async () => {
    const { erros } = await hidratar(useQueryOriginal, comDado);
    expect(erros.join()).toMatch(/hydrat/i);
  });

  it('hidrata igual ao servidor e mostra o dado em seguida, sem buscar de novo', async () => {
    buscar.mockClear();
    const { caixa, doServidor, erros, primeiro } = await hidratar(useQuery, comDado);
    expect(erros).toEqual([]);
    expect(primeiro).toBe(doServidor);
    expect(caixa.textContent).toBe('dado: do layout');
    expect(buscar).not.toHaveBeenCalled();
  });

  it('vale também para consulta que já falhou e para consulta desligada', async () => {
    const falhou = await hidratar(
      useQuery,
      (c) => c.prefetchQuery({ queryKey: ['perfil'], queryFn: () => Promise.reject(new Error('fora')) }),
      { retryOnMount: false },
    );
    expect(falhou.erros).toEqual([]);
    expect(falhou.caixa.textContent).toBe('erro');
    act(() => raiz?.unmount());

    const desligada = await hidratar(useQuery, comDado, { enabled: false });
    expect(desligada.erros).toEqual([]);
    expect(desligada.primeiro).toBe('dado: nenhum');
    expect(desligada.caixa.textContent).toBe('dado: do layout');
  });

  it('fora da hidratação usa o cache já no primeiro render', () => {
    const client = new QueryClient();
    comDado(client);
    renders = [];
    render(
      <QueryClientProvider client={client}>
        <Tela hook={useQuery} />
      </QueryClientProvider>,
    );
    expect(renders[0]).toBe('dado: do layout');
    expect(screen.getByText('dado: do layout')).toBeInTheDocument();
  });
});
