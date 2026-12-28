import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.fn();
vi.mock('@/lib/axios', () => ({ default: { get: (...a: unknown[]) => get(...a) } }));
vi.mock('react-i18next', () => import('@/test-utils/react-i18next-eco'));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => '/followups',
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/components/paciente-busca', () => ({
  PacienteBusca: ({ onChange }: { onChange: (id: string) => void }) => (
    <button type="button" onClick={() => onChange('p1')}>escolher Rex</button>
  ),
}));

import FollowupsPage from './page';

const exames = () => get.mock.calls.filter(([url]) => url === '/exam-requests');

beforeEach(() => {
  get.mockReset();
  get.mockImplementation(async (url: string) => ({
    data: {
      items: url === '/exam-requests' ? [{ id: 'uuid-1', createdAt: '2026-12-28T15:00:00Z', requested_exams: ['Hemograma', 'Raio-X'] }] : [],
      total: url === '/exam-requests' ? 1 : 0, page: 1, limit: 50, totalPages: 1,
    },
  }));
});

/** PV-226: a tela baixava as solicitações de exame da clínica inteira ao abrir. */
describe('novo acompanhamento', () => {
  it('só busca solicitações depois do paciente, e só as dele', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><FollowupsPage /></QueryClientProvider>);
    fireEvent.click(screen.getByText('followups.newFollowup'));
    expect(screen.getByText('followups.selectPatientFirst')).toBeInTheDocument();
    expect(exames()).toHaveLength(0);

    fireEvent.click(screen.getByText('escolher Rex'));
    await waitFor(() => expect(screen.getByText('followups.select')).toBeInTheDocument());
    expect(exames()).toHaveLength(1);
    expect(exames()[0][1].params).toMatchObject({ patient_id: 'p1' });
    // Data e exames, não o código interno.
    expect(document.body.textContent).not.toContain('uuid-1');
  });
});
