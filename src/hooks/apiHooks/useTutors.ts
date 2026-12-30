'use client';

import { keepPreviousData, useMutation, useQueryClient } from '@tanstack/react-query';
import { useQuery } from '@/hooks/useQuery';
import api from '@/lib/axios';
import { listQueryParams, parseListResponse } from '@/lib/pagination';
import type { Tutor, TutorPayload } from '@/app/types/tutor';

export const tutorKeys = {
  all: ['tutors'] as const,
  lists: () => [...tutorKeys.all, 'list'] as const,
  list: (page: number, incomplete = false) =>
    [...tutorKeys.lists(), { page, incomplete }] as const,
  detail: (id: string) => [...tutorKeys.all, 'detail', id] as const,
  search: (term: string) => [...tutorKeys.all, 'search', term] as const,
  picker: (term: string) => [...tutorKeys.all, 'picker', term] as const,
};

/**
 * Lista paginada de tutores — usada na tela de gestão (CRUD).
 *
 * `incomplete` restringe aos cadastros a completar (chatbot ou atendimento de
 * campo). Entra na queryKey porque são duas listas distintas: sem isso, alternar
 * o filtro mostraria a lista anterior em cache como se fosse a filtrada.
 */
export function useTutorsQuery(page: number, options: { incomplete?: boolean } = {}) {
  const incomplete = options.incomplete ?? false;
  return useQuery({
    queryKey: tutorKeys.list(page, incomplete),
    queryFn: async () => {
      const { data } = await api.get('/tutors', {
        params: listQueryParams(page, undefined, incomplete ? { incomplete: true } : {}),
      });
      return parseListResponse<Tutor>(data, page);
    },
    placeholderData: keepPreviousData,
  });
}

/**
 * Busca do seletor de responsável (`ResponsavelBusca`): uma página só, filtrada
 * no servidor por nome ou CPF. Com termo vazio traz os primeiros 20, para o
 * seletor não abrir em branco. Substitui a lista completa da clínica, que
 * passava do rate limit da API acima de ~1.500 cadastros (PV-226).
 */
export function useTutorPickerQuery(term: string, enabled: boolean, limit = 20) {
  const trimmed = term.trim();
  return useQuery({
    queryKey: tutorKeys.picker(trimmed),
    queryFn: async () => {
      const { data } = await api.get('/tutors', {
        params: listQueryParams(1, limit, trimmed ? { search: trimmed } : {}),
      });
      return parseListResponse<Tutor>(data, 1, limit).items;
    },
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

export function useTutorQuery(id: string | null | undefined) {
  return useQuery({
    queryKey: tutorKeys.detail(id ?? ''),
    queryFn: async () => {
      const { data } = await api.get<Tutor>(`/tutors/${id}`);
      return data;
    },
    enabled: !!id,
  });
}

/** Busca por nome/CPF no backend — usada no Command Palette (Ctrl/Cmd+K). */
export function useSearchTutorsQuery(term: string, limit = 8) {
  const trimmed = term.trim();
  return useQuery({
    queryKey: tutorKeys.search(trimmed),
    queryFn: async () => {
      const { data } = await api.get('/tutors', {
        params: listQueryParams(1, limit, { search: trimmed }),
      });
      return parseListResponse<Tutor>(data, 1, limit).items;
    },
    enabled: trimmed.length > 0,
    placeholderData: keepPreviousData,
  });
}

export function useCreateTutorMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: TutorPayload) => {
      const { data } = await api.post<Tutor>('/tutors', payload);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: tutorKeys.all });
    },
  });
}

export function useUpdateTutorMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: TutorPayload }) => {
      const { data } = await api.put<Tutor>(`/tutors/${id}`, payload);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: tutorKeys.all });
    },
  });
}

export function useDeleteTutorMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data } = await api.delete(`/tutors/${id}`);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: tutorKeys.all });
    },
  });
}
