'use client';

import { keepPreviousData, useMutation, useQueryClient } from '@tanstack/react-query';
import { useQuery } from '@/hooks/useQuery';
import api from '@/lib/axios';
import { API_PAGE_SIZE, listQueryParams, parseListResponse } from '@/lib/pagination';
import type {
  ConfigNfse,
  FinanceDashboardData,
  FinanceFilter,
  FinanceTenantRow,
  ResultadoAplicacaoNfse,
  SalvarConfigNfse,
} from '@/app/types/superadmin-finance';

export const superadminFinanceKeys = {
  all: ['superadmin-finance'] as const,
  dashboard: (from: string, to: string) => [...superadminFinanceKeys.all, 'dashboard', { from, to }] as const,
  tenants: (filter: FinanceFilter, from: string, to: string, page: number) =>
    [...superadminFinanceKeys.all, 'tenants', { filter, from, to, page }] as const,
};

export function useSuperadminFinanceDashboardQuery(from: string, to: string) {
  return useQuery({
    queryKey: superadminFinanceKeys.dashboard(from, to),
    queryFn: async () => {
      const { data } = await api.get<FinanceDashboardData>('/superadmin/finance/dashboard', {
        params: { from, to },
      });
      return data;
    },
  });
}

export function useSuperadminFinanceTenantsQuery(
  filter: FinanceFilter,
  from: string,
  to: string,
  page: number,
) {
  return useQuery({
    queryKey: superadminFinanceKeys.tenants(filter, from, to, page),
    queryFn: async () => {
      const { data } = await api.get('/superadmin/finance/tenants', {
        params: listQueryParams(page, API_PAGE_SIZE, { filter, from, to }),
      });
      return parseListResponse<FinanceTenantRow>(data, page);
    },
    placeholderData: keepPreviousData,
  });
}

const nfseKey = [...superadminFinanceKeys.all, 'nfse'] as const;

export function useConfigNfseQuery() {
  return useQuery({
    queryKey: nfseKey,
    queryFn: async () => {
      const { data } = await api.get<ConfigNfse>('/superadmin/finance/nfse');
      return data;
    },
  });
}

export function useSalvarConfigNfseMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: SalvarConfigNfse) => {
      const { data } = await api.put<ConfigNfse>('/superadmin/finance/nfse', payload);
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: nfseKey }),
  });
}

export function useAplicarConfigNfseMutation() {
  return useMutation({
    mutationFn: async () => {
      const { data } = await api.post<ResultadoAplicacaoNfse>('/superadmin/finance/nfse/aplicar');
      return data;
    },
  });
}
