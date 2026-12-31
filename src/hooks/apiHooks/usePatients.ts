'use client';

import { keepPreviousData, useMutation, useQueryClient } from '@tanstack/react-query';
import { useQuery } from '@/hooks/useQuery';
import api from '@/lib/axios';
import { dashboardMetricsKeys } from './useDashboardMetrics';
import { API_PAGE_SIZE, fetchAllListPages, listQueryParams, parseListResponse } from '@/lib/pagination';
import type { PatientDetail, PatientRow, PatientTimelineEvent } from '@/app/types/patient';

export const patientKeys = {
  all: ['patients'] as const,
  lists: () => [...patientKeys.all, 'list'] as const,
  list: (page: number, tutorId?: string, search?: string) =>
    [...patientKeys.lists(), { page, tutorId: tutorId || undefined, search: search || undefined }] as const,
  byTutor: (tutorId: string) => [...patientKeys.all, 'by-tutor', tutorId] as const,
  details: () => [...patientKeys.all, 'detail'] as const,
  detail: (id: string) => [...patientKeys.details(), id] as const,
  timeline: (id: string) => [...patientKeys.all, 'timeline', id] as const,
  search: (term: string) => [...patientKeys.all, 'search', term] as const,
  picker: (term: string, tutorId?: string) =>
    [...patientKeys.all, 'picker', { term, tutorId: tutorId || undefined }] as const,
};

export interface PatientPayload {
  name: string;
  species: string;
  breed: string;
  age: number;
  weight: number;
  sex: string;
  chip_number?: string;
  /** ISO; null limpa o óbito na edição. */
  deceased_at?: string | null;
  tutor_id: string | null;
  no_tutor_reason: string | null;
}

/** Lista paginada de pacientes, com filtro opcional por tutor e busca por nome/chip_number. */
export function usePatientsQuery(page: number, tutorId?: string, search?: string) {
  return useQuery({
    queryKey: patientKeys.list(page, tutorId, search),
    queryFn: async () => {
      const { data } = await api.get('/patients', {
        params: listQueryParams(page, API_PAGE_SIZE, {
          tutor_id: tutorId || undefined,
          search: search || undefined,
        }),
      });
      return parseListResponse<PatientRow>(data, page);
    },
    placeholderData: keepPreviousData,
  });
}

/**
 * Todos os pacientes de UM responsável. O responsável é obrigatório de
 * propósito: a lista da clínica inteira passa do rate limit da API (PV-226).
 * Para escolher um paciente, use `PacienteBusca`.
 */
export function useTutorPatientsQuery(tutorId: string) {
  return useQuery({
    queryKey: patientKeys.byTutor(tutorId),
    queryFn: () => fetchAllListPages<PatientRow>('/patients', { tutor_id: tutorId }),
    enabled: !!tutorId,
    staleTime: 5 * 60_000,
  });
}

/** Busca por nome/chip_number no backend — usada no Command Palette (Ctrl/Cmd+K). */
export function useSearchPatientsQuery(term: string, limit = 8) {
  const trimmed = term.trim();
  return useQuery({
    queryKey: patientKeys.search(trimmed),
    queryFn: async () => {
      const { data } = await api.get('/patients', {
        params: listQueryParams(1, limit, { search: trimmed }),
      });
      return parseListResponse<PatientRow>(data, 1, limit).items;
    },
    enabled: trimmed.length > 0,
    placeholderData: keepPreviousData,
  });
}

/**
 * Busca do seletor de paciente (`PacienteBusca`): uma página só, filtrada no
 * servidor por nome/chip. Com termo vazio traz os primeiros 20, para o
 * seletor não abrir em branco. Substitui a lista completa da clínica que os
 * formulários baixavam ao abrir (01/10/2026).
 */
export function usePatientPickerQuery(term: string, enabled: boolean, tutorId?: string, limit = 20) {
  const trimmed = term.trim();
  return useQuery({
    queryKey: patientKeys.picker(trimmed, tutorId),
    queryFn: async () => {
      const { data } = await api.get('/patients', {
        params: listQueryParams(1, limit, {
          ...(trimmed ? { search: trimmed } : {}),
          ...(tutorId ? { tutor_id: tutorId } : {}),
        }),
      });
      return parseListResponse<PatientRow>(data, 1, limit).items;
    },
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

export function usePatientQuery(id: string | null | undefined) {
  return useQuery({
    queryKey: patientKeys.detail(id ?? ''),
    queryFn: async () => {
      const { data } = await api.get<PatientDetail>(`/patients/${id}`);
      return data;
    },
    enabled: !!id,
  });
}

export function usePatientTimelineQuery(id: string | null | undefined) {
  return useQuery({
    queryKey: patientKeys.timeline(id ?? ''),
    queryFn: async () => {
      const { data } = await api.get<PatientTimelineEvent[]>(`/patients/${id}/timeline`);
      return Array.isArray(data) ? data : [];
    },
    enabled: !!id,
  });
}

export function useCreatePatientMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: PatientPayload) => {
      const { data } = await api.post<PatientRow>('/patients', payload);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: patientKeys.all });
      // KPIs do dashboard (novos pacientes, consultas de hoje, cancelamentos).
      queryClient.invalidateQueries({ queryKey: dashboardMetricsKeys.all });
    },
  });
}

export function useUpdatePatientMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: PatientPayload }) => {
      const { data } = await api.put(`/patients/${id}`, payload);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: patientKeys.all });
      // KPIs do dashboard (novos pacientes, consultas de hoje, cancelamentos).
      queryClient.invalidateQueries({ queryKey: dashboardMetricsKeys.all });
    },
  });
}

export function useDeletePatientMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data } = await api.delete(`/patients/${id}`);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: patientKeys.all });
      // KPIs do dashboard (novos pacientes, consultas de hoje, cancelamentos).
      queryClient.invalidateQueries({ queryKey: dashboardMetricsKeys.all });
    },
  });
}
