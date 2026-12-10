import { describe, expect, it, vi } from 'vitest';
import { reservarAbaDePagamento, urlDePagamentoSegura } from './url-pagamento';

describe('urlDePagamentoSegura', () => {
  it('aceita o domínio do Asaas e subdomínios, por https', () => {
    expect(urlDePagamentoSegura('https://asaas.com/i/abc')).toBe('https://asaas.com/i/abc');
    expect(urlDePagamentoSegura('https://www.asaas.com/i/abc')).toBe('https://www.asaas.com/i/abc');
    expect(urlDePagamentoSegura('https://sandbox.asaas.com/i/abc')).toBe('https://sandbox.asaas.com/i/abc');
  });
  it.each([
    ['http (sem TLS)', 'http://asaas.com/i/abc'],
    ['host parecido', 'https://evilasaas.com/i/abc'],
    ['asaas como subdomínio de outro', 'https://asaas.com.evil.com/i/abc'],
    ['esquema perigoso', 'javascript:alert(1)'],
    ['não é URL', 'asaas.com/i/abc'],
    ['vazio', ''],
  ])('recusa %s', (_nome, valor) => {
    expect(urlDePagamentoSegura(valor)).toBeNull();
  });
  it('recusa o que não é string', () => {
    expect(urlDePagamentoSegura(undefined)).toBeNull();
    expect(urlDePagamentoSegura(null)).toBeNull();
    expect(urlDePagamentoSegura(123)).toBeNull();
    expect(urlDePagamentoSegura({ href: 'https://asaas.com' })).toBeNull();
  });
});

describe('reservarAbaDePagamento', () => {
  const abaFalsa = () => ({ opener: window as unknown, closed: false, location: { href: '' }, close: vi.fn() });

  it('abre em outra aba, sem opener', () => {
    const aba = abaFalsa();
    vi.spyOn(window, 'open').mockReturnValue(aba as unknown as Window);
    const reserva = reservarAbaDePagamento();
    expect(aba.opener).toBeNull();
    expect(reserva.abrir('https://asaas.com/i/abc')).toBe(true);
    expect(aba.location.href).toBe('https://asaas.com/i/abc');
    reserva.fechar();
    expect(aba.close).toHaveBeenCalled();
  });

  it('pop-up bloqueado ou aba fechada: não navega a aba atual', () => {
    const antes = window.location.href;
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const bloqueada = reservarAbaDePagamento();
    expect(bloqueada.abrir('https://asaas.com/i/abc')).toBe(false);
    bloqueada.fechar();
    open.mockReturnValue({ ...abaFalsa(), closed: true } as unknown as Window);
    expect(reservarAbaDePagamento().abrir('https://asaas.com/i/abc')).toBe(false);
    expect(window.location.href).toBe(antes);
  });
});
