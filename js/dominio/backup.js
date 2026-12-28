// Conferência do arquivo de backup e geração do CSV. Sem acesso à rede.
import { dataCompleta, dataValida, mesCurto, mesValido } from './datas.js';
import { decimal } from './dinheiro.js';
import { idFatura } from './faturas.js';
import { contagem, recalcular } from './lancamentos.js';
import { somaPartes } from './partes.js';

export const COLECOES_BACKUP = ['usuarios', 'contas', 'cartoes', 'categorias', 'fixos', 'faturas', 'lancamentos', 'config'];

const texto = (v) => typeof v === 'string' && v.length <= 500;
const nome = (v) => texto(v) && v.trim() !== '';
const inteiro = Number.isSafeInteger;
const naoNegativo = (v) => inteiro(v) && v >= 0;
const positivo = (v) => inteiro(v) && v > 0;
const dia = (v) => inteiro(v) && v >= 1 && v <= 31;
const espaco = (v) => v === 'casa' || v === 'loja';
const semLimite = (v) => v === null || v === undefined || v === '' || v === 0;
const logico = (v) => typeof v === 'boolean';
const um = (...lista) => (v) => lista.includes(v);
const ou = (fn) => (v) => v === null || v === undefined || fn(v);
const partes = (v) => Array.isArray(v) && v.every((p) => p && nome(p.nome) && positivo(p.valor));
const idValido = (id) => id !== '' && id.length < 500 && !id.includes('/') && id !== '.' && id !== '..' && !/^__.*__$/.test(id);

const REGRAS = {
  usuarios: { nome },
  contas: { nome, tipo: um('corrente', 'poupanca', 'dinheiro', 'digital'), cor: texto, espaco: um('casa', 'loja', 'ambos'), saldoInicial: inteiro, saldo: inteiro, arquivada: logico },
  cartoes: { nome, cor: texto, espaco, limite: (v) => semLimite(v) || positivo(v), fechamento: dia, vencimento: dia, arquivada: logico },
  categorias: { nome, icone: texto, espaco, tipo: um('receita', 'despesa'), arquivada: logico },
  fixos: { nome, espaco, tipo: um('receita', 'despesa'), dia, inicio: mesValido, fim: ou(mesValido), classe: ou(um('essencial', 'cortavel')), categoriaId: texto, contaId: ou(texto), cartaoId: ou(texto), cartaoDesde: ou(mesValido), parcelas: ou(positivo), partes: ou(partes), partesBase: ou(positivo) },
  faturas: { cartaoId: texto, mes: mesValido, total: inteiro, pago: inteiro },
  lancamentos: { tipo: um('receita', 'despesa', 'estorno', 'transferencia', 'pagamento', 'ajuste'), valor: inteiro, data: dataValida, mes: mesValido, espaco, espacoDestino: ou(espaco), obs: ou(texto), categoriaId: ou(texto), contaId: ou(texto), contaDestinoId: ou(texto), cartaoId: ou(texto), faturaMes: ou(mesValido), fixoId: ou(texto), fixoMes: ou(mesValido), parcela: ou(positivo), parcelas: ou(positivo), parcelaInicial: ou(positivo), grupoId: ou(texto), partes: ou(partes), recebidoDe: ou(nome), deOutros: ou(logico) },
  config: {},
};

const objeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
class Invalido extends Error {}
const exigir = (ok, onde) => { if (!ok) throw new Invalido(`Arquivo recusado: ${onde}. Nada foi alterado.`); };

