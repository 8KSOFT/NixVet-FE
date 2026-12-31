import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import ReceitaPage from '@/app/(app)/financeiro/receita/page';
import { CostHistoryTab } from '@/app/(app)/settings/produtos/_components/CostHistoryTab';
import { StockEntryFormDialog } from '@/app/(app)/settings/produtos/_components/StockEntryFormDialog';

const receita = vi.hoisted(() => vi.fn((..._: unknown[]) => ({ data: undefined, isLoading: false, error: null })));
const custo = vi.hoisted(() => vi.fn((..._: unknown[]) => ({ data: [], isLoading: false })));

vi.mock('react-i18next', () => import('@/test-utils/react-i18next-eco'));
vi.mock('@/hooks/apiHooks/useFinancialReports', () => ({ useRevenueAnalysisQuery: receita }));
vi.mock('@/hooks/apiHooks/useHealthPlans', () => ({ useHealthPlansListQuery: () => ({ data: [] }) }));
vi.mock('@/components/billing/PlanUpgradeGate', () => ({
  PlanUpgradeGate: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock('@/hooks/apiHooks/useStock', () => ({
  useCostHistoryQuery: custo,
  useCostVariationsQuery: () => ({ data: [] }),
  useCreateStockEntryMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
}));

// 22h30 em São Paulo já é o dia seguinte em UTC, e aqui também o ano seguinte.
beforeEach(() => vi.useFakeTimers({ now: new Date(2026, 11, 31, 22, 30), toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

const camposDeData = () =>
  [...document.querySelectorAll<HTMLInputElement>('input[type="date"]')].map((campo) => campo.value);

it('receita: sugere do dia 1 até hoje e já busca com essas datas', () => {
  render(<ReceitaPage />);
  expect(camposDeData()).toEqual(['2026-12-01', '2026-12-31']);
  expect(receita).toHaveBeenCalledWith('2026-12-01', '2026-12-31', 'all');
});

it('histórico de custo: o período termina hoje', () => {
  render(<CostHistoryTab products={[]} />);
  expect(custo).toHaveBeenCalledWith(null, '2026-10-02', '2026-12-31');
});

it('entrada de estoque: a data sugerida é hoje', () => {
  render(<StockEntryFormDialog open onOpenChange={() => undefined} products={[]} suppliers={[]} />);
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(camposDeData()).toEqual(['2026-12-31']);
});
