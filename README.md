# No Azul

Fluxo de caixa doméstico para um casal, no Android e no navegador. Responde em que dia o dinheiro fica no azul ou no vermelho, com lançamento automático a partir das notificações dos apps de banco e da Carteira do Google.

> Em desenvolvimento. Ainda não há código: o estado está em [`docs/estado.md`](docs/estado.md).

## A ideia

O app nasce de uma planilha de fluxo de caixa diário que funciona há anos, e mantém o raciocínio dela:

- **Partir do saldo real conferido.** O saldo de cada dia é o saldo atual mais o que ainda está **previsto** até aquela data. O que já foi **realizado** está no saldo do banco.
- **Cartão é uma linha de fatura.** As compras alimentam a fatura prevista sozinhas, e o fluxo de caixa trabalha com a fatura.
- **Caixa paga as despesas; investimento é patrimônio.** Conta corrente e carteira entram no fluxo de caixa. Conta de investimento entra só no patrimônio, e o dinheiro passa de uma para a outra por transferência (aporte e resgate).

Apps de finanças costumam exigir que tudo seja lançado à mão. Aqui, o objetivo é o contrário:

- a compra chega pelo push do banco;
- o previsto do mês seguinte nasce das recorrências;
- a categoria vem sugerida e nunca é obrigatória.

## Arquitetura

| Parte | Pasta | Tecnologia |
|---|---|---|
| App Android | `app/` | Kotlin, Jetpack Compose, Material 3, Koin, Firestore com cache offline, Firebase Auth |
| Backend | `functions/` | Cloud Functions em TypeScript |
| Web | `hosting/` | React, Vite e TypeScript, estático no Firebase Hosting |

- **Captura.** Um `NotificationListenerService` no Android lê só as notificações dos apps de banco liberados e grava o texto bruto no Firestore. A interpretação acontece numa Cloud Function. Quando um banco muda o texto do aviso, a correção é um deploy, sem reinstalar o app.
- **Compartilhamento.** Os dados ficam numa "casa" no Firestore, e só os membros dela leem e escrevem.
- **Open Finance.** Numa etapa posterior, o Meu Pluggy confere e completa o que o push captou.

A captura de notificações existe só no Android: o iOS não deixa um app ler notificações de outros apps.

## Licença

[Apache License 2.0](LICENSE). Nome e marca ficam fora da licença: ver [`NOTICE`](NOTICE).
