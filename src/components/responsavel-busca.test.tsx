import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.fn();
vi.mock('@/lib/axios', () => ({ default: { get: (...a: unknown[]) => get(...a) } }));
vi.mock('react-i18next', () => import('@/test-utils/react-i18next-eco'));

import { ResponsavelBusca } from './responsavel-busca';

const pagina = (items: { id: string; name: string }[]) => ({
  data: { items, total: 2010, page: 1, limit: 20, totalPages: 101 },
});

function Tela({ inicial = '', onChange = () => {} }: { inicial?: string; onChange?: (id: string) => void }) {
  const [id, setId] = useState(inicial);
  return (
    <ResponsavelBusca
      value={id}
      onChange={(v) => {
        setId(v);
        onChange(v);
      }}
      placeholder="Escolha"
      opcaoVazia="Todos"
    />
  );
}

function montar(props: Parameters<typeof Tela>[0] = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <Tela {...props} />
    </QueryClientProvider>,
  );
}

const botao = () => screen.getByRole('combobox', { expanded: false });
const abrir = () => fireEvent.click(botao());

beforeEach(() => {
  // O cmdk usa as duas; o jsdom não tem nenhuma. Em `beforeEach` porque a config desfaz stubs a cada teste.
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = () => {};
  get.mockReset();
  get.mockImplementation(async (url: string, cfg?: { params?: { search?: string } }) => {
    if (url === '/tutors/t9') return { data: { id: 't9', name: 'Zuleica Prado' } };
    if (url !== '/tutors') throw new Error('não existe');
    return pagina(cfg?.params?.search ? [{ id: 't2', name: 'Maria Lima' }] : [{ id: 't1', name: 'Ana Souza' }]);
  });
});

/** Regressão do PV-226: o seletor baixava todos os responsáveis, 50 por vez. */
describe('ResponsavelBusca', () => {
  it('fechado e sem valor não faz requisição', () => {
    montar();
    expect(botao()).toHaveTextContent('Escolha');
    expect(get).not.toHaveBeenCalled();
  });

  it('abrir custa uma requisição de 20, mesmo com 2.010 cadastros', async () => {
    montar();
    abrir();
    await screen.findByText('Ana Souza');
    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith('/tutors', { params: { page: 1, limit: 20 } });
  });

  it('digitar busca no servidor e escolher mostra o nome sem nova consulta', async () => {
    const onChange = vi.fn();
    montar({ onChange });
    abrir();
    fireEvent.change(screen.getByPlaceholderText('tutorPicker.searchPlaceholder'), { target: { value: 'maria' } });
    fireEvent.click(await screen.findByText('Maria Lima'));
    expect(get).toHaveBeenLastCalledWith('/tutors', { params: { page: 1, limit: 20, search: 'maria' } });
    expect(onChange).toHaveBeenCalledWith('t2');
    expect(botao()).toHaveTextContent('Maria Lima');
    expect(get.mock.calls.some(([url]) => url === '/tutors/t2')).toBe(false);
  });

  it('valor que veio de fora busca o nome pelo id, e "Todos" limpa', async () => {
    const onChange = vi.fn();
    montar({ inicial: 't9', onChange });
    await waitFor(() => expect(botao()).toHaveTextContent('Zuleica Prado'));
    abrir();
    fireEvent.click(await screen.findByText('Todos'));
    expect(onChange).toHaveBeenCalledWith('');
    expect(botao()).toHaveTextContent('Escolha');
  });

  it('falha na busca aparece como erro, não como "nenhum encontrado"', async () => {
    get.mockRejectedValue(new Error('429'));
    montar();
    abrir();
    expect(await screen.findByText('tutorPicker.error')).toBeInTheDocument();
    expect(screen.queryByText('tutorPicker.empty')).not.toBeInTheDocument();
  });
});
