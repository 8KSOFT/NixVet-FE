import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const post = vi.fn();
vi.mock('@/lib/axios', () => ({ default: { post: (...a: unknown[]) => post(...a) } }));

import { useConfirmPasswordResetMutation, useLoginMutation, useRequestPasswordResetMutation } from './useAuth';

function envolver() {
  const client = new QueryClient();
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return Wrapper;
}

const credencial = { email: 'ana@exemplo.com', password: 'segredo-123', tenantCode: 'demo', turnstileToken: null };

beforeEach(() => {
  post.mockReset();
});
afterEach(() => onlineManager.setOnline(true));

describe('useAuth', () => {
  it('login manda as credenciais e devolve o usuário', async () => {
    post.mockResolvedValue({ data: { user: { tenant_id: 't1', name: 'Ana' } } });
    const { result } = renderHook(() => useLoginMutation(), { wrapper: envolver() });

    const resposta = await act(() => result.current.mutateAsync(credencial));

    expect(post).toHaveBeenCalledWith('/auth/login', credencial);
    expect(resposta.user?.name).toBe('Ana');
  });

  it('sem rede, o login falha na hora em vez de ficar esperando a conexão voltar', async () => {
    onlineManager.setOnline(false);
    post.mockRejectedValue(new Error('sem rede'));
    const { result } = renderHook(() => useLoginMutation(), { wrapper: envolver() });

    await act(() => expect(result.current.mutateAsync(credencial)).rejects.toThrow('sem rede'));
  });

  it('pedido e confirmação da nova senha vão para as rotas certas', async () => {
    post.mockResolvedValue({ data: {} });
    const pedido = { email: credencial.email, tenantCode: 'demo', turnstileToken: 'tok' };
    const pedir = renderHook(() => useRequestPasswordResetMutation(), { wrapper: envolver() });
    const confirmar = renderHook(() => useConfirmPasswordResetMutation(), { wrapper: envolver() });

    await act(() => pedir.result.current.mutateAsync(pedido));
    await act(() => confirmar.result.current.mutateAsync({ ...credencial, code: '123456' }));

    expect(post).toHaveBeenNthCalledWith(1, '/auth/password-reset/request', pedido);
    expect(post).toHaveBeenNthCalledWith(2, '/auth/password-reset/confirm', { ...credencial, code: '123456' });
  });
});
