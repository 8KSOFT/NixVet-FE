'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useQuery } from '@/hooks/useQuery';
import api from '@/lib/axios';
import { statusBloqueado } from '@/lib/billing-block';
import type {
  ActivateBillingPayload,
  ActivateBillingResponse,
  BillingStatus,
  CancelBillingResponse,
  Invoice,
} from '@/app/types/billing';

export const billingKeys = {
  all: ['billing'] as const,
  status: () => [...billingKeys.all, 'status'] as const,
  invoices: () => [...billingKeys.all, 'invoices'] as const,
};

export function useBillingStatusQuery({ aguardandoPagamento = false } = {}) {
  return useQuery({
    queryKey: billingKeys.status(),
    queryFn: async () => {
      const { data } = await api.get<BillingStatus>('/billing/status');
      return data;
    },
    // Só enquanto bloqueada (descobre a liberação do superadmin sem recarregar)
    // ou com o checkout aberto em outra aba. Fora disso nada muda (o padrão do
    // app é não refazer ao voltar para a aba).
    refetchInterval: (query) => {
      if (aguardandoPagamento) return 5_000;
      return statusBloqueado(query.state.data?.status) ? 30_000 : false;
    },
    refetchOnWindowFocus: (query) =>
      aguardandoPagamento ? 'always' : statusBloqueado(query.state.data?.status),
  });
}

export function useBillingInvoicesQuery({ enabled = true } = {}) {
  return useQuery({
    enabled,
    queryKey: billingKeys.invoices(),
    queryFn: async () => {
      const { data } = await api.get<Invoice[]>('/billing/invoices');
      return data ?? [];
    },
  });
}

/** Cobrança pendente — busca sob demanda o link de pagamento e redireciona o navegador. */
export function usePaymentLinkMutation() {
  return useMutation({
    mutationFn: async () => {
      const { data } = await api.get<{ paymentUrl?: string | null }>('/billing/payment-link');
      return data;
    },
  });
}

export function useCancelBillingMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data } = await api.post<CancelBillingResponse>('/billing/cancel');
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: billingKeys.status() });
    },
  });
}

export function useActivateBillingMutation() {
  return useMutation({
    mutationFn: async (payload: ActivateBillingPayload) => {
      const { data } = await api.post<ActivateBillingResponse>('/billing/activate', payload);
      return data;
    },
  });
}
