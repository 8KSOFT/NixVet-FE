import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-i18next', () => import('@/test-utils/react-i18next-eco'));

const { push, rota } = vi.hoisted(() => ({
  push: vi.fn(),
  rota: { atual: '/dashboard' },
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  usePathname: () => rota.atual,
}));

import { QUICK_CREATE_ACTIONS } from '@/config/quick-create';
import { MobileActionBar } from './mobile-action-bar';

const todasAsChaves = () => new Set(QUICK_CREATE_ACTIONS.map((a) => a.menuKey));

afterEach(() => {
  rota.atual = '/dashboard';
  push.mockClear();
  document.body.className = '';
});

describe('MobileActionBar (PV-224)', () => {
  it('só existe no mobile: escondida a partir do md', () => {
    render(<MobileActionBar menuAllow={todasAsChaves()} />);
    expect(screen.getByRole('navigation').className).toContain('md:hidden');
  });

  it('mostra os 4 atalhos prioritários com rótulo curto e o botão "Mais"', () => {
    render(<MobileActionBar menuAllow={todasAsChaves()} />);
    const barra = within(screen.getByRole('navigation'));

    expect(barra.getAllByRole('button')).toHaveLength(5);
    expect(barra.getByText('quickCreate.short.appointment')).toBeTruthy();
    expect(barra.getByText('quickCreate.short.patient')).toBeTruthy();
    expect(barra.getByText('quickCreate.short.medicalRecord')).toBeTruthy();
    expect(barra.getByText('quickCreate.short.prescription')).toBeTruthy();
    expect(barra.getByText('quickCreate.more')).toBeTruthy();
  });

  it('tocar num atalho abre a tela de criação correspondente', () => {
    render(<MobileActionBar menuAllow={todasAsChaves()} />);

    fireEvent.click(screen.getByText('quickCreate.short.appointment'));

    expect(push).toHaveBeenCalledWith('/calendar?create=1');
  });

  it('"Mais" lista as ações que não couberam, e escolher uma navega e fecha', () => {
    render(<MobileActionBar menuAllow={todasAsChaves()} />);

    fireEvent.click(screen.getByText('quickCreate.more'));

    const lista = within(screen.getByRole('dialog'));
    expect(lista.getByText('quickCreate.vaccine')).toBeTruthy();
    expect(lista.getByText('quickCreate.task')).toBeTruthy();
    // quem já está na barra não se repete lá dentro
    expect(lista.queryByText('quickCreate.appointment')).toBeNull();

    fireEvent.click(lista.getByText('quickCreate.vaccine'));

    expect(push).toHaveBeenCalledWith('/vaccines?create=1');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('respeita a permissão: sem ela o atalho não aparece, e poucas ações dispensam o "Mais"', () => {
    render(<MobileActionBar menuAllow={new Set(['patients', 'calendar'])} />);
    const barra = within(screen.getByRole('navigation'));

    expect(barra.getAllByRole('button')).toHaveLength(2);
    expect(barra.queryByText('quickCreate.short.prescription')).toBeNull();
    expect(barra.queryByText('quickCreate.more')).toBeNull();
  });

  it('sem nenhuma permissão de criação, não desenha a barra', () => {
    render(<MobileActionBar menuAllow={new Set(['dashboard'])} />);

    expect(screen.queryByRole('navigation')).toBeNull();
    expect(document.body.classList.contains('has-action-bar')).toBe(false);
  });

  it.each(['/balcao', '/whatsapp', '/chatbot-workflows/xyz'])(
    'em %s some, porque a tela tem rodapé próprio',
    (caminho) => {
      rota.atual = caminho;
      render(<MobileActionBar menuAllow={todasAsChaves()} />);

      expect(screen.queryByRole('navigation')).toBeNull();
      expect(document.body.classList.contains('has-action-bar')).toBe(false);
    },
  );

  it('reserva espaço no <body> enquanto está na tela e devolve ao sair', () => {
    const { unmount } = render(<MobileActionBar menuAllow={todasAsChaves()} />);
    expect(document.body.classList.contains('has-action-bar')).toBe(true);

    unmount();

    expect(document.body.classList.contains('has-action-bar')).toBe(false);
  });
});
