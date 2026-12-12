# No Azul

Fluxo de caixa doméstico para um casal, no Android e no navegador. Responde em que dia o dinheiro fica no azul ou no vermelho, com lançamento automático a partir das notificações dos apps de banco e da Carteira do Google.

> Em desenvolvimento: por enquanto o app Android só faz login com Google. O estado está em [`docs/estado.md`](docs/estado.md).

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
| Regras do Firestore | `firestore.rules`, `firestore-tests/` | Regras de segurança, testadas no emulador com `@firebase/rules-unit-testing` |

- **Captura.** Um `NotificationListenerService` no Android lê só as notificações dos apps de banco liberados e grava o texto bruto no Firestore. A interpretação acontece numa Cloud Function. Quando um banco muda o texto do aviso, a correção é um deploy, sem reinstalar o app.
- **Compartilhamento.** Os dados ficam numa "casa" no Firestore, e só os membros dela leem e escrevem.
- **Open Finance.** Numa etapa posterior, o Meu Pluggy confere e completa o que o push captou.

A captura de notificações existe só no Android: o iOS não deixa um app ler notificações de outros apps.

## Como rodar

O app Android precisa de um projeto Firebase próprio, com o login Google ativo em Authentication e o Firestore criado.

1. Registrar no projeto um app Android com o pacote `br.com.rodorush.noazul` e o SHA-1 da chave que assina o build. Para o debug: `keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android`.
2. Baixar o `google-services.json` **depois** de ativar o login Google, para ele trazer o client OAuth web, e salvar em `app/`. O git ignora o arquivo.
3. Criar o `local.properties` na raiz com o `sdk.dir` do Android SDK. O git também o ignora.

Comandos:

- `./gradlew test`: testes unitários.
- `./gradlew installDebug`: instala no aparelho conectado.

O Gradle precisa de um JDK no `JAVA_HOME`, e o do Android Studio (pasta `jbr`) serve. Num clone em `/mnt/c` operado pelo WSL com o Android SDK do Windows, rode pelo Windows: `cmd.exe /c "gradlew.bat test < NUL"`. O `< NUL` impede que o daemon do Gradle prenda o terminal do WSL.

### Testes das regras do Firestore

Precisam da [Firebase CLI](https://firebase.google.com/docs/cli) e de Java 21 ou mais novo, que o emulador do Firestore exige. O emulador sobe com o projeto `demo-noazul`, que não toca no projeto real.

```bash
cd firestore-tests
npm ci
npm test
```

## Licença

[Apache License 2.0](LICENSE). Nome e marca ficam fora da licença: ver [`NOTICE`](NOTICE).
