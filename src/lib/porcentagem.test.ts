import { describe, expect, it } from 'vitest';
import { lerPorcentagem, mostrarPorcentagem } from './porcentagem';

describe('lerPorcentagem', () => {
  it.each([
    ['2', 2],
    ['2,5', 2.5],
    ['0.65', 0.65],
    [' 3,00 ', 3],
    ['0', 0],
    ['100', 100],
  ])('"%s" → %s', (texto, esperado) => {
    expect(lerPorcentagem(texto)).toBe(esperado);
  });

  it.each(['', '  ', 'dois', '-1', '100,01', '101', '2,555', '1e2', '2,'])(
    '"%s" é inválido',
    (texto) => {
      expect(lerPorcentagem(texto)).toBeNull();
    },
  );
});

describe('mostrarPorcentagem', () => {
  it('usa vírgula decimal', () => {
    expect(mostrarPorcentagem(2.5)).toBe('2,5');
    expect(mostrarPorcentagem(0)).toBe('0');
  });

  it('vazio quando não há valor', () => {
    expect(mostrarPorcentagem(null)).toBe('');
    expect(mostrarPorcentagem(undefined)).toBe('');
    expect(mostrarPorcentagem(Number.NaN)).toBe('');
  });
});
