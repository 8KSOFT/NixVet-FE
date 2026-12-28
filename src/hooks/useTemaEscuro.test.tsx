import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { useTemaEscuro } from './useTemaEscuro';

const raiz = document.documentElement;
afterEach(() => raiz.classList.remove('dark'));

describe('useTemaEscuro', () => {
  it('lê a classe que já estava no <html>', () => {
    raiz.classList.add('dark');
    expect(renderHook(() => useTemaEscuro()).result.current).toBe(true);
  });

  it('acompanha a troca de tema sem recarregar', async () => {
    const { result } = renderHook(() => useTemaEscuro());
    expect(result.current).toBe(false);
    act(() => raiz.classList.add('dark'));
    await waitFor(() => expect(result.current).toBe(true));
    act(() => raiz.classList.remove('dark'));
    await waitFor(() => expect(result.current).toBe(false));
  });

  it('no servidor é claro, para não divergir na hidratação', () => {
    raiz.classList.add('dark');
    const Sonda = () => <i>{String(useTemaEscuro())}</i>;
    expect(renderToString(<Sonda />)).toBe('<i>false</i>');
  });
});
