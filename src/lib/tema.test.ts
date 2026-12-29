import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  TEMAS,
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
    [true, false].map((sistemaEscuro) => ({ escolha, sistemaEscuro })),
  );

  it.each(casos)('concorda com deveFicarEscuro: $escolha, sistema escuro $sistemaEscuro', (c) => {
    if (c.escolha) localStorage.setItem(TEMA_STORAGE_KEY, c.escolha);
    sistemaEm(c.sistemaEscuro);

    expect(rodarScript('/dashboard')).toBe(
      deveFicarEscuro({ escolha: lerTema(), sistemaEscuro: c.sistemaEscuro }),
    );
  });

  it('só escurece a área logada', () => {
    localStorage.setItem(TEMA_STORAGE_KEY, 'escuro');

    for (const publica of ['/', '/login', '/register', '/privacidade', '/termos-servicos-aplicativo']) {
      expect(rodarScript(publica), publica).toBe(false);
    }
    expect(rodarScript('/settings/exams')).toBe(true);
  });

  it('não derruba a página com o armazenamento bloqueado', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    expect(rodarScript('/dashboard')).toBe(false);
  });
});

describe('regra do tema', () => {
  it('o padrão é claro, mesmo com o sistema no escuro', () => {
    expect(lerTema()).toBe('claro');
    expect(deveFicarEscuro({ escolha: lerTema(), sistemaEscuro: true })).toBe(false);
  });

  it('valor desconhecido guardado volta ao padrão', () => {
    localStorage.setItem(TEMA_STORAGE_KEY, 'roxo');
    expect(lerTema()).toBe('claro');
  });

  it('escolha explícita vale mais que o sistema; "sistema" acompanha', () => {
    expect(deveFicarEscuro({ escolha: 'escuro', sistemaEscuro: false })).toBe(true);
    expect(deveFicarEscuro({ escolha: 'claro', sistemaEscuro: true })).toBe(false);
    expect(deveFicarEscuro({ escolha: 'sistema', sistemaEscuro: true })).toBe(true);
    expect(deveFicarEscuro({ escolha: 'sistema', sistemaEscuro: false })).toBe(false);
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
