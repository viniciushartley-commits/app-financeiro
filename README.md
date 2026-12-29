# Financeiro

App web (PWA) de controle financeiro para um casal usar ao mesmo tempo, cada um no seu Android. Casa e Loja ficam separadas.

Endereço: https://viniciushartley-commits.github.io/app-financeiro/

## Como usar

1. Abra o endereço no Chrome do Android e entre com o e-mail e a senha já criados no Firebase.
2. Diga como quer ser chamado. O nome aparece nos lançamentos que você criar.
3. No menu do Chrome, toque em **Adicionar à tela inicial** (ou em **Ajustes > Instalar na tela inicial**, quando o botão aparecer).
4. Crie as contas com o saldo de hoje, depois os cartões e os fixos.

| Onde | O que faz |
| --- | --- |
| **+** | Receita, despesa ou transferência. O app lembra a última conta usada e põe as categorias mais usadas na frente. |
| Casa, Loja, Tudo | Troca o espaço mostrado em todas as telas. |
| Início | Saldos, o que vence em 7 dias, faturas, previsão do mês e gastos por categoria. |
| Lançamentos | Lista por mês, busca e filtros. Toque em um item para ver quem criou, editar ou excluir. |
| Cartões | Limite e faturas. Toque na fatura para ver as compras e pagar. |
| Todos os cartões | Toque em "Total das faturas" (aba Cartões) ou na soma das "Faturas atuais" (Início). Mostra o total por mês de vencimento e os próximos 12 meses. |
| Débitos de outras pessoas | Em Cartões e no Início. Quem deve, o que já está na fatura, o que cai nas próximas e o botão Recebi. |
| Fixos | Contas do mês, pagar, mudar valor, dispensar, encerrar e simular cortes. |
| Olho (ao lado do valor principal; no topo quando a tela não tem um) | Oculta ou mostra os valores em todas as telas. Vale só para aquele aparelho e continua como ficou ao reabrir o app. Nos formulários em que se digita um valor, ele aparece. |
| Ajustes (ícone no topo) | Contas, categorias, backup, CSV, recalcular saldos, versão e sair. |

Nos campos de valor, digite só os números: `2590` vira R$ 25,90.

**Sem internet** dá para ver os dados e lançar, editar e excluir. O topo mostra "Sem internet · a enviar" até tudo sincronizar. Pagar fatura ou fixo, ajustar saldo, excluir compra parcelada, exportar, importar e recalcular exigem internet.

**Backup:** exporte o JSON de vez em quando e guarde fora do celular. O plano grátis do Firebase não faz backup sozinho.

## Decisões tomadas

**Dinheiro e datas**
- Valores em centavos inteiros. Na divisão em parcelas, os centavos que sobram vão para as primeiras.
- Datas são textos `AAAA-MM-DD` no fuso de São Paulo. Dias 29, 30 e 31 viram o último dia nos meses curtos.
- Lançamentos não aceitam data futura. Para algo que ainda vai vencer, use um fixo, mesmo que seja de uma parcela só.

**Cartões**
- O mês da fatura é o mês do **vencimento**. Compra no dia do fechamento ou depois vai para a seguinte. Dá para trocar a fatura na hora de lançar, porque o banco às vezes muda o fechamento.
- Uma compra conta como despesa no mês da compra, e cada parcela no seu mês. O pagamento da fatura só tira dinheiro da conta.
- O limite é opcional. Em branco, o app não mostra limite, medidor nem disponível.
- O limite disponível desconta todas as parcelas futuras ainda não pagas.
- "Total das faturas" usa o mês da próxima fatura a vencer que ainda tem algo a pagar, e soma os cartões ativos do espaço escolhido.
- Fatura atrasada de mês anterior entra no total a pagar até ser paga, com destaque. O total de cada mês na lista de 12 meses é só daquele mês, para não repetir a atrasada.
- Fixo de cartão que ainda não entrou na fatura aparece só em "Previsto", fora dos totais. Crédito em um cartão não abate a fatura de outro.
- A soma das "Faturas atuais" no Início é a das faturas listadas ali: a aberta e as que ainda faltam pagar de cada cartão. Por isso pode juntar dois meses e ser maior que o "Total das faturas".
- Em pagamento parcial, o resto continua na mesma fatura. Juros e multa devem ser lançados como despesa.
- "Só as parcelas futuras" exclui as que caem depois da fatura aberta hoje.
- Crédito por estorno ou exclusão em fatura já paga aparece como "Crédito na fatura" e não passa sozinho para a próxima.

