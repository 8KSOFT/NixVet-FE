import { beforeEach, describe, expect, it } from 'vitest';
import { consumirPendente, detalhesParaCopiar, erroIcpDe, guardarPendente } from './assinatura-icp';

/** PV-272 — o que atravessa a ida ao PSC e a leitura dos erros da assinatura ICP. */

const erroDaApi = (status: number, data: object) => ({ isAxiosError: true, response: { status, data } });

describe('assinatura pendente no sessionStorage', () => {
  beforeEach(() => sessionStorage.clear());

  it('guarda e devolve a receita uma vez só', () => {
    guardarPendente('p-1', { prescription_type: 'SIMPLE', signing_method: 'QUALIFIED_ICP' }, 1000);
    expect(consumirPendente(2000)).toEqual({
      prescriptionId: 'p-1',
      payload: { prescription_type: 'SIMPLE', signing_method: 'QUALIFIED_ICP' },
      criadaEm: 1000,
    });
    expect(consumirPendente(2000)).toBeNull();
  });

  it('pendente com mais de 15 minutos não assina nada', () => {
    guardarPendente('p-1', { prescription_type: 'SIMPLE' }, 0);
    expect(consumirPendente(15 * 60_000 + 1)).toBeNull();
  });

  it('conteúdo adulterado é ignorado', () => {
    sessionStorage.setItem('nixvet:icp:pendente', '{"prescriptionId": 7}');
    expect(consumirPendente()).toBeNull();
    sessionStorage.setItem('nixvet:icp:pendente', 'não é json');
    expect(consumirPendente()).toBeNull();
  });
});

describe('erroIcpDe', () => {
  it('lê code, mensagem, request id e o diagnóstico da Certillion', () => {
    const e = erroIcpDe(
      erroDaApi(422, {
        statusCode: 422,
        message: 'O certificado não foi encontrado no PSC escolhido.',
        code: 'ICP_RECUSADO',
        requestId: 'req-123',
        diagnostico: { etapa: 'assinatura', code: 620 },
      }),
      'falhou',
    );
    expect(e).toEqual({
      status: 422,
      code: 'ICP_RECUSADO',
      mensagem: 'O certificado não foi encontrado no PSC escolhido.',
      requestId: 'req-123',
      diagnostico: { etapa: 'assinatura', code: 620 },
    });
    const texto = detalhesParaCopiar(e);
    expect(JSON.parse(texto)).toMatchObject({ code: 'ICP_RECUSADO', request_id: 'req-123', certillion: { code: 620 } });
  });

  it('também no formato problem+json', () => {
    const e = erroIcpDe(
      erroDaApi(409, { status: 409, detail: 'Autorize', code: 'ICP_AUTORIZACAO_NECESSARIA' }),
      'falhou',
    );
    expect(e.code).toBe('ICP_AUTORIZACAO_NECESSARIA');
    expect(e.mensagem).toBe('Autorize');
  });

  it('sem resposta usa o texto padrão', () => {
    expect(erroIcpDe({ isAxiosError: true, message: 'Network Error' }, 'falhou')).toMatchObject({
      status: 0,
      mensagem: 'falhou',
    });
  });
});
