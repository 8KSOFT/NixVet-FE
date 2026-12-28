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

  it('tratamento acompanha o nome e não conta nas iniciais', () => {
    expect(saudacaoDoUsuario('Dra. Camila Ferraz', 'Veterinário(a)')).toEqual({
      primeiroNome: 'Dra. Camila',
      iniciais: 'CF',
    });
    expect(saudacaoDoUsuario('Prof. Dr. João Reis', 'x')).toEqual({ primeiroNome: 'Prof. Dr. João', iniciais: 'JR' });
    expect(saudacaoDoUsuario('dr Marcos', 'x')).toEqual({ primeiroNome: 'dr Marcos', iniciais: 'MA' });
  });

  it('nome que só começa parecido, ou só o tratamento, fica como está', () => {
    expect(saudacaoDoUsuario('Drauzio Lima', 'x').primeiroNome).toBe('Drauzio');
    expect(saudacaoDoUsuario('Dra.', 'x').primeiroNome).toBe('Dra.');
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
