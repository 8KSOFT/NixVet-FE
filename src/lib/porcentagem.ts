/**
 * Lê uma porcentagem digitada (alíquota): aceita vírgula ou ponto decimal,
 * até duas casas, de 0 a 100. Devolve `null` para vazio ou inválido, para o
 * formulário apontar o campo em vez de mandar um número errado.
 */
export function lerPorcentagem(texto: string): number | null {
  const limpo = texto.trim().replace(',', '.');
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(limpo)) return null;
  const n = Number(limpo);
  return n >= 0 && n <= 100 ? n : null;
}

/** Porcentagem para o campo de texto, com vírgula decimal (padrão brasileiro). */
export function mostrarPorcentagem(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '';
  return String(n).replace('.', ',');
}
