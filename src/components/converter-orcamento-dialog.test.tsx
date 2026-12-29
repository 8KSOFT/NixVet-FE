import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConverterOrcamentoDialog } from './converter-orcamento-dialog';
import type { Budget } from '@/app/types/budget';

const criarInternacao = vi.fn();
const converter = vi.fn();
vi.mock('@/hooks/apiHooks/useHospitalizations', () => ({
  useCreateHospitalizationMutation: () => ({ mutateAsync: criarInternacao }),
}));
vi.mock('@/hooks/apiHooks/useConsultations', () => ({
  useCreateConsultationMutation: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock('@/hooks/apiHooks/useBudgets', () => ({
  useConvertBudgetMutation: () => ({ mutateAsync: converter }),
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('@/app/utils/api-error-message', () => ({ getApiErrorMessage: (_: unknown, f: string) => f }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const budget = {
  id: 'b1',
  type: 'hospitalization',
  patient: { id: 'p1', name: 'Rex' },
  veterinarian: { id: 'v1', name: 'Ana' },
  items: [{ description: 'Diária' }],
} as unknown as Budget;

describe('ConverterOrcamentoDialog', () => {
  beforeEach(() => {
    criarInternacao.mockReset().mockResolvedValue({ id: 'h1' });
    converter.mockReset().mockRejectedValueOnce(new Error('rede')).mockResolvedValue({});
  });

  it('nova tentativa após falha na conversão não cria outra internação', async () => {
    const onClose = vi.fn();
    render(<ConverterOrcamentoDialog budget={budget} veterinarians={[{ id: 'v1', name: 'Ana' }]} onClose={onClose} />);
    fireEvent.change(screen.getByLabelText('financeiroOrcamentos.convertWhen'), {
      target: { value: '2027-01-10T09:00' },
    });
    const botao = screen.getByRole('button', { name: 'financeiroOrcamentos.convertButton' });

    fireEvent.click(botao);
    await waitFor(() => expect(converter).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(botao).toBeEnabled());
    fireEvent.click(botao);
    await waitFor(() => expect(onClose).toHaveBeenCalled());

    expect(criarInternacao).toHaveBeenCalledTimes(1);
    expect(converter).toHaveBeenLastCalledWith({
      id: 'b1',
      converted_to_id: 'h1',
      converted_to_type: 'hospitalization',
    });
  });
});
