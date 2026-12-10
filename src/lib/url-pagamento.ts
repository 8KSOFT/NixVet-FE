/**
 * Destino de pagamento vindo da API, conferido antes de tirar o usuário da
 * página.
 *
 * O checkout redireciona para `paymentUrl` com `window.location.href`. O valor
 * vem do backend, que o recebe do Asaas — mas qualquer falha no meio (resposta
 * adulterada, bug que devolva outro campo) viraria redirect para onde a
 * resposta mandasse, logado e no meio de uma cobrança. Só segue para host do
 * Asaas, por https.
 */
const HOSTS_ASAAS = ['asaas.com'];

/**
 * Aba onde o checkout vai abrir, para o NixVet continuar na aba original.
 * Reservada ainda no clique, antes de chamar a API: `window.open` depois de um
 * `await` cai no bloqueador de pop-up. `opener` é cortado antes de o endereço
 * externo entrar (`noopener` no `window.open` devolveria `null`).
 */
export function reservarAbaDePagamento() {
  const aba = window.open('', '_blank');
  if (aba) aba.opener = null;
  return {
    /** `false`: a aba foi bloqueada ou fechada, e quem chama oferece um link. */
    abrir(url: string): boolean {
      if (!aba || aba.closed) return false;
      aba.location.href = url;
      return true;
    },
    fechar(): void {
      aba?.close();
    },
  };
}

export function urlDePagamentoSegura(valor: unknown): string | null {
  if (typeof valor !== 'string' || !valor) return null;
  try {
    const u = new URL(valor);
    if (u.protocol !== 'https:') return null;
    const host = u.hostname.toLowerCase();
    const ok = HOSTS_ASAAS.some((h) => host === h || host.endsWith(`.${h}`));
    return ok ? u.toString() : null;
  } catch {
    return null;
  }
}
