// Parte de outras pessoas em uma despesa. A fatura e o saldo usam sempre o valor
// cheio; só o "quanto eu gastei" desconta o que é dos outros.
//   despesa: partes = [{ nome, valor }], deOutros = true
//   recebimento: tipo 'ajuste' com recebidoDe = nome, deOutros = true (entra na conta e não é receita)
//   fixo: partes = [{ nome, valor }] combinadas para o valor partesBase

export const somaPartes = (x) => (x.partes || []).reduce((s, p) => s + p.valor, 0);

/** "João", "joao " e "JOÃO" são a mesma pessoa. */
export const chaveNome = (nome) => nome.normalize('NFD').replace(/\p{M}/gu, '').trim().replace(/\s+/g, ' ').toLowerCase();

/** Campos gravados na despesa. Sem partes, os campos ficam nulos. */
export const camposPartes = (partes) => (partes?.length ? { partes, deOutros: true } : { partes: null, deOutros: null });

/**
 * Reparte as partes de uma compra pelos valores das parcelas. Cada pessoa paga no
 * total exatamente a parte dela, e nenhuma parcela tem partes maiores que ela.
 */
export function partesNasParcelas(partes, valores) {
  const total = valores.reduce((a, b) => a + b, 0);
  const dado = partes.map(() => 0);
  let acumulado = 0;
  return valores.map((valor) => {
    acumulado += valor;
    let livre = valor;
    return partes.map((p, i) => {
      const v = Math.min(livre, Math.ceil((p.valor * acumulado) / total) - dado[i]);
      dado[i] += v;
      livre -= v;
      return { nome: p.nome, valor: v };
    }).filter((p) => p.valor > 0);
  });
}

/** Partes de um fixo em um mês. Se o valor mudou, elas mudam na mesma proporção. */
export function partesDoFixo(f, valor) {
  if (!f.partes?.length || !valor) return [];
  const base = f.partesBase || valor;
  let livre = valor;
  return f.partes.map((p) => {
    const v = Math.min(livre, Math.round((p.valor * valor) / base));
    livre -= v;
    return { nome: p.nome, valor: v };
  }).filter((p) => p.valor > 0);
}

const ordemDivida = (a, b) => (a.l.faturaMes || a.l.mes).localeCompare(b.l.faturaMes || b.l.mes) || a.l.data.localeCompare(b.l.data);

/**
 * Quanto cada pessoa deve. O que ela já pagou abate primeiro o mais antigo.
 * futura(l) diz se a parcela ainda vai cair em uma fatura que nem abriu.
 */
export function dividas(lancamentos, futura = () => false) {
  const pessoas = new Map();
  const pessoa = (nome) => {
    const k = chaveNome(nome);
    if (!pessoas.has(k)) pessoas.set(k, { chave: k, nome: nome.trim(), itens: [], recebimentos: [], recebido: 0 });
    return pessoas.get(k);
  };
  for (const l of lancamentos) {
    if (l.recebidoDe) {
      const p = pessoa(l.recebidoDe);
      p.recebimentos.push(l);
      p.recebido += l.valor;
    } else for (const x of l.partes || []) pessoa(x.nome).itens.push({ l, valor: x.valor });
  }
  for (const p of pessoas.values()) {
    p.itens.sort(ordemDivida);
    let resto = p.recebido;
    Object.assign(p, { agora: 0, depois: 0 });
    for (const i of p.itens) {
      const pago = Math.min(resto, i.valor);
      resto -= pago;
      i.falta = i.valor - pago;
      i.futura = futura(i.l);
      p[i.futura ? 'depois' : 'agora'] += i.falta;
    }
    p.credito = resto;
  }
  return [...pessoas.values()].sort((a, b) => b.agora - a.agora || b.depois - a.depois || a.nome.localeCompare(b.nome, 'pt-BR'));
}
