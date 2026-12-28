// Datas de calendário são textos "AAAA-MM-DD" e meses são "AAAA-MM".
// As contas são feitas com números inteiros, sem objeto Date, para não haver
// erro de um dia por causa de UTC ou horário de verão.

export const FUSO = 'America/Sao_Paulo';

const partesHoje = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit',
});

/** Dia atual em São Paulo. */
export function hoje(agora = new Date()) {
  const p = Object.fromEntries(partesHoje.formatToParts(agora).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

const dois = (n) => String(n).padStart(2, '0');

export const mesDe = (data) => data.slice(0, 7);
export const diaDe = (data) => Number(data.slice(8, 10));

export function diasNoMes(mes) {
  const [a, m] = mes.split('-').map(Number);
  if (m === 2) return (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0 ? 29 : 28;
  return [4, 6, 9, 11].includes(m) ? 30 : 31;
}

export function somarMeses(mes, n) {
  const [a, m] = mes.split('-').map(Number);
  const total = a * 12 + (m - 1) + n;
  return `${String(Math.floor(total / 12)).padStart(4, '0')}-${dois((total % 12) + 1)}`;
}

/** Quantos meses de `de` até `ate` (negativo se `ate` for antes). */
export function diferencaMeses(de, ate) {
  const [a1, m1] = de.split('-').map(Number);
  const [a2, m2] = ate.split('-').map(Number);
  return (a2 - a1) * 12 + (m2 - m1);
}

/** Dia pedido dentro do mês; 29, 30 e 31 viram o último dia nos meses curtos. */
export function dataNoMes(mes, dia) {
  return `${mes}-${dois(Math.min(dia, diasNoMes(mes)))}`;
}

/** Mesma data n meses depois, mantendo o dia original quando ele existir. */
export function somarMesesNaData(data, n) {
  return dataNoMes(somarMeses(mesDe(data), n), diaDe(data));
}

// Número do dia no calendário gregoriano (só para somar e comparar dias).
function numeroDoDia(data) {
  const [a, m, d] = data.split('-').map(Number);
  return Math.round(Date.UTC(a, m - 1, d) / 86400000);
}

export function somarDias(data, n) {
  return new Date((numeroDoDia(data) + n) * 86400000).toISOString().slice(0, 10);
}

/** Dias de `de` até `ate`. */
export const diferencaDias = (de, ate) => numeroDoDia(ate) - numeroDoDia(de);

export function dataValida(texto) {
  if (typeof texto !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const m = Number(texto.slice(5, 7));
  const d = diaDe(texto);
  return m >= 1 && m <= 12 && d >= 1 && d <= diasNoMes(mesDe(texto));
}

export const mesValido = (t) => typeof t === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(t);

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho',
  'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

export function nomeMes(mes) {
  const [a, m] = mes.split('-').map(Number);
  return `${MESES[m - 1]} de ${a}`;
}
export function mesCurto(mes) {
  const [a, m] = mes.split('-').map(Number);
  return `${MESES[m - 1].slice(0, 3)}/${String(a).slice(2)}`;
}
export function dataCurta(data) {
  return `${data.slice(8, 10)}/${data.slice(5, 7)}`;
}
export function dataCompleta(data) {
  return `${data.slice(8, 10)}/${data.slice(5, 7)}/${data.slice(0, 4)}`;
}
export function dataFalada(data, ref) {
  const d = diferencaDias(ref, data);
  if (d === 0) return 'Hoje';
  if (d === -1) return 'Ontem';
  if (d === 1) return 'Amanhã';
  const semana = SEMANA[(((numeroDoDia(data) + 4) % 7) + 7) % 7];
  return `${semana[0].toUpperCase()}${semana.slice(1)}, ${dataCurta(data)}`;
}
/** Data e hora de um instante, no fuso de São Paulo. */
export function instante(date) {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: FUSO, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(date).replace(',', ' às');
}
