import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-i18next', () => import('@/test-utils/react-i18next-eco'));

import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { TEMA_STORAGE_KEY, salvarTema } from '@/lib/tema';
import { SeletorDeTema } from './SeletorDeTema';
import { TemaDaAreaLogada } from './TemaDaAreaLogada';

const escuro = () => document.documentElement.classList.contains('dark');
const entrarComo = (role: string) => localStorage.setItem('user', JSON.stringify({ role }));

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
    entrarComo('superadmin');
    localStorage.setItem(TEMA_STORAGE_KEY, 'escuro');

    const { unmount } = render(<TemaDaAreaLogada />);
    expect(escuro()).toBe(true);
    unmount();
    expect(escuro()).toBe(false);
  });

  it('em "sistema", acompanha a troca do sistema operacional sem recarregar', () => {
    entrarComo('superadmin');
    localStorage.setItem(TEMA_STORAGE_KEY, 'sistema');
    render(<TemaDaAreaLogada />);

    expect(escuro()).toBe(false);
    act(() => mudarSistema(true));
    expect(escuro()).toBe(true);
  });

  it('quem não pode escolher fica no claro, mesmo com escuro guardado no navegador', () => {
    entrarComo('admin');
    localStorage.setItem(TEMA_STORAGE_KEY, 'escuro');
    render(<TemaDaAreaLogada />);
    expect(escuro()).toBe(false);
  });
});

describe('SeletorDeTema', () => {
  const abrir = (papel: string) =>
    render(
      <>
        <TemaDaAreaLogada />
        <DropdownMenu defaultOpen>
          <DropdownMenuTrigger>menu</DropdownMenuTrigger>
          <DropdownMenuContent>
            <SeletorDeTema papel={papel} />
          </DropdownMenuContent>
        </DropdownMenu>
      </>,
    );

  it('troca o tema na hora, guarda a escolha e mantém o menu aberto', async () => {
    entrarComo('superadmin');
    abrir('superadmin');
    expect(screen.getByRole('menuitemradio', { name: 'theme.claro' }).getAttribute('aria-checked')).toBe('true');

    await userEvent.click(screen.getByRole('menuitemradio', { name: 'theme.escuro' }));

    expect(escuro()).toBe(true);
    expect(localStorage.getItem(TEMA_STORAGE_KEY)).toBe('escuro');
    expect(screen.getByRole('menuitemradio', { name: 'theme.escuro' }).getAttribute('aria-checked')).toBe('true');
  });

  it('reflete a escolha feita em outro lugar', () => {
    entrarComo('superadmin');
    abrir('superadmin');
    act(() => salvarTema('sistema'));
    expect(screen.getByRole('menuitemradio', { name: 'theme.sistema' }).getAttribute('aria-checked')).toBe('true');
  });

  it('não aparece para os outros papéis', () => {
    abrir('admin');
    expect(screen.queryByRole('menuitemradio')).toBeNull();
  });
});
