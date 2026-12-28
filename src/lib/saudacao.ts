/** Tratamento antes do nome: "Dr.", "Dra", "Prof.ª", "Sr.". */
const TRATAMENTO = /^(dr|dra|prof|profa|sr|sra)\.?[ªº]?$/i;

/**
 * O que o cabeçalho mostra de quem está logado (PV-214): o primeiro nome na
 * saudação e as iniciais no avatar. Sem nome (perfil ainda carregando, ou
 * cadastro sem nome), volta ao rótulo do papel, que era o comportamento antigo.
 * Tratamento acompanha o nome ("Dra. Camila") e fica fora das iniciais.
 */
export function saudacaoDoUsuario(
  nome: string | null | undefined,
  rotuloDoPapel: string,
): { primeiroNome: string; iniciais: string } {
  const partes = (nome ?? '').trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) {
    return { primeiroNome: rotuloDoPapel, iniciais: rotuloDoPapel.slice(0, 2).toUpperCase() };
  }
  let inicio = 0;
  while (inicio < partes.length - 1 && TRATAMENTO.test(partes[inicio])) inicio += 1;
  const tratamento = partes.splice(0, inicio);
  const primeira = partes[0];
  const ultima = partes.length > 1 ? partes[partes.length - 1] : '';
  const iniciais = (ultima ? primeira[0] + ultima[0] : primeira.slice(0, 2)).toUpperCase();
  return { primeiroNome: [...tratamento, primeira].join(' '), iniciais };
}
