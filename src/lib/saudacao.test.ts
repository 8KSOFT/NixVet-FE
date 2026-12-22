import { describe, expect, it } from 'vitest';
import { saudacaoDoUsuario } from './saudacao';

describe('saudacaoDoUsuario (PV-214)', () => {
  it('usa o primeiro nome e as iniciais do primeiro e do último nome', () => {
    expect(saudacaoDoUsuario('Ana Paula de Souza', 'Veterinário(a)')).toEqual({
      primeiroNome: 'Ana',
      iniciais: 'AS',
    });
  });

  it('nome único: duas primeiras letras como iniciais', () => {
    expect(saudacaoDoUsuario('marcelo', 'Administrador')).toEqual({
      primeiroNome: 'marcelo',
      iniciais: 'MA',
    });
  });

  it('ignora espaços sobrando', () => {
    expect(saudacaoDoUsuario('  Bia   Lima  ', 'Recepção').primeiroNome).toBe('Bia');
  });

  it('sem nome (perfil carregando), volta ao papel como antes', () => {
    expect(saudacaoDoUsuario(undefined, 'Administrador')).toEqual({
      primeiroNome: 'Administrador',
      iniciais: 'AD',
    });
    expect(saudacaoDoUsuario('   ', 'Recepção').primeiroNome).toBe('Recepção');
  });
});