**Fixos**
- O fixo pago conta no mês em que foi pago de verdade.
- Fixo no cartão entra na fatura quando a data chega e um dos aparelhos abre o app com internet. Antes disso, aparece como previsto. Se os dois abrirem juntos, entra uma vez só.
- Excluir o pagamento de um fixo devolve o fixo para pendente. No cartão, o mês fica dispensado, senão ele entraria de novo.
- O simulador soma receitas e gastos fixos. Os outros gastos do mês podem ser digitados na tela. Nada é gravado.

**Parte de outras pessoas**
- Ligue "Tem parte de outra pessoa" na despesa ou no fixo. Dá para dividir por igual (contando você) ou digitar o valor de cada um.
- A fatura e o saldo usam o valor cheio. Despesas, gráficos e fixos contam só a sua parte.
- "Recebi" põe o dinheiro na conta sem virar receita e abate primeiro o mais antigo. É um ajuste de saldo com o campo `recebidoDe`.
- Se o valor do fixo mudar, as partes mudam na mesma proporção. Mudar as partes de um fixo vale para os próximos lançamentos, não para os que já entraram na fatura.
- O que os outros devem não entra na "Sobra prevista".

**Previsão do mês:** saldo de hoje, mais fixos a receber, menos fixos a pagar, menos faturas que vencem até o fim do mês. Inclui atrasados.

**Espaços**
- O espaço do lançamento é o que você escolhe na hora de lançar, ou o do fixo. Nunca é o da conta. Qualquer conta ativa serve para lançamentos, fixos e pagamentos dos dois espaços.
- O espaço da conta só decide em qual saldo ela aparece. Se a mesma conta serve para os dois, abra a conta, toque em Editar e escolha **Casa e Loja**. O saldo dela aparece inteiro na Casa e na Loja, com aviso, e conta uma vez só em Tudo.
- Na previsão de um espaço, o saldo da conta compartilhada entra inteiro, mas só entram os fixos e as faturas daquele espaço. A previsão completa é a de Tudo.
- Cartões e categorias continuam sendo de um espaço só. Compra no cartão usa o espaço do cartão, e o pagamento da fatura também.
- Transferência e ajuste de saldo não são receita nem despesa e não têm espaço para escolher: aparecem nos espaços das contas envolvidas.

**Dois aparelhos ao mesmo tempo**
- Saldos e totais de fatura mudam com `increment` no mesmo lote do lançamento.
- Pagamentos usam transação e identificador fixo, então o segundo aparelho recebe um aviso em vez de pagar de novo.
- "Recalcular saldos" só grava se nada mudou desde a leitura.

**Economia do plano grátis:** o app escuta o mês atual e até dois meses visitados. Contas, cartões, categorias, fixos e totais de fatura são escutados inteiros porque são poucos. Busca de 12 meses, gráficos, backup, CSV e recálculo leem mais dados e só rodam quando você pede.

**Categorias, contas e cartões** com uso são arquivados, não apagados. **Sair** apaga a cópia dos dados daquele aparelho.

## Limitações

- Se os dois editarem o mesmo lançamento **sem internet**, vale a última edição enviada e o saldo pode ficar errado. "Recalcular saldos" corrige.
- Não há notificações no celular: os vencimentos aparecem ao abrir o app.
- A importação não é feita de uma vez só. Se cair no meio, importe o mesmo arquivo de novo. O app baixa uma cópia dos dados antes.
- O app não muda as regras do Firestore. Elas precisam liberar leitura e escrita para os dois logins nas coleções `usuarios`, `contas`, `cartoes`, `categorias`, `faturas`, `fixos`, `lancamentos` e `config`.
- A chave do Firebase em `js/config.js` é pública por natureza. Quem protege os dados são o login e as regras.

## Desenvolvimento

O site é HTML, CSS e módulos ES, sem etapa de build no servidor. O SDK do Firebase fica em `vendor/firebase.js`.

```sh
npm install
npm run vendor      # refaz vendor/firebase.js depois de atualizar o Firebase
npm run versao      # OBRIGATÓRIO antes do commit se algo do site mudou
npm test            # regras de dinheiro, datas, faturas, fixos e backup
npm run test:e2e    # testes de tela com o Firebase Emulator (Java 25 e Playwright)
```

`npm run versao` atualiza a lista de arquivos e a versão em `sw.js`. Sem isso, os celulares não percebem a versão nova.

Em `localhost`, o app **sempre** usa o Firebase Emulator com um projeto de demonstração. Nenhum teste acessa o projeto real. Os nomes e valores dos testes são fictícios, e `tests/firestore.rules` vale só para o emulador.

| Pasta | Conteúdo |
| --- | --- |
| `js/dominio/` | Regras puras, sem tela nem rede |
| `js/dados.js`, `js/backup.js` | Todas as gravações |
| `js/estado.js` | Dados em memória e escuta em tempo real |
| `js/telas/`, `js/ui/` | Telas e componentes |
| `tests/` | Testes de unidade e de tela |
