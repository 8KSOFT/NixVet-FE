'use client';

import { useMutation } from '@tanstack/react-query';
import api from '@/lib/axios';
import type { SessionUser } from '@/lib/session';

/**
 * Entrada e troca de senha da equipe (PV-194: nada de `api.*` solto na tela).
 *
 * `networkMode: 'always'`: por padrão o React Query segura a mutation enquanto o
 * navegador está sem rede, e o botão ficaria girando sem dizer nada. Aqui a
 * chamada sai, falha na hora e a tela mostra que não há conexão.
 */
const SEMPRE = { networkMode: 'always' } as const;

export interface LoginPayload {
  email: string;
  password: string;
  tenantCode: string;
  /** `null` com o captcha desligado dos dois lados; o backend ignora. */
  turnstileToken: string | null;
}

export interface LoginResponse {
  // Sem `access_token`: no web a sessão volta em cookie HttpOnly (Set-Cookie).
  user?: SessionUser;
}

export function useLoginMutation() {
  return useMutation({
    ...SEMPRE,
    mutationFn: async (payload: LoginPayload) => {
      const { data } = await api.post<LoginResponse>('/auth/login', payload);
      return data;
    },
  });
}

/** Pede o código por e-mail. A resposta é igual para e-mail cadastrado ou não. */
export function useRequestPasswordResetMutation() {
  return useMutation({
    ...SEMPRE,
    mutationFn: async (payload: Omit<LoginPayload, 'password'>) => {
      await api.post('/auth/password-reset/request', payload);
    },
  });
}

/** Troca a senha com o código recebido. */
export function useConfirmPasswordResetMutation() {
  return useMutation({
    ...SEMPRE,
    mutationFn: async (payload: LoginPayload & { code: string }) => {
      await api.post('/auth/password-reset/confirm', payload);
    },
  });
}
