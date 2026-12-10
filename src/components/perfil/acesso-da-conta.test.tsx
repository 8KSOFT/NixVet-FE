import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AcessoDaConta } from './acesso-da-conta';

const m = vi.hoisted(() => ({ salvar: vi.fn() }));

vi.mock('react-i18next', () => import('@/test-utils/react-i18next-eco'));
vi.mock('@/hooks/apiHooks/useUsers', () => ({
  useUpdateProfileMutation: () => ({ mutateAsync: m.salvar, isPending: false }),
}));

describe('AcessoDaConta', () => {
  beforeEach(() => {
    m.salvar.mockResolvedValue({});
    localStorage.clear();
  });

  it('mostra o e-mail atual e nenhum campo de senha aberto', () => {
    const { container } = render(<AcessoDaConta email="atual@clinica.com" />);
    expect(screen.getByText('atual@clinica.com')).toBeInTheDocument();
    expect(container.ownerDocument.querySelector('input')).toBeNull();
  });

  it('troca de e-mail manda só o e-mail novo e a senha atual, e marca por confirmar', async () => {
    localStorage.setItem('user', JSON.stringify({ name: 'A', email_confirmed_at: '2026-01-01' }));
    render(<AcessoDaConta email="atual@clinica.com" />);
    await userEvent.click(screen.getByRole('button', { name: 'profile.changeEmail' }));
    await userEvent.type(screen.getByLabelText('profile.newEmail'), 'novo@clinica.com');
    await userEvent.type(screen.getByLabelText('profile.currentPassword'), 'senha-de-hoje');
    await userEvent.click(screen.getByRole('button', { name: 'profile.confirm' }));

    expect(m.salvar).toHaveBeenCalledWith({ email: 'novo@clinica.com', current_password: 'senha-de-hoje' });
    expect(JSON.parse(localStorage.getItem('user')!)).toEqual({ name: 'A', email_confirmed_at: null });
  });

  it('recusa e-mail igual ao atual e envio sem a senha', async () => {
    render(<AcessoDaConta email="atual@clinica.com" />);
    await userEvent.click(screen.getByRole('button', { name: 'profile.changeEmail' }));
    await userEvent.type(screen.getByLabelText('profile.newEmail'), 'ATUAL@clinica.com');
    await userEvent.click(screen.getByRole('button', { name: 'profile.confirm' }));

    expect(await screen.findByText('profile.sameEmail')).toBeInTheDocument();
    expect(screen.getByText('profile.currentPasswordRequired')).toBeInTheDocument();
    expect(m.salvar).not.toHaveBeenCalled();
  });

  it('senha nova só vai quando a confirmação bate', async () => {
    render(<AcessoDaConta email="atual@clinica.com" />);
    await userEvent.click(screen.getByRole('button', { name: 'profile.changePassword' }));
    await userEvent.type(screen.getByLabelText('profile.currentPassword'), 'senha-de-hoje');
    await userEvent.type(screen.getByLabelText('profile.newPassword'), 'senha-nova-123');
    await userEvent.type(screen.getByLabelText('profile.confirmPassword'), 'senha-nova-124');
    await userEvent.click(screen.getByRole('button', { name: 'profile.confirm' }));

    expect(await screen.findByText('profile.passwordMismatch')).toBeInTheDocument();
    expect(m.salvar).not.toHaveBeenCalled();

    await userEvent.clear(screen.getByLabelText('profile.confirmPassword'));
    await userEvent.type(screen.getByLabelText('profile.confirmPassword'), 'senha-nova-123');
    await userEvent.click(screen.getByRole('button', { name: 'profile.confirm' }));

    expect(m.salvar).toHaveBeenCalledWith({ password: 'senha-nova-123', current_password: 'senha-de-hoje' });
  });
});
