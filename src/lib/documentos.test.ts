import { describe, expect, it } from 'vitest';
import {
  cepValido,
  cnhValida,
  cpfValido,
  formatarCnh,
  formatarMicrochip,
  microchipValido,
  rgValido,
} from './documentos';

describe('documentos (espelho do backend)', () => {
  it('CPF: dígito verificador, com ou sem máscara', () => {
    expect(cpfValido('529.982.247-25')).toBe(true);
    expect(cpfValido('52998224725')).toBe(true);
    // Dígito que sai 10 no cálculo e vira 0.
    expect(cpfValido('100.000.001-08')).toBe(true);
    expect(cpfValido('529.982.247-26')).toBe(false);
    expect(cpfValido('111.111.111-11')).toBe(false);
    expect(cpfValido('529.982.247')).toBe(false);
  });

  it('CNH: dígito verificador, com ou sem máscara', () => {
    expect(cnhValida('02650306461')).toBe(true);
    expect(cnhValida('026.503.064-61')).toBe(true);
    expect(cnhValida('02650306462')).toBe(false);
    expect(cnhValida('11111111111')).toBe(false);
    expect(cnhValida('123')).toBe(false);
  });

  it('RG: só confere a forma', () => {
    expect(rgValido('12.345.678-9')).toBe(true);
    expect(rgValido('MG-12.345.678')).toBe(true);
    expect(rgValido('1234')).toBe(false);
    expect(rgValido('11111111')).toBe(false);
    expect(rgValido('ABCDEFGH')).toBe(false);
    expect(rgValido('12345;DROP')).toBe(false);
  });

  it('CEP: 8 dígitos, não zerado', () => {
    expect(cepValido('90010-000')).toBe(true);
    expect(cepValido('90010000')).toBe(true);
    expect(cepValido('9001-0000')).toBe(false);
    expect(cepValido('00000-000')).toBe(false);
  });

  it('microchip: 15 dígitos, ignora espaço e hífen', () => {
    expect(microchipValido('985112345678901')).toBe(true);
    expect(microchipValido('985 112 345 678 901')).toBe(true);
    expect(microchipValido('98511234567890')).toBe(false);
    expect(microchipValido('000000000000000')).toBe(false);
  });

  it('máscaras', () => {
    expect(formatarCnh('02650306461')).toBe('026.503.064-61');
    expect(formatarCnh('0265')).toBe('026.5');
    expect(formatarMicrochip('985112345678901')).toBe('985 112 345 678 901');
    expect(formatarMicrochip('98a5')).toBe('985');
  });
});
