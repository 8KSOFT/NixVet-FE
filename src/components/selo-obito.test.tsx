import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import '@/lib/i18n/instance';
import { SeloObito } from './selo-obito';

describe('SeloObito', () => {
  it.each([undefined, null, ''])('paciente vivo (%s) não mostra nada', (data) => {
    const { container } = render(<SeloObito data={data} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('mostra o selo com o dia no fuso da clínica', () => {
    // 22h de 30/12 em Brasília já é 31/12 em UTC.
    render(<SeloObito data="2026-12-31T01:00:00.000Z" />);
    expect(screen.getByText('Óbito')).toHaveAttribute('title', 'Óbito em 30/12/2026');
  });
});
