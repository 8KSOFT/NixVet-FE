import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConfigNfse } from '@/app/types/superadmin-finance';
import '@/lib/i18n/instance';
import { ConfigNfseForm } from './ConfigNfseForm';

const put = vi.fn();
const post = vi.fn();
vi.mock('@/lib/axios', () => ({
  default: {
    put: (...a: unknown[]) => put(...a),
    post: (...a: unknown[]) => post(...a),
    get: vi.fn(),
  },
}));

const base: ConfigNfse = {
  codigoMunicipal: '010500100',
  descricaoServico: 'Licenciamento de software',
  aliquotas: null,
  origem: 'ambiente',
  atualizadoEm: null,
  atualizadoPor: null,
  assinaturas: 2,
};

function montar(config: ConfigNfse) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ConfigNfseForm config={config} />
    </QueryClientProvider>,
  );
}

describe('ConfigNfseForm', () => {
  beforeEach(() => {
    put.mockResolvedValue({ data: base });
    post.mockResolvedValue({ data: { total: 2, atualizadas: 1, falhas: [] } });
  });

  it('sem ISS avisa que nenhuma nota é pedida e não deixa aplicar', () => {
    montar(base);
    expect(screen.getByText(/Sem alíquota de ISS nenhuma nota é pedida/)).toBeInTheDocument();
    expect(screen.getByText(/vêm das variáveis do servidor/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Aplicar às assinaturas/ })).toBeDisabled();
  });

  it('não salva com ISS vazio e aponta o campo', async () => {
    montar(base);
    await userEvent.click(screen.getByRole('button', { name: /Salvar/ }));
    expect(put).not.toHaveBeenCalled();
    expect(screen.getByLabelText('ISS')).toHaveAttribute('aria-invalid', 'true');
  });

  it('salva com vírgula decimal convertida em número', async () => {
    montar(base);
    await userEvent.type(screen.getByLabelText('ISS'), '2,5');
    await userEvent.click(screen.getByRole('button', { name: /Salvar/ }));
    expect(put).toHaveBeenCalledWith('/superadmin/finance/nfse', {
      municipalServiceCode: '010500100',
      serviceDescription: 'Licenciamento de software',
      iss: 2.5,
      pis: 0,
      cofins: 0,
      csll: 0,
      inss: 0,
      ir: 0,
      retainIss: false,
    });
  });

  it('com configuração salva, aplica depois de confirmar e mostra as recusas', async () => {
    post.mockResolvedValue({
      data: {
        total: 2,
        atualizadas: 1,
        falhas: [{ tenantId: 't2', clinica: 'Clínica B', motivo: 'Assinatura removida.' }],
      },
    });
    montar({
      ...base,
      origem: 'banco',
      atualizadoEm: '2026-12-07T13:00:00Z',
      aliquotas: { retainIss: false, iss: 2, pis: 0, cofins: 0, csll: 0, inss: 0, ir: 0 },
    });
    const aplicar = screen.getByRole('button', { name: /Aplicar às assinaturas/ });
    expect(aplicar).toBeEnabled();
    await userEvent.click(aplicar);
    const dialogo = await screen.findByRole('alertdialog');
    await userEvent.click(
      Array.from(dialogo.querySelectorAll('button')).find((b) => /Aplicar/.test(b.textContent ?? ''))!,
    );
    expect(post).toHaveBeenCalledWith('/superadmin/finance/nfse/aplicar');
    expect(await screen.findByText('1 de 2 assinaturas atualizadas.')).toBeInTheDocument();
    expect(screen.getByText(/Assinatura removida\./)).toBeInTheDocument();
  });

  it('alteração por salvar desliga o "Aplicar"', async () => {
    montar({
      ...base,
      origem: 'banco',
      atualizadoEm: '2026-12-07T13:00:00Z',
      aliquotas: { retainIss: false, iss: 2, pis: 0, cofins: 0, csll: 0, inss: 0, ir: 0 },
    });
    await userEvent.clear(screen.getByLabelText('ISS'));
    await userEvent.type(screen.getByLabelText('ISS'), '3');
    expect(screen.getByRole('button', { name: /Aplicar às assinaturas/ })).toBeDisabled();
    expect(screen.getByText('Salve as alterações antes de aplicar.')).toBeInTheDocument();
  });
});