/** Confere tudo antes de qualquer gravação e devolve as coleções com saldos refeitos. */
export function conferirBackup(dados) {
  exigir(objeto(dados) && dados.app === 'financeiro' && dados.versao === 1 && objeto(dados.colecoes), 'não é um backup deste app');
  const c = {};
  for (const colecao of COLECOES_BACKUP) {
    const origem = dados.colecoes[colecao];
    exigir(objeto(origem), `falta a parte "${colecao}"`);
    c[colecao] = {};
    for (const [id, d] of Object.entries(origem)) {
      exigir(idValido(id) && objeto(d), `item inválido em "${colecao}"`);
      for (const [campo, regra] of Object.entries(REGRAS[colecao])) exigir(regra(d[campo]), `campo "${campo}" inválido em "${colecao}"`);
      c[colecao][id] = colecao === 'cartoes' && semLimite(d.limite) ? { ...d, limite: null } : d;
    }
  }
  const tem = (colecao, id) => typeof id === 'string' && Object.hasOwn(c[colecao], id);
  for (const l of Object.values(c.lancamentos)) {
    const daConta = !(l.tipo === 'estorno' || (l.tipo === 'despesa' && l.cartaoId));
    const doCartao = ['estorno', 'pagamento'].includes(l.tipo) || (l.tipo === 'despesa' && l.cartaoId);
    exigir(!daConta || tem('contas', l.contaId), 'há lançamento de uma conta que não está no arquivo');
    exigir(l.tipo !== 'transferencia' || tem('contas', l.contaDestinoId), 'há transferência para uma conta que não está no arquivo');
    exigir(!doCartao || (tem('cartoes', l.cartaoId) && l.faturaMes), 'há compra de um cartão que não está no arquivo');
    exigir(!doCartao || l.faturaId === idFatura(l.cartaoId, l.faturaMes), 'há compra ligada à fatura errada');
    exigir(l.tipo === 'ajuste' || l.valor > 0, 'há lançamento com valor inválido');
    exigir(!l.partes || (l.tipo === 'despesa' && somaPartes(l) <= l.valor), 'há despesa com partes maiores que o valor');
    exigir(l.mes === l.data.slice(0, 7), 'há lançamento com mês diferente da data');
  }
  for (const f of Object.values(c.fixos)) {
    exigir(Array.isArray(f.valores) && f.valores.length > 0 && f.valores.every((v) => objeto(v) && mesValido(v.desde) && naoNegativo(v.valor)), 'há fixo com valores inválidos');
    exigir(objeto(f.meses) && Object.entries(f.meses).every(([m, v]) => mesValido(m) && objeto(v) && ou(naoNegativo)(v.valor) && ou(texto)(v.lancId) && ou(logico)(v.pulado)), 'há fixo com meses inválidos');
    exigir(f.cartaoId ? tem('cartoes', f.cartaoId) : tem('contas', f.contaId), 'há fixo sem conta nem cartão');
  }
  // Saldos e faturas são refeitos a partir dos lançamentos, sem confiar nos totais do arquivo.
  const r = recalcular(Object.entries(c.contas).map(([id, x]) => ({ ...x, id })), Object.values(c.lancamentos));
  for (const [id, saldo] of Object.entries(r.saldos)) c.contas[id] = { ...c.contas[id], saldo };
  c.faturas = r.faturas;
  return c;
}

// Texto que começa com = + - @ poderia virar fórmula na planilha.
const celula = (v) => {
  const t = String(v ?? '');
  const seguro = /^[=+\-@\t\r]/.test(t) ? `'${t}` : t;
  return /[;"\n\r]/.test(seguro) ? `"${seguro.replaceAll('"', '""')}"` : seguro;
};

const TIPOS = { receita: 'Receita', despesa: 'Despesa', estorno: 'Estorno', transferencia: 'Transferência', pagamento: 'Pagamento de fatura', ajuste: 'Ajuste de saldo' };

/** CSV com ponto e vírgula e vírgula decimal, que é o que o Excel em português espera. */
export function gerarCsv(lancamentos, nomes) {
  const cab = ['Data', 'Tipo', 'Observação', 'Categoria', 'Espaço', 'Conta', 'Conta de destino', 'Cartão', 'Fatura', 'Parcela', 'Valor', 'Conta como receita', 'Conta como despesa', 'Criado por', 'Alterado por', 'De outras pessoas'];
  const linhas = [...lancamentos].sort((a, b) => a.data.localeCompare(b.data)).map((l) => {
    const c = contagem(l);
    return [
      ...[dataCompleta(l.data), l.recebidoDe ? 'Recebido de outra pessoa' : TIPOS[l.tipo], l.obs, nomes.categorias[l.categoriaId], l.tipo === 'ajuste' && l.espacoDestino ? 'Casa e Loja' : l.espaco === 'loja' ? 'Loja' : 'Casa', nomes.contas[l.contaId], nomes.contas[l.contaDestinoId],
        nomes.cartoes[l.cartaoId], l.faturaMes ? mesCurto(l.faturaMes) : '', l.parcelas > 1 ? `${l.parcela} de ${l.parcelas}` : ''].map(celula),
      decimal(l.valor), decimal(c.receita), decimal(c.despesa), celula(nomes.usuarios[l.criadoPor]), celula(nomes.usuarios[l.alteradoPor]),
      celula(l.recebidoDe || (l.partes || []).map((p) => `${p.nome}: ${decimal(p.valor)}`).join(', ')),
    ].join(';');
  });
  return `\uFEFF${[cab.join(';'), ...linhas].join('\r\n')}\r\n`;
}
