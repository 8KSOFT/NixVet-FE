import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CentralDePlano } from './CentralDePlano';

const m = vi.hoisted(() => ({ billing: {} as Record<string, unknown>, documento: '', ativar: vi.fn() }));

vi.mock('react-i18next', () => import('@/test-utils/react-i18next-eco'));
vi.mock('@/lib/i18n/plans', () => ({ usePlanText: () => (p: { id: string }) => ({ name: p.id, features: [] }) }));
vi.mock('@/hooks/apiHooks/useBilling', () => ({
  useBillingStatusQuery: () => ({ data: m.billing }),
  useActivateBillingMutation: () => ({ mutateAsync: m.ativar, isPending: false }),
}));
vi.mock('@/hooks/apiHooks/useTenantSettings', () => ({
  useTenantMeQuery: () => ({ data: { cpf_cnpj: m.documento } }),
}));

const botoes = (nome: string) => screen.queryAllByRole('button', { name: `billingUpgrade.actions.${nome}` });
const abaFalsa = () => ({ opener: window as unknown, closed: false, location: { href: '' }, close: vi.fn() });

describe('CentralDePlano', () => {
  beforeEach(() => {
    localStorage.setItem('user', JSON.stringify({ role: 'admin' }));
    m.billing = { status: 'active', billingPlan: 'clinica', hasSubscription: true };
    m.documento = '52998224725';
    m.ativar.mockResolvedValue({ paymentUrl: 'https://sandbox.asaas.com/i/abc' });
  });

  it('assinante vê o plano atual travado e os outros como troca', () => {
    render(<CentralDePlano />);
    expect(botoes('atual')[0]).toBeDisabled();
    expect(botoes('upgrade')).toHaveLength(1);
    expect(botoes('downgrade')).toHaveLength(1);
  });

  it('liberada sem assinatura: os três planos podem ser assinados', () => {
    m.billing = { status: 'active', billingPlan: 'clinica', hasSubscription: false };
    render(<CentralDePlano />);
    expect(botoes('assinar')).toHaveLength(3);
  });

  it('janela usa o documento da clínica e abre o checkout em outra aba', async () => {
    const aba = abaFalsa();
    vi.spyOn(window, 'open').mockReturnValue(aba as unknown as Window);
    render(<CentralDePlano />);
    await userEvent.click(botoes('upgrade')[0]);
    expect(screen.getByLabelText('billingUpgrade.cpfCnpj')).toHaveValue('529.982.247-25');
    await userEvent.click(screen.getByRole('radio', { name: 'billingUpgrade.methods.CREDIT_CARD' }));
    await userEvent.click(screen.getByRole('button', { name: 'billingUpgrade.goToPayment' }));

    expect(m.ativar).toHaveBeenCalledWith(
      expect.objectContaining({ plan: 'hospital', billingType: 'CREDIT_CARD', cpfCnpj: '52998224725' }),
    );
    expect(aba.location.href).toBe('https://sandbox.asaas.com/i/abc');
    const link = screen.getByRole('link', { name: 'billingUpgrade.waiting.open' });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('pop-up bloqueado: avisa e deixa o link', async () => {
    vi.spyOn(window, 'open').mockReturnValue(null);
    render(<CentralDePlano />);
    await userEvent.click(botoes('upgrade')[0]);
    await userEvent.click(screen.getByRole('button', { name: 'billingUpgrade.goToPayment' }));
    expect(screen.getByRole('status')).toHaveTextContent('billingUpgrade.waiting.blocked');
  });

  it('sem documento completo não chama a API', async () => {
    m.documento = '';
    render(<CentralDePlano />);
    await userEvent.click(botoes('upgrade')[0]);
    await userEvent.click(screen.getByRole('button', { name: 'billingUpgrade.goToPayment' }));
    expect(m.ativar).not.toHaveBeenCalled();
  });

  it('quem não é administrador vê os planos, sem botões', () => {
    localStorage.setItem('user', JSON.stringify({ role: 'reception' }));
    render(<CentralDePlano />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByText('billingUpgrade.adminOnly')).toBeInTheDocument();
  });
});
