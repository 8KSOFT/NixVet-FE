import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-i18next', () => import('@/test-utils/react-i18next-eco'));

import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { TEMA_STORAGE_KEY, salvarTema } from '@/lib/tema';
import { SeletorDeTema } from './SeletorDeTema';
import { TemaDaAreaLogada } from './TemaDaAreaLogada';

const escuro = () => document.documentElement.classList.contains('dark');

let mudarSistema: (matches: boolean) => void;

beforeEach(() => {
  localStorage.clear();
  document.documentElement.classList.remove('dark');
  const ouvintes = new Set<() => void>();
  const consulta = {
    matches: false,
    addEventListener: (_: string, f: () => void) => ouvintes.add(f),
    removeEventListener: (_: string, f: () => void) => ouvintes.delete(f),
  };
  mudarSistema = (matches) => {
    consulta.matches = matches;
    ouvintes.forEach((f) => f());
  };
  vi.stubGlobal('matchMedia', () => consulta);
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});

describe('TemaDaAreaLogada', () => {
  it('aplica a escolha guardada e devolve o claro ao sair da área logada', () => {
    localStorage.setItem(TEMA_STORAGE_KEY, 'escuro');

    const { unmount } = render(<TemaDaAreaLogada />);
    expect(escuro()).toBe(true);
    unmount();
    expect(escuro()).toBe(false);
  });

  it('em "sistema", acompanha a troca do sistema operacional sem recarregar', () => {
    localStorage.setItem(TEMA_STORAGE_KEY, 'sistema');
    render(<TemaDaAreaLogada />);

    expect(escuro()).toBe(false);
    act(() => mudarSistema(true));
    expect(escuro()).toBe(true);
  });

  it('quem nunca escolheu fica no claro, mesmo com o sistema no escuro', () => {
    mudarSistema(true);
    render(<TemaDaAreaLogada />);
    expect(escuro()).toBe(false);
  });
});

describe('SeletorDeTema', () => {
  const abrir = () =>
    render(
      <>
        <TemaDaAreaLogada />
        <DropdownMenu defaultOpen>
          <DropdownMenuTrigger>menu</DropdownMenuTrigger>
          <DropdownMenuContent>
            <SeletorDeTema />
          </DropdownMenuContent>
        </DropdownMenu>
      </>,
    );

  it('troca o tema na hora, guarda a escolha e mantém o menu aberto', async () => {
    abrir();
    expect(screen.getByRole('menuitemradio', { name: 'theme.claro' }).getAttribute('aria-checked')).toBe('true');

    await userEvent.click(screen.getByRole('menuitemradio', { name: 'theme.escuro' }));

    expect(escuro()).toBe(true);
    expect(localStorage.getItem(TEMA_STORAGE_KEY)).toBe('escuro');
    expect(screen.getByRole('menuitemradio', { name: 'theme.escuro' }).getAttribute('aria-checked')).toBe('true');
  });

  it('reflete a escolha feita em outro lugar', () => {
    abrir();
    act(() => salvarTema('sistema'));
    expect(screen.getByRole('menuitemradio', { name: 'theme.sistema' }).getAttribute('aria-checked')).toBe('true');
  });
});
