import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  TEMAS,
  TEMA_LIBERADO_PARA_TODOS,
  TEMA_STORAGE_KEY,
  assinarTema,
  deveFicarEscuro,
  lerTema,
  salvarTema,
  scriptDoTema,
} from './tema';

const raiz = document.documentElement;

function sistemaEm(escuro: boolean) {
  vi.stubGlobal('matchMedia', () => ({ matches: escuro }));
}

function rodarScript(rota: string) {
  window.history.pushState({}, '', rota);
  // O mesmo texto que vai para o <head>, executado de verdade.
  new Function(scriptDoTema())();
  return raiz.classList.contains('dark');
}

beforeEach(() => {
  localStorage.clear();
  raiz.classList.remove('dark');
  sistemaEm(false);
});
afterEach(() => {
  raiz.classList.remove('dark');
  window.history.pushState({}, '', '/');
});

describe('script do <head>', () => {
  const casos = [undefined, ...TEMAS].flatMap((escolha) =>
    ['superadmin', 'admin', undefined].flatMap((papel) =>
      [true, false].map((sistemaEscuro) => ({ escolha, papel, sistemaEscuro })),
    ),
  );

  it.each(casos)('concorda com deveFicarEscuro: $escolha, $papel, sistema escuro $sistemaEscuro', (c) => {
    if (c.escolha) localStorage.setItem(TEMA_STORAGE_KEY, c.escolha);
    if (c.papel) localStorage.setItem('user', JSON.stringify({ role: c.papel }));
    sistemaEm(c.sistemaEscuro);

    expect(rodarScript('/dashboard')).toBe(
      deveFicarEscuro({ escolha: lerTema(), papel: c.papel, sistemaEscuro: c.sistemaEscuro }),
    );
  });

  it('só escurece a área logada', () => {
    localStorage.setItem(TEMA_STORAGE_KEY, 'escuro');
    localStorage.setItem('user', JSON.stringify({ role: 'superadmin' }));

    for (const publica of ['/', '/login', '/register', '/privacidade', '/termos-servicos-aplicativo']) {
      expect(rodarScript(publica), publica).toBe(false);
    }
    expect(rodarScript('/settings/exams')).toBe(true);
  });

  it('não derruba a página com o armazenamento corrompido', () => {
    localStorage.setItem(TEMA_STORAGE_KEY, 'escuro');
    for (const user of ['{quebrado', 'null', '"texto"']) {
      localStorage.setItem('user', user);
      expect(rodarScript('/dashboard')).toBe(false);
    }
  });
});

describe('regra do tema', () => {
  it('o padrão é claro, mesmo com o sistema no escuro', () => {
    expect(lerTema()).toBe('claro');
    expect(deveFicarEscuro({ escolha: lerTema(), papel: 'superadmin', sistemaEscuro: true })).toBe(false);
  });

  it('valor desconhecido guardado volta ao padrão', () => {
    localStorage.setItem(TEMA_STORAGE_KEY, 'roxo');
    expect(lerTema()).toBe('claro');
  });

  // Muda junto com a liberação (etapa 5 do plano).
  it('só o superadmin vê o escuro enquanto as telas são convertidas', () => {
    expect(TEMA_LIBERADO_PARA_TODOS).toBe(false);
    expect(deveFicarEscuro({ escolha: 'escuro', papel: 'admin', sistemaEscuro: true })).toBe(false);
    expect(deveFicarEscuro({ escolha: 'escuro', papel: 'superadmin', sistemaEscuro: false })).toBe(true);
  });

  it('salvar avisa quem assina, e cancelar para de avisar', () => {
    const avisar = vi.fn();
    const cancelar = assinarTema(avisar);
    salvarTema('escuro');
    expect(lerTema()).toBe('escuro');
    expect(avisar).toHaveBeenCalledTimes(1);

    cancelar();
    salvarTema('claro');
    expect(avisar).toHaveBeenCalledTimes(1);
  });
});
