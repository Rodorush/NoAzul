# Ciclo 6: investimentos

Registro de execução. Quadro: https://trello.com/b/ph6OFop5, etiqueta `C6 Investimentos`. Cartão do ciclo: https://trello.com/c/PNuKtZ3V

## Resultado

| Início | Fim | Cartões | Pontos | Horas do usuário | Horas por ponto |
|---|---|---|---|---|---|
| 02/01/2027 | 02/01/2027 | 2/2 | 3/3 | 2 | 0,67 |

O ciclo começou e terminou no mesmo dia, então não há pontos por semana. Ele correu junto com o C7, do uso diário.

## Critério de fechamento

| Critério | Resultado |
|---|---|
| Aporte e resgate registrados como transferência: saída e entrada do fluxo de caixa | Atendido, pelos casos de `casos/patrimonio.json` |
| O saldo de cada conta compõe o patrimônio, e só o das marcadas com Fluxo de caixa compõe o fluxo | Atendido, pelos mesmos casos, no app e na página |
| Tela de patrimônio: todas as contas, por tipo | Atendido, na v0.13.0 |

## Cartões

| Cartão | Quem | Pts | Horas | Concluído em |
|---|---|---|---|---|
| [Tela de patrimônio: caixa + investimento](https://trello.com/c/EFv0SMuV) | Claude | 2 | 1 | 02/01 15:47 |
| [Conta de investimento com aporte e resgate como transferência](https://trello.com/c/DWA3rZ64) | Claude | 1 | 1 | 02/01 15:47 |

Horários no fuso de Brasília (UTC−3).

## Mudança de pontos

O ciclo abriu com 5 pontos e fechou com 3. O aporte e o resgate foram de 3 para 1: a transferência, a subconta, a recorrência de transferência e a conferência da conta fora do fluxo já tinham vindo em cartões do C7. Faltava só provar que eles mudam o fluxo de caixa e não o patrimônio.

## Escolhas

- A fatura do cartão e o cheque especial não abatem o patrimônio, que é a soma das contas.
- A conta sem conferência fica fora da soma, com aviso, em vez de contar como zero.
- A tela mostra só o saldo de hoje. Um gráfico mês a mês pede mais conferências do que as contas têm.

## Revisão antes do PR

Nenhum defeito na regra nem na tela do patrimônio. Os defeitos achados eram da correção do [previsto já pago](https://trello.com/c/1O74TQvD), cartão do C7 que foi no mesmo PR, o [#39](https://github.com/Rodorush/NoAzul/pull/39), e foram corrigidos nele.

Ficou para depois o [Desfazer do Apagar sem rede](https://trello.com/c/hwzxRhyg), que já existia antes do ciclo.

## Como ler estes números

- As horas são só as do usuário, informadas por ele. O tempo do Claude não é medido.
- As horas por ponto são as maiores de todos os ciclos porque os pontos são poucos, e os do aporte já tinham sido entregues antes. Não servem para prever outro cartão.
