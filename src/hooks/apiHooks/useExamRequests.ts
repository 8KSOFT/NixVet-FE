'use client';

import { keepPreviousData, useMutation, useQueryClient } from '@tanstack/react-query';
import { useQuery } from '@/hooks/useQuery';
import api from '@/lib/axios';
import { fetchAllListPages, listQueryParams, parseListResponse } from '@/lib/pagination';
import { medicalRecordKeys } from '@/hooks/apiHooks/useMedicalRecords';
import type { CreateExamRequestPayload, ExamRequest } from '@/app/types/exam-request';

export const examRequestKeys = {
  all: ['exam-requests'] as const,
  lists: () => [...examRequestKeys.all, 'list'] as const,
  list: (page: number) => [...examRequestKeys.lists(), { page }] as const,
  byPatient: (patientId: string) => [...examRequestKeys.all, 'by-patient', patientId] as const,
};

/**
 * Solicitações de exame de UM paciente, da mais recente para a mais antiga.
 * Sem paciente não busca: a lista da clínica inteira passa do rate limit (PV-226).
 */
export function usePatientExamRequestsQuery(patientId: string | null | undefined) {
  return useQuery({
    queryKey: examRequestKeys.byPatient(patientId ?? ''),
    queryFn: () => fetchAllListPages<ExamRequest>('/exam-requests', { patient_id: patientId ?? '' }),
    enabled: !!patientId,
  });
}

export function useExamRequestsQuery(page: number) {
  return useQuery({
    queryKey: examRequestKeys.list(page),
    queryFn: async () => {
      const { data } = await api.get('/exam-requests', { params: listQueryParams(page) });
      return parseListResponse<ExamRequest>(data, page);
    },
    placeholderData: keepPreviousData,
  });
}

export function useCreateExamRequestMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: CreateExamRequestPayload) => {
      const { data } = await api.post('/exam-requests', payload);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: examRequestKeys.all });
      // Prontuário/ficha listam os exames do paciente sob medical-records (related-exam-requests);
      // sem isso o exame recém-solicitado só aparecia lá depois de recarregar a página.
      queryClient.invalidateQueries({ queryKey: medicalRecordKeys.all });
    },
  });
}

export function useDownloadExamRequestPdfMutation() {
  return useMutation({
    mutationFn: async (id: string) => {
      const { data } = await api.get(`/exam-requests/${id}/pdf`, { responseType: 'blob' });
      return data as Blob;
    },
  });
}

export function useSendExamRequestEmailMutation() {
  return useMutation({
    mutationFn: async (id: string) => {
      const { data } = await api.post(`/exam-requests/${id}/email`);
      return data;
    },
  });
}
