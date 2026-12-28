import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.fn();
const post = vi.fn();
vi.mock('@/lib/axios', () => ({
  default: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
}));

import {
  usePhoneOtpRequiredQuery,
  useRegisterClinicMutation,
  useSendRegisterPhoneCodeMutation,
  useVerifyRegisterPhoneMutation,
} from './useRegisterClinic';

function envolver() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return Wrapper;
}

beforeEach(() => {
  get.mockReset();
  post.mockReset();
});

describe('usePhoneOtpRequiredQuery', () => {
  it('true quando o backend exige o código', async () => {
    get.mockResolvedValue({ data: { required: true } });
    const { result } = renderHook(() => usePhoneOtpRequiredQuery(), { wrapper: envolver() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toBe(true);
    expect(get).toHaveBeenCalledWith('/billing/register/phone');
  });

  it('false quando o backend não exige', async () => {
    get.mockResolvedValue({ data: { required: false } });
    const { result } = renderHook(() => usePhoneOtpRequiredQuery(), { wrapper: envolver() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toBe(false);
  });

  it('resposta sem o campo vale como não exigir', async () => {
    get.mockResolvedValue({ data: {} });
    const { result } = renderHook(() => usePhoneOtpRequiredQuery(), { wrapper: envolver() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toBe(false);
  });

  it('falha na consulta NÃO trava o cadastro: vale como não exigir, sem virar erro', async () => {
    get.mockRejectedValue(new Error('rede'));
    const { result } = renderHook(() => usePhoneOtpRequiredQuery(), { wrapper: envolver() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toBe(false);
    expect(result.current.isError).toBe(false);
  });
});

describe('mutações do cadastro', () => {
  it('pede o código com o celular só em dígitos e devolve o canal', async () => {
    post.mockResolvedValue({ data: { channel: 'sms' } });
    const { result } = renderHook(() => useSendRegisterPhoneCodeMutation(), { wrapper: envolver() });

    let canal: { channel?: string } | undefined;
    await act(async () => {
      canal = await result.current.mutateAsync('51985875908');
    });

    expect(post).toHaveBeenCalledWith('/billing/register/phone/code', { phone: '51985875908' });
    expect(canal).toEqual({ channel: 'sms' });
  });

  it('confirma o código enviando celular e código', async () => {
    post.mockResolvedValue({ data: {} });
    const { result } = renderHook(() => useVerifyRegisterPhoneMutation(), { wrapper: envolver() });

    await act(async () => {
      await result.current.mutateAsync({ phone: '51985875908', code: '123456' });
    });

    expect(post).toHaveBeenCalledWith('/billing/register/phone/verify', {
      phone: '51985875908',
      code: '123456',
    });
  });

  it('código errado propaga o erro para a tela mostrar a mensagem', async () => {
    post.mockRejectedValue(new Error('código inválido'));
    const { result } = renderHook(() => useVerifyRegisterPhoneMutation(), { wrapper: envolver() });

    await expect(
      act(async () => {
        await result.current.mutateAsync({ phone: '1', code: '0' });
      }),
    ).rejects.toThrow('código inválido');
  });

  it('cria a clínica com o payload inteiro e devolve o usuário da sessão', async () => {
    const payload = {
      turnstileToken: 'tok',
      clinicName: 'Clínica Teste',
      clinicCode: 'teste',
      adminName: 'Ana',
      adminEmail: 'ana@teste.com',
      adminPassword: 'segredo123',
      cpfCnpj: '12345678901',
      phone: '51985875908',
      gaClientId: '111.222',
    };
    post.mockResolvedValue({ data: { user: { id: 'u1' }, tenantCode: 'teste', tenantId: 't1' } });
    const { result } = renderHook(() => useRegisterClinicMutation(), { wrapper: envolver() });

    let data: { tenantCode?: string } | undefined;
    await act(async () => {
      data = await result.current.mutateAsync(payload);
    });

    expect(post).toHaveBeenCalledWith('/billing/register', payload);
    expect(data?.tenantCode).toBe('teste');
  });
});
