'use client';

import { useMutation } from '@tanstack/react-query';
import { useQuery } from '@/hooks/useQuery';
import api from '@/lib/axios';
import type { RegisterClinicPayload, RegisterClinicResponse } from '@/app/types/billing';

/** Chaves de cache do cadastro (PV-194: nada de `api.*` solto na tela). */
export const registerClinicKeys = {
  phoneOtp: ['billing', 'register', 'phone-otp'] as const,
};

/**
 * Se o cadastro exige confirmar o celular por código.
 *
 * A exigência mora no ambiente do backend (`ONBOARDING_PHONE_OTP`), não na
 * tela: enquanto o canal de entrega do código não estiver no ar, exigir
 * impediria qualquer cadastro novo. Falha na consulta vale como "não exigir",
 * pelo mesmo motivo; quem decide barrar é o `register`, no backend.
 */
export function usePhoneOtpRequiredQuery() {
  return useQuery({
    queryKey: registerClinicKeys.phoneOtp,
    queryFn: async () => {
      try {
        const { data } = await api.get<{ required?: boolean }>('/billing/register/phone');
        return Boolean(data?.required);
      } catch {
        return false;
      }
    },
    staleTime: Infinity,
  });
}

/** Pede o código de confirmação para o celular digitado (só dígitos). */
export function useSendRegisterPhoneCodeMutation() {
  return useMutation({
    mutationFn: async (phone: string) => {
      const { data } = await api.post<{ channel?: string }>('/billing/register/phone/code', { phone });
      return data;
    },
  });
}

/** Confirma o código recebido. */
export function useVerifyRegisterPhoneMutation() {
  return useMutation({
    mutationFn: async ({ phone, code }: { phone: string; code: string }) => {
      await api.post('/billing/register/phone/verify', { phone, code });
    },
  });
}

/**
 * Cria a clínica e o administrador. Pelo client único: `withCredentials` faz
 * o navegador aceitar a sessão que o cadastro entrega em cookie HttpOnly.
 */
export function useRegisterClinicMutation() {
  return useMutation({
    mutationFn: async (payload: RegisterClinicPayload) => {
      const { data } = await api.post<RegisterClinicResponse>('/billing/register', payload);
      return data;
    },
  });
}
