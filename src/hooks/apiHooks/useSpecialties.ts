'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useQuery } from '@/hooks/useQuery';
import api from '@/lib/axios';

export interface Specialty {
  id: string;
  name: string;
}

export const specialtyKeys = {
  all: ['specialties'] as const,
  list: () => [...specialtyKeys.all, 'list'] as const,
  suggestions: () => [...specialtyKeys.all, 'suggestions'] as const,
};

/**
 * Especialidades cadastradas pela clínica. Lista curta e sem paginação (o
 * backend devolve o array inteiro). Enquanto estiver vazia, o campo de
 * especialidade do usuário continua texto livre.
 */
export function useSpecialtiesQuery(enabled = true) {
  return useQuery({
    queryKey: specialtyKeys.list(),
    queryFn: async () => {
      const { data } = await api.get<Specialty[]>('/specialties');
      return Array.isArray(data) ? data : [];
    },
    enabled,
    staleTime: 5 * 60_000,
  });
}

/** Sugestões para a clínica começar o cadastro. */
export function useSpecialtySuggestionsQuery(enabled = true) {
  return useQuery({
    queryKey: specialtyKeys.suggestions(),
    queryFn: async () => {
      const { data } = await api.get<string[]>('/specialties/suggestions');
      return Array.isArray(data) ? data : [];
    },
    enabled,
    staleTime: 60 * 60_000,
  });
}

export function useCreateSpecialtyMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (name: string) => {
      const { data } = await api.post<Specialty>('/specialties', { name });
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: specialtyKeys.all }),
  });
}

export function useUpdateSpecialtyMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const { data } = await api.put<Specialty>(`/specialties/${id}`, { name });
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: specialtyKeys.all }),
  });
}

export function useDeleteSpecialtyMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/specialties/${id}`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: specialtyKeys.all }),
  });
}
