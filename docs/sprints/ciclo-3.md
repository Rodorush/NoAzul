# Ciclo 3: sugestões e projeção

Registro de execução. Quadro: https://trello.com/b/ph6OFop5, etiqueta `C3 Sugestões`. Cartão do ciclo: https://trello.com/c/M7WxnPkg

## Resultado

| Início | Fim | Cartões | Pontos | Horas do usuário | Horas por ponto |
|---|---|---|---|---|---|
| 26/12/2026 | 26/12/2026 | 5/5 | 13/13 | 2,5 | 0,19 |

Os cinco cartões começaram e terminaram no mesmo dia, então não há pontos por semana. A revisão e o fechamento são de 27/12/2026.

## Critério de fechamento

| Critério | Resultado |
|---|---|
| Alerta do menor saldo do período, com data | Atendido, conta a conta, até o fim do mês seguinte |
| Fatura aberta projetada até o fechamento | Atendido. A que ainda não abriu e vence até o fim do mês seguinte também entra |
| Recorrências detectadas viram previsto com um toque | Saiu do ciclo em 26/12: depende de meses de histórico |

## Cartões

| Cartão | Quem | Pts | Horas | Concluído em |
|---|---|---|---|---|
| [Conferir uma conta só](https://trello.com/c/6A68FkKC) | Claude | 3 | 0,5 | 26/12 20:47 |
| [Categoria aprendida por estabelecimento](https://trello.com/c/QQUX7DQm) | Claude | 3 | 0,5 | 26/12 21:32 |
| [Projetar a fatura aberta até o fechamento](https://trello.com/c/PNHmyTOA) | Claude | 3 | 0,5 | 26/12 22:13 |
| [Alerta do menor saldo do período](https://trello.com/c/fhDGWj4x) | Claude | 2 | 0,5 | 26/12 22:36 |
| [Autocompletar no lançamento manual](https://trello.com/c/AwXIPGJF) | Claude | 2 | 0,5 | 26/12 23:15 |

Horários no fuso de Brasília (UTC−3).

## Mudança de escopo

O usuário decidiu em 26/12 que o uso diário só começa com o MVP, e que o MVP é o C3, sem o que depende de histórico, mais o C5, a versão web. Entrou o cartão de conferir uma conta só. Saíram, para depois de alguns meses de uso, os de [detectar recorrências](https://trello.com/c/qpOA8ubQ) e de [médias e mediana](https://trello.com/c/o57r5IAb), com 8 pontos. Os pontos dos cinco cartões não mudaram.

## Revisão antes do PR

Quatro defeitos corrigidos:

- o toque num lugar sugerido apagava a conta e a categoria escolhidas à mão;
- uma compra antiga lançada à mão baixava a média da fatura projetada, e o saldo aparecia maior;
- o aviso dizia que a conta já estava no vermelho com o saldo no banco ainda positivo;
- a conferência de uma conta pedia para dar a conta a um lançamento que a de todas já tinha descontado.

Ficaram para depois:

- a janela da Carteira do Google, em https://trello.com/c/VueVBtzZ;
- os cuidados com a conferência depois do import da planilha, anotados em https://trello.com/c/z4QS3QPd.

## Como ler estes números

- As horas são só as do usuário, informadas por ele. O tempo do Claude não é medido, então as horas por ponto ficam baixas.
- O tempo de ciclo de cada cartão foi de 17 a 68 minutos, porque cada um foi feito de uma vez. Não serve para prever cartão que dependa de espera.
