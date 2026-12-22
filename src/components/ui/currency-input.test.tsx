import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CurrencyInput } from './currency-input';

vi.mock('react-i18next', () => import('@/test-utils/react-i18next-eco'));

/** Guarda o valor como as telas guardam (string decimal crua) e expõe o último enviado. */
function Campo({ inicial = '', aoMudar }: { inicial?: string; aoMudar?: (v: string) => void }) {
  const [valor, setValor] = useState(inicial);
  return (
    <CurrencyInput
      aria-label="preço"
      value={valor}
      onValueChange={(v) => {
        setValor(v);
        aoMudar?.(v);
      }}
    />
  );
}

const campo = () => screen.getByLabelText('preço') as HTMLInputElement;

describe('CurrencyInput (PV-206)', () => {
  it('dígitos entram pela direita, como em app de banco', async () => {
    const enviados: string[] = [];
    render(<Campo aoMudar={(v) => enviados.push(v)} />);
    await userEvent.type(campo(), '12345');
    expect(campo().value).toBe('123,45');
    expect(enviados.at(-1)).toBe('123.45');
  });

  it('mostra o símbolo do idioma e separador de milhar', () => {
    render(<Campo inicial="1234.5" />);
    expect(screen.getByText('R$')).toBeTruthy();
    expect(campo().value).toBe('1.234,50');
  });

  it('ignora letras e pontuação digitadas', () => {
    const enviados: string[] = [];
    render(<Campo aoMudar={(v) => enviados.push(v)} />);
    fireEvent.change(campo(), { target: { value: 'R$ 7,5a0' } });
    expect(enviados.at(-1)).toBe('7.50');
  });

  it('apagar tudo envia vazio, não zero', () => {
    const enviados: string[] = [];
    render(<Campo inicial="10" aoMudar={(v) => enviados.push(v)} />);
    fireEvent.change(campo(), { target: { value: '' } });
    expect(enviados.at(-1)).toBe('');
    expect(campo().value).toBe('');
  });

  it('valor numérico vindo do formulário (ex.: diária 0) aparece formatado', () => {
    render(<CurrencyInput aria-label="preço" value={0} onValueChange={() => undefined} />);
    expect(campo().value).toBe('0,00');
  });

  it('é texto com teclado decimal, não type="number"', () => {
    render(<Campo />);
    expect(campo().type).toBe('text');
    expect(campo().inputMode).toBe('decimal');
  });
});
