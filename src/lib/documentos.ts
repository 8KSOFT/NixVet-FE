/**
 * Validadores de documento espelhando o backend (`documentos.validator.ts`).
 * Repetir a regra aqui só poupa o ida e volta; quem decide é a API.
 */

const soDigitos = (v: string) => v.replace(/\D/g, '');

/** CPF: 11 dígitos com dois dígitos verificadores. Recusa sequências repetidas. */
export function cpfValido(valor: string): boolean {
  const d = soDigitos(valor);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const digito = (tamanho: number) => {
    let soma = 0;
    for (let i = 0; i < tamanho; i++) soma += Number(d[i]) * (tamanho + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return digito(9) === Number(d[9]) && digito(10) === Number(d[10]);
}

/** CNH: 11 dígitos com dois dígitos verificadores. Recusa sequências repetidas. */
export function cnhValida(valor: string): boolean {
  const d = soDigitos(valor);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;

  let dsc = 0;
  let soma = 0;
  for (let i = 0, j = 9; i < 9; i++, j--) soma += Number(d[i]) * j;
  let dv1 = soma % 11;
  if (dv1 >= 10) {
    dv1 = 0;
    dsc = 2;
  }

  soma = 0;
  for (let i = 0, j = 1; i < 9; i++, j++) soma += Number(d[i]) * j;
  const resto = soma % 11;
  let dv2 = resto >= 10 ? 0 : resto - dsc;
  if (dv2 < 0) dv2 += 11;
  if (dv2 >= 10) dv2 = 0;

  return d.slice(9) === `${dv1}${dv2}`;
}

/**
 * RG não tem dígito verificador nacional (cada UF tem o seu formato): confere
 * só a forma. 5 a 14 caracteres entre letras e números, aceitando ponto,
 * hífen e barra, com ao menos 5 dígitos e sem repetir um único caractere.
 */
export function rgValido(valor: string): boolean {
  const texto = valor.trim();
  if (!/^[0-9A-Za-z.\-/]+$/.test(texto)) return false;
  const limpo = texto.replace(/[.\-/]/g, '');
  if (limpo.length < 5 || limpo.length > 14) return false;
  if (soDigitos(limpo).length < 5) return false;
  return !/^(.)\1+$/.test(limpo);
}

/** CEP brasileiro: 8 dígitos, com ou sem hífen, diferente de 00000000. */
export function cepValido(valor: string): boolean {
  if (!/^\d{5}-?\d{3}$/.test(valor.trim())) return false;
  return soDigitos(valor) !== '00000000';
}

/** Microchip ISO 11784/11785: 15 dígitos; espaço e hífen são ignorados. */
export function microchipValido(valor: string): boolean {
  const limpo = valor.replace(/[\s-]/g, '');
  return /^\d{15}$/.test(limpo) && !/^(\d)\1{14}$/.test(limpo);
}

/** Máscara enquanto digita a CNH: 000.000.000-00. */
export function formatarCnh(valor: string): string {
  const d = soDigitos(valor).slice(0, 11);
  return d
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}

/** Máscara do microchip: 000 000 000 000 000 (só dígitos, até 15). */
export function formatarMicrochip(valor: string): string {
  const d = soDigitos(valor).slice(0, 15);
  return d.replace(/(\d{3})(?=\d)/g, '$1 ');
}
