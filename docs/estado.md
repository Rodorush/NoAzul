# Estado do projeto

Retrato de 12/12/2026. Andamento, pontos e horas ficam no [quadro do Trello](https://trello.com/b/ph6OFop5), que é privado.

## O que existe

- **Repositório:** público em https://github.com/Rodorush/NoAzul, sob Apache-2.0.
- **Firebase:** projeto `no-azul-rodorush` no plano Blaze, com alerta de orçamento.
  - Login Google ativo.
  - App Android `br.com.rodorush.noazul` com o SHA-1 da chave de debug desta máquina.
  - Firestore `(default)` em `southamerica-east1`, com as regras de `firestore.rules` publicadas: só os membros leem a casa, e o cliente só cria captura. A casa do casal ainda não existe, então tudo segue negado.
- **App Android:** esqueleto em Kotlin, Compose e Material 3, com Koin e CustomLogs. Faz só o login com Google pelo Credential Manager, na branch `feat/c1-coletor`.
  - Versões: AGP 9.5.3, Kotlin 2.5.0, Gradle 9.6.0, `compileSdk` 37, `targetSdk` 35 e `minSdk` 28.
- **Testes das regras:** em `firestore-tests/`, no emulador. O `@firebase/rules-unit-testing` fica na 5, com o `firebase` 12, porque a 6 exige Node 24.12 e o WSL tem o 22.
- **Proteções:** as mesmas do ChartPatternTracker.
  - Secret scanning com push protection.
  - Relato privado de vulnerabilidade.
  - A `main` só recebe PR, sem aprovação obrigatória, sem force push e sem deleção, e a regra vale também para o administrador.
- **Commits:** saem com o e-mail noreply do GitHub, configurado no repositório. A conta recusa push com o e-mail particular.
- **Quadro:** "No Azul: uso diário aprovado", com 8 ciclos (C0 a C7), cada um com seu cartão na lista `Ciclos`.

## Ciclo atual

**C1, coletor de notificações**, aberto (etiqueta `C1 Coletor`), com 2 de 6 cartões e 4 de 16 pontos concluídos. As regras do Firestore estão em `Em teste`. O objetivo é receber no Firestore as notificações reais dos dois celulares, para escrever os parsers com dado de verdade, e importar o histórico da planilha. O trabalho do ciclo fica na branch `feat/c1-coletor`, e os registros dos ciclos fechados estão em [`docs/sprints/`](sprints/).

## Próximo passo

1. Coletor de notificações, que grava em `households/{hid}/captures`.
2. Script admin que cria a casa do casal com os dois uids, depois que os dois entrarem no app. O app ainda não cria casa nem convida.

## Em aberto

- **[SUPOSIÇÃO]** Pacotes dos apps de banco na allowlist: `com.nu.production` (Nubank), `br.com.intermedium` (Inter), `com.mercadopago.wallet`, `com.google.android.apps.walletnfcrel` (Carteira do Google). Saíram de memória. Confirmar no log do coletor, no C1.
- **[SUPOSIÇÃO]** No Android 13 ou mais novo, um APK instalado fora da loja exige "Permitir configurações restritas" antes do acesso a notificações. Verificar na primeira instalação.
- **[SUPOSIÇÃO]** Os limites da captura nas regras (pacote até 200 caracteres, título até 500, texto até 4000) folgam para os avisos de banco. Conferir com as amostras reais do coletor e, se algum passar, ajustar regra e teste juntos.
- **[SUPOSIÇÃO]** O plano gratuito do Meu Pluggy é para uso pessoal, mas os limites não foram confirmados. Confirmar ao abrir o C4.
- **Planilha:**
  - O caminho do `.xlsx` para o importador do C1 ainda não foi informado.
  - Três datas da aba de dezembro parecem erro de digitação. Confirmar com o usuário antes de fixar o teste de aceitação.
  - Falta confirmar se a linha de reserva é um aporte em conta de investimento.
