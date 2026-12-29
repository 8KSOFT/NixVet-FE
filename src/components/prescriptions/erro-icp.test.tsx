import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ErroIcpBox } from './erro-icp';
import '@/lib/i18n/instance';

describe('ErroIcpBox (PV-272)', () => {
  const erro = {
    status: 422,
    code: 'ICP_RECUSADO',
    mensagem: 'A Certillion recusou a assinatura.',
    requestId: 'req-1',
    diagnostico: { etapa: 'assinatura', code: 620, name: 'CERTIFICATE_NOT_FOUND' },
  };

  it('mostra a mensagem e esconde os detalhes até pedir', async () => {
    render(<ErroIcpBox erro={erro} />);
    expect(screen.getByRole('alert')).toHaveTextContent('A Certillion recusou a assinatura.');
    expect(screen.queryByTestId('erro-icp-detalhes')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Ver detalhes' }));
    expect(screen.getByTestId('erro-icp-detalhes')).toHaveTextContent('CERTIFICATE_NOT_FOUND');
  });

  it('copia os detalhes para mandar ao suporte', async () => {
    const user = userEvent.setup();
    const escrever = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    render(<ErroIcpBox erro={erro} />);
    await user.click(screen.getByRole('button', { name: 'Ver detalhes' }));
    await user.click(screen.getByRole('button', { name: 'Copiar detalhes' }));
    expect(escrever).toHaveBeenCalledWith(expect.stringContaining('"request_id": "req-1"'));
  });

  it('renderiza a ação extra (descartar) dentro do alerta', () => {
    render(
      <ErroIcpBox erro={{ ...erro, code: 'ICP_RESULTADO_INDETERMINADO' }}>
        <button type="button">descartar</button>
      </ErroIcpBox>,
    );
    expect(screen.getByRole('alert')).toContainElement(screen.getByRole('button', { name: 'descartar' }));
  });
});
