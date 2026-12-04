/** Máscara enquanto se digita: CPF até 11 dígitos, CNPJ daí em diante. */
export function formatarCpfCnpj(valor: string): string {
  const d = valor.replace(/\D/g, '').slice(0, 14);
  if (d.length <= 11) {
    return d
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
  }
  return d
    .replace(/(\d{2})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1/$2')
    .replace(/(\d{4})(\d{1,2})$/, '$1-$2');
}

/** Só o tamanho: quem confere os dígitos é o Asaas. */
export function cpfCnpjCompleto(valor: string): boolean {
  const n = valor.replace(/\D/g, '').length;
  return n === 11 || n === 14;
}
