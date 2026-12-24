# Ciclo 2: MVP Android

Registro de execução. Quadro: https://trello.com/b/ph6OFop5, etiqueta `C2 MVP`. Cartão do ciclo: https://trello.com/c/9onJmSp1

## Resultado

| Início | Fim | Cartões | Pontos | Horas do usuário | Horas por ponto |
|---|---|---|---|---|---|
| 15/12/2026 | 22/12/2026 | 19/19 | 72/72 | 12,5 | 0,17 |

Pontos por semana: 72,2. A revisão e o fechamento levaram mais 0,5 h do usuário, fora da tabela porque não são de nenhum cartão com pontos.

| Semana | Cartões | Pontos | Horas |
|---|---|---|---|
| 2026-S51 | 13 | 51 | 9,5 |
| 2026-S52 | 6 | 21 | 3 |

## Critério de fechamento

| Critério | Resultado |
|---|---|
| Fluxo de caixa no total e por conta, com o previsto, as faturas e as transferências | Atendido |
| Saldo projetado soma só as contas marcadas com "Fluxo de caixa", e a desmarcada não paga despesa | Atendido |
| Um mês real no app, com o saldo de cada conta batendo com o banco | Saiu do ciclo em 21/12: a conferência começa com o uso diário |
| Compra pela Carteira do Google na fatura certa e sem duplicar | Atendido. A parte de aparecer no outro celular saiu em 22/12: o segundo celular não tem previsão |

## Cartões

| Cartão | Quem | Pts | Horas | Concluído em |
|---|---|---|---|---|
| [Cadastrar contas, cartões e categorias](https://trello.com/c/QtqtSQxk) | Claude | 5 | 1 | 15/12 18:31 |
| [Lançamento previsto e realizado](https://trello.com/c/0LqfX03Y) | Claude | 5 | 1 | 17/12 12:51 |
| [Motor de saldo projetado com o teste de aceitação de dezembro](https://trello.com/c/TUq4cp5P) | Claude | 3 | 0,5 | 17/12 17:31 |
| [Âncora de saldo e conferência pela diferença](https://trello.com/c/hf8qVU26) | Claude | 3 | 1 | 17/12 20:18 |
| [Marca Fluxo de caixa na conta](https://trello.com/c/7fWJqI1b) | Claude | 3 | 1 | 17/12 21:12 |
| [Conferência conta a conta](https://trello.com/c/sPc1iFpM) | Claude | 3 | 1 | 18/12 10:00 |
| [Tela de fluxo de caixa](https://trello.com/c/5cir8v9M) | Claude | 5 | 0,5 | 18/12 16:37 |
| [Recorrências manuais geram o previsto](https://trello.com/c/xMBT0f2x) | Claude | 5 | 1 | 18/12 17:55 |
| [Transferências entre contas próprias e entre caixa e investimento](https://trello.com/c/1vGqAA8U) | Claude | 3 | 0,5 | 18/12 18:40 |
| [Faturas derivadas das compras do ciclo do cartão](https://trello.com/c/7LKWLyLp) | Claude | 5 | 0,5 | 19/12 10:35 |
| [Banco nas contas e finais nos cartões](https://trello.com/c/C1mHNs26) | Claude | 2 | 0,5 | 20/12 16:35 |
| [Parsers por banco na Cloud Function](https://trello.com/c/D5zP5D5T) | Claude | 8 | 0,5 | 20/12 16:35 |
| [Formulário de cadastro perde o que foi digitado na volta ao app](https://trello.com/c/0inZKGyu) | Claude | 1 | 0,5 | 20/12 17:56 |
| [Caixa de entrada do que o parser não entendeu](https://trello.com/c/pcS2pBtd) | Claude | 5 | 0,5 | 21/12 17:23 |
| [Deduplicar o aviso da Carteira do Google com o do banco](https://trello.com/c/9PcmgQ6J) | Claude | 3 | 0,5 | 21/12 19:03 |
| [Parser do Pix recebido no Mercado Pago](https://trello.com/c/CSQvit3a) | Claude | 1 |  | 21/12 20:29 |
| [Pix entre contas próprias vira uma transferência](https://trello.com/c/gdJPyULW) | Claude | 5 | 1 | 21/12 20:29 |
| [Estorno risca a compra na fatura](https://trello.com/c/hNn7rlrE) | Claude | 5 | 0,5 | 22/12 09:45 |
| [README: seção Demonstração com capturas de tela](https://trello.com/c/XqeaTVt5) | Claude | 2 | 0,5 | 22/12 17:28 |

Horários no fuso de Brasília (UTC−3).

## Mudança de escopo e de pontos

O ciclo abriu com 14 cartões e 52 pontos e fechou com 19 e 72. O cartão de criar a casa e convidar pelo app foi para `Ideias`: o `casa.mjs` atende a casa do casal.

| Cartão | Pontos | Motivo |
|---|---|---|
| Cadastrar contas, cartões e categorias | 3 → 5 | As pessoas da casa entraram, com quatro coleções, regras e telas |
| Lançamento previsto e realizado | 3 → 5 | Entrou a gravação do histórico da planilha, sem duplicar |
| Parsers por banco na Cloud Function | 5 → 8 | Primeira Cloud Function do projeto, com filtro de propaganda e duplicata |
| Âncora de saldo e conferência pela diferença | 2 → 3 | Coleção nova, com regras e testes |
| Recorrências manuais geram o previsto | 3 → 5 | Calendário de dias úteis, tela própria e edição que chega ao previsto |
| Caixa de entrada do que o parser não entendeu | 3 → 5 | Regra com três caminhos, tela nova e formulário compartilhado |
| Pix entre contas próprias vira uma transferência | 3 → 5 | Nome completo da pessoa e conversão dos Pix já lançados |
| README: seção Demonstração com capturas de tela | 1 → 2 | Precisou de uma demonstração com dado inventado |

## Revisão antes do PR

Quatro defeitos corrigidos: o aviso perdido quando a leitura falhava, o pagamento do Mercado Pago tratado como propaganda pelo nome da loja, o saldo negativo num teclado sem a tecla "-" e a falta de aviso ao mudar os dias do cartão, que muda as faturas antigas. A solução completa do último ficou para https://trello.com/c/S7Xbalau.

## Como ler estes números

- As horas são só as do usuário, informadas por ele. O tempo do Claude não é medido, então as horas por ponto ficam baixas.
- O tempo de ciclo da maioria dos cartões é de menos de uma hora, porque cada um foi feito de uma vez. Não serve para prever cartão que dependa de espera.
