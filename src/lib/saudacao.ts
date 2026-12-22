/**
 * O que o cabeçalho mostra de quem está logado (PV-214): o primeiro nome na
 * saudação e as iniciais no avatar. Sem nome (perfil ainda carregando, ou
 * cadastro sem nome), volta ao rótulo do papel, que era o comportamento antigo.
 */
export function saudacaoDoUsuario(
  nome: string | null | undefined,
  rotuloDoPapel: string,
): { primeiroNome: string; iniciais: string } {
  const partes = (nome ?? '').trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) {
    return { primeiroNome: rotuloDoPapel, iniciais: rotuloDoPapel.slice(0, 2).toUpperCase() };
  }
  const primeira = partes[0];
  const ultima = partes.length > 1 ? partes[partes.length - 1] : '';
  const iniciais = (ultima ? primeira[0] + ultima[0] : primeira.slice(0, 2)).toUpperCase();
  return { primeiroNome: primeira, iniciais };
}
