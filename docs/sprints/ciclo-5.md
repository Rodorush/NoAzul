# Ciclo 5: web

Registro de execução. Quadro: https://trello.com/b/ph6OFop5, etiqueta `C5 Web`. Cartão do ciclo: https://trello.com/c/SqzGBdIc

## Resultado

| Início | Fim | Cartões | Pontos | Horas do usuário | Horas por ponto |
|---|---|---|---|---|---|
| 27/12/2026 | 28/12/2026 | 10/10 | 37/37 | 5 | 0,14 |

O ciclo durou menos de um dia corrido, da manhã de 27/12 à de 28/12, então não há pontos por semana.

| Semana | Cartões | Pontos | Horas |
|---|---|---|---|
| 2026-S52 | 8 | 29 | 4 |
| 2026-S53 | 2 | 8 | 1 |

## Critério de fechamento

| Critério | Resultado |
|---|---|
| Login e fluxo de caixa no web | Atendido |
| Lançamento manual e caixa de entrada no web | Atendido |
| Deploy no Firebase Hosting | Atendido, em https://no-azul-rodorush.web.app |
| O app e o web mostram os mesmos saldos, pelos mesmos casos de teste | Atendido, pelos casos de `casos/` |
| Conferência dos saldos no web | Atendido |
| Cadastros e recorrências no web | Atendido |
| Relatórios por categoria e por mês | Atendido |
| Os dois membros da casa entram pela versão web | Saiu do ciclo em 28/12: o projeto fecha só com o uso do usuário |

## Cartões

| Cartão | Quem | Pts | Horas | Concluído em |
|---|---|---|---|---|
| [Esqueleto web React + Vite com login](https://trello.com/c/AxBDSv3E) | Claude | 3 | 0,5 | 27/12 12:47 |
| [Regras do saldo em TypeScript, conferidas com as do app](https://trello.com/c/DSxabwWq) | Claude | 5 | 0,5 | 27/12 13:21 |
| [Fluxo de caixa no web](https://trello.com/c/jE57IEhA) | Claude | 5 | 0,5 | 27/12 14:32 |
| [Lançamento manual no web](https://trello.com/c/pi36Y8at) | Claude | 5 | 0,5 | 27/12 16:49 |
| [Caixa de entrada no web](https://trello.com/c/H0HGDOdD) | Claude | 2 | 0,5 | 27/12 17:30 |
| [Conferência dos saldos no web](https://trello.com/c/reTXDnJz) | Claude | 3 | 0,5 | 27/12 17:58 |
| [Categoria sugerida e lugares já usados no web](https://trello.com/c/Y8CjP7ef) | Claude | 3 | 0,5 | 27/12 19:31 |
| [Cadastros no web](https://trello.com/c/5OnY2F3j) | Claude | 3 | 0,5 | 27/12 20:57 |
| [Recorrências no web](https://trello.com/c/IpJnIv2t) | Claude | 3 | 0,5 | 28/12 09:11 |
| [Relatórios por categoria e por mês](https://trello.com/c/uCMZEBI7) | Claude | 5 | 0,5 | 28/12 10:34 |

Horários no fuso de Brasília (UTC−3).

## Mudança de escopo e de pontos

O ciclo abriu com 11 cartões e 36 pontos e fechou com 10 e 37.

- Os relatórios foram de 3 para 5 pontos: a categoria também abre os lançamentos e as compras dela, para categorizar dali.
- A [entrada do outro membro](https://trello.com/c/ZTIy05Lr), de 1 ponto, foi para `Ideias`. Com ela saiu a dúvida sobre o cadastro de contas novas, que ficou fechado no Authentication.

## Revisão antes do PR

Um defeito corrigido na página: o aviso de estorno que chegava com o formulário da compra aberto se perdia ao salvar só a categoria. Dois testes do navegador que falhavam com a máquina lenta, o do prazo das sugestões e o das duas páginas gerando juntas, também foram corrigidos.

Ficaram para depois:

- o mesmo defeito no app, em https://trello.com/c/vyeNUYGo;
- a fatura importada da planilha, que o relatório somaria junto com as compras do push do mesmo período, anotada em https://trello.com/c/z4QS3QPd.

## Como ler estes números

- As horas são só as do usuário, informadas por ele. O tempo do Claude não é medido, então as horas por ponto ficam baixas.
- As 5 horas são as dos dez cartões. A revisão e o fechamento levaram mais 0,5 h, registrada no cartão do ciclo, que fica fora das métricas.
- O tempo de ciclo da maioria dos cartões foi de 21 minutos a 2 horas, porque cada um foi feito de uma vez. O das recorrências passou de 12 horas, com a noite no meio. Não serve para prever cartão que dependa de espera.
