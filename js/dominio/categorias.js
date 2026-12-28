// Categorias criadas no primeiro acesso. Depois podem ser editadas no app.
const CASA = {
  despesa: [['Mercado', '🛒'], ['Restaurante', '🍽️'], ['Transporte', '🚗'], ['Moradia', '🏠'], ['Contas da casa', '💡'],
    ['Saúde', '💊'], ['Lazer', '🎬'], ['Assinaturas', '📺'], ['Roupas', '👕'], ['Educação', '📚'], ['Pets', '🐾'], ['Presentes', '🎁'], ['Outros', '📦']],
  receita: [['Salário', '💼'], ['Renda extra', '💰'], ['Rendimentos', '📈'], ['Outras receitas', '➕']],
};
const LOJA = {
  despesa: [['Mercadorias', '📦'], ['Aluguel', '🏪'], ['Funcionários', '👥'], ['Contas da loja', '💡'], ['Embalagens', '🛍️'], ['Frete', '🚚'],
    ['Impostos', '🧾'], ['Taxas de cartão', '💳'], ['Marketing', '📣'], ['Manutenção', '🔧'], ['Sistemas', '💻'], ['Outros', '🗂️']],
  receita: [['Vendas', '💵'], ['Serviços', '🧰'], ['Outras receitas', '➕']],
};

export function categoriasIniciais() {
  const lista = [];
  for (const [espaco, grupos] of Object.entries({ casa: CASA, loja: LOJA })) {
    for (const [tipo, itens] of Object.entries(grupos)) {
      itens.forEach(([nome, icone], i) => lista.push({ id: `${espaco}_${tipo}_${i + 1}`, espaco, tipo, nome, icone }));
    }
  }
  return lista;
}
