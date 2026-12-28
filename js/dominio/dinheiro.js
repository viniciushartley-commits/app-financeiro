// Dinheiro: sempre em centavos inteiros. Nada aqui usa ponto flutuante para guardar valor.

const formato = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** 123456 -> "R$ 1.234,56" (com espaço que não quebra linha) */
export function formatar(centavos) {
  const c = Object.is(centavos, -0) ? 0 : centavos || 0;
  return formato.format(c / 100);
}

/** 123456 -> "1234,56" (para CSV) */
export function decimal(centavos) {
  const abs = Math.abs(centavos);
  const texto = `${Math.trunc(abs / 100)},${String(abs % 100).padStart(2, '0')}`;
  return centavos < 0 ? `-${texto}` : texto;
}

/** Lê só os dígitos digitados: "1.234,56" -> 123456 */
export function lerDigitos(texto) {
  const digitos = String(texto).replace(/\D/g, '').slice(0, 12);
  return digitos ? parseInt(digitos, 10) : 0;
}

/**
 * Divide um total em n parcelas inteiras. Os centavos que sobram vão para as
 * primeiras parcelas, então a soma é sempre exatamente igual ao total.
 */
export function dividir(total, n) {
  if (!Number.isInteger(total) || total < 0) throw new RangeError('Total inválido');
  if (!Number.isInteger(n) || n < 1) throw new RangeError('Número de parcelas inválido');
  const base = Math.floor(total / n);
  const resto = total - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < resto ? 1 : 0));
}
