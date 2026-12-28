import { describe, expect, it, vi } from 'vitest';

const get = vi.fn();
vi.mock('@/lib/axios', () => ({ default: { get: (...a: unknown[]) => get(...a), post: vi.fn() } }));

import { baixarMidiaWhatsapp } from './useWhatsappConversations';

// Sem mockReset: a config já usa `restoreMocks`, e os dois juntos fazem o erro do mock vazar.

describe('baixarMidiaWhatsapp (PV-194)', () => {
  it('pede o arquivo da mensagem como blob e devolve o Blob', async () => {
    const arquivo = new Blob(['conteudo'], { type: 'image/png' });
    get.mockResolvedValue({ data: arquivo });

    const r = await baixarMidiaWhatsapp('msg-1');

    expect(get).toHaveBeenCalledWith('/whatsapp/messages/msg-1/media', { responseType: 'blob' });
    expect(r).toBe(arquivo);
  });

  it('propaga a falha para o componente mostrar o estado de erro', async () => {
    get.mockRejectedValue(new Error('404'));

    await expect(baixarMidiaWhatsapp('msg-2')).rejects.toThrow('404');
  });
});
