import { describe, expect, it } from 'vitest';
import { cpfCnpjCompleto, formatarCpfCnpj } from './cpf-cnpj';

describe('formatarCpfCnpj', () => {
  it('mascara CPF e CNPJ e corta o excesso', () => {
    expect(formatarCpfCnpj('52998224725')).toBe('529.982.247-25');
    expect(formatarCpfCnpj('11222333000181999')).toBe('11.222.333/0001-81');
    expect(formatarCpfCnpj('529')).toBe('529');
  });

  it('completo só com 11 ou 14 dígitos', () => {
    expect(cpfCnpjCompleto('529.982.247-25')).toBe(true);
    expect(cpfCnpjCompleto('11.222.333/0001-81')).toBe(true);
    expect(cpfCnpjCompleto('529.982.247')).toBe(false);
    expect(cpfCnpjCompleto('1122233300018')).toBe(false);
  });
});
