import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.fn();
vi.mock('@/lib/axios', () => ({ default: { get: (...a: unknown[]) => get(...a) } }));

import { useConsultationsDayCountsQuery, useConsultationsRangeQuery } from './useConsultations';

function envolver() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return Wrapper;
}

beforeEach(() => get.mockReset());

/**
 * Regressão do PV-226: a agenda buscava o período em páginas de 50 e, num mês
 * cheio, estourava o rate limit da API (30 requisições em 10 s).
 */
describe('agenda por período', () => {
  it('um mês cheio custa uma requisição só', async () => {
    const mes = Array.from({ length: 1500 }, (_, i) => ({ id: String(i), consultation_date: '2026-12-10T13:00:00Z' }));
    get.mockResolvedValue({ data: mes });
    const { result } = renderHook(() => useConsultationsRangeQuery('2026-11-29', '2027-01-09'), { wrapper: envolver() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toHaveLength(1500);
    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith('/consultations/calendar', { params: { from: '2026-11-29', to: '2027-01-09' } });
  });

  it('a visão Ano pede só a contagem por dia', async () => {
    get.mockResolvedValue({ data: [{ day: '2026-12-10', count: 48 }] });
    const { result } = renderHook(() => useConsultationsDayCountsQuery('2026-01-01', '2026-12-31'), { wrapper: envolver() });
    await waitFor(() => expect(result.current.data).toEqual([{ day: '2026-12-10', count: 48 }]));
    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith('/consultations/calendar/days', { params: { from: '2026-01-01', to: '2026-12-31' } });
  });

  it('desligada, não busca nada', () => {
    renderHook(() => useConsultationsRangeQuery('2026-01-01', '2026-12-31', false), { wrapper: envolver() });
    expect(get).not.toHaveBeenCalled();
  });
});
