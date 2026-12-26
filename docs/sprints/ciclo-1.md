# Ciclo 1: coletor de notificações

Registro de execução. Quadro: https://trello.com/b/ph6OFop5, etiqueta `C1 Coletor`. Cartão do ciclo: https://trello.com/c/mL7tli91

## Resultado

| Início | Fim | Cartões | Pontos | Horas do usuário | Horas por ponto |
|---|---|---|---|---|---|
| 12/12/2026 | 14/12/2026 | 10/10 | 21/21 | 7,5 | 0,36 |

O início e o fim são os dos cartões. O ciclo ficou aberto até 26/12/2026, à espera das amostras dos bancos. Pontos por semana: 57,5, medidos só nos dias de trabalho.

| Semana | Cartões | Pontos | Horas |
|---|---|---|---|
| 2026-S50 | 7 | 16 | 5 |
| 2026-S51 | 3 | 5 | 2,5 |

## Critério de fechamento

| Critério | Resultado |
|---|---|
| Coletor instalado nos dois celulares, com acesso a notificações | Atendido no celular do usuário, que coleta desde 13/12. O segundo celular saiu do ciclo em 13/12 e não tem previsão |
| 1 a 2 semanas de amostras de cada banco do casal | Atendido: 210 capturas reais, de 13/12 a 26/12 |
| Pacotes reais dos apps confirmados na allowlist | Atendido nos 6 apps que avisaram. Os outros 6 não mandaram aviso no período e seguem como suposição no [`docs/estado.md`](../estado.md) |
| Histórico da planilha importado e conferido por amostragem | Atendido na leitura e na conferência. A gravação na casa foi para o C2 |
| Regras do Firestore testadas no emulador | Atendido |

### Amostras por app

Medido em 26/12/2026, sem as 3 capturas do teste pelo adb.

| App | Capturas | Período | Dias com aviso |
|---|---|---|---|
| Mercado Pago | 53 | 13/12 a 25/12 | 13 |
| Nubank | 45 | 13/12 a 24/12 | 12 |
| Inter | 36 | 14/12 a 26/12 | 13 |
| Carteira do Google | 31 | 16/12 a 24/12 | 9 |
| XP | 23 | 15/12 a 25/12 | 9 |
| Bradesco | 22 | 17/12 a 25/12 | 8 |

## Cartões

| Cartão | Quem | Pts | Horas | Concluído em |
|---|---|---|---|---|
| [Criar o projeto Firebase, ativar o Blaze e criar alerta de orçamento](https://trello.com/c/3xM3v67m) | Rodolfo | 1 | 0,75 | 12/12 09:22 |
| [Esqueleto Android com login Google](https://trello.com/c/tjhCYD34) | Claude | 3 | 0,75 | 12/12 09:22 |
| [Regras do Firestore para a casa, com testes no emulador](https://trello.com/c/htHtTM4K) | Claude | 3 | 1 | 12/12 19:54 |
| [Coletor: NotificationListenerService com allowlist gravando em captures](https://trello.com/c/yOs5ktFX) | Claude | 5 | 0,5 | 13/12 09:27 |
| [Script admin que cria a casa do casal](https://trello.com/c/f1FVpPn6) | Claude | 2 | 0,5 | 13/12 09:27 |
| [README no padrão do ChartPatternTracker: slogan, selos e sumário](https://trello.com/c/PhU6kQGK) | Claude | 1 | 0,5 | 13/12 09:51 |
| [Dica de configurações restritas só no Android 13 ou mais novo](https://trello.com/c/0GaxPilW) | Claude | 1 | 1 | 13/12 16:38 |
| [Instalar no celular do usuário, liberar permissões e ativar o push dos bancos](https://trello.com/c/91C9bqPQ) | Rodolfo | 1 | 0,5 | 14/12 18:57 |
| [Importar o histórico da planilha .xlsx](https://trello.com/c/NY2WmmqA) | Claude | 3 | 1 | 14/12 20:15 |
| [Gravar o canal da notificação na captura](https://trello.com/c/G0s8C6FV) | Claude | 1 | 1 | 14/12 22:15 |

Horários no fuso de Brasília (UTC−3).

## Mudança de escopo

O ciclo abriu com 6 cartões e 16 pontos e fechou com 10 e 21. Entraram o script da casa, o cabeçalho do README, a dica de configurações restritas e o canal da notificação. Nenhuma estimativa de pontos mudou.

## Como ler estes números

- As horas são só as do usuário, informadas por ele. O tempo do Claude não é medido, então as horas por ponto ficam baixas.
- Os pontos por semana saem de menos de 3 dias corridos de trabalho. A projeção semanal infla o número, e ele não serve para prever outro ciclo.
