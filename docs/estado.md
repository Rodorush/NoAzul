# Estado do projeto

Retrato de 13/12/2026. Andamento, pontos e horas ficam no [quadro do Trello](https://trello.com/b/ph6OFop5), que é privado.

## O que existe

- **Repositório:** público em https://github.com/Rodorush/NoAzul, sob Apache-2.0.
- **Firebase:** projeto `no-azul-rodorush` no plano Blaze, com alerta de orçamento.
  - Login Google ativo.
  - App Android `br.com.rodorush.noazul` com o SHA-1 da chave de debug desta máquina.
  - Firestore `(default)` em `southamerica-east1`, com as regras de `firestore.rules` publicadas: só os membros leem a casa, e o cliente só cria captura.
  - A casa do casal existe, por enquanto só com o uid do usuário. O segundo membro entra pelo `scripts/casa.mjs adicionar`.
- **App Android:** em Kotlin, Compose e Material 3, com Koin e CustomLogs, na branch `feat/c1-coletor`.
  - Faz o login com Google pelo Credential Manager.
  - Coleta as notificações da allowlist em `households/{hid}/captures`, com o cache offline do Firestore. A tela inicial mostra o que falta liberar (acesso a notificações, bateria e casa) e leva aos ajustes do sistema.
  - No celular do usuário, o acesso a notificações e a bateria estão liberados.
  - Versões: AGP 9.5.3, Kotlin 2.5.0, Gradle 9.6.0, `compileSdk` 37, `targetSdk` 35 e `minSdk` 28.
- **Testes das regras:** em `firestore-tests/`, no emulador. O `@firebase/rules-unit-testing` fica na 5, com o `firebase` 12, porque a 6 exige Node 24.12 e o WSL tem o 22.
- **Proteções:** as mesmas do ChartPatternTracker.
  - Secret scanning com push protection.
  - Relato privado de vulnerabilidade.
  - A `main` só recebe PR, sem aprovação obrigatória, sem force push e sem deleção, e a regra vale também para o administrador.
- **Commits:** saem com o e-mail noreply do GitHub, configurado no repositório. A conta recusa push com o e-mail particular.
- **Quadro:** "No Azul: uso diário aprovado", com 8 ciclos (C0 a C7), cada um com seu cartão na lista `Ciclos`.

## Ciclo atual

**C1, coletor de notificações**, aberto (etiqueta `C1 Coletor`), com 3 de 7 cartões e 7 de 18 pontos concluídos. O coletor e o script da casa estão em `Em teste`. O objetivo é receber no Firestore as notificações reais dos dois celulares, para escrever os parsers com dado de verdade, e importar o histórico da planilha. O trabalho do ciclo fica na branch `feat/c1-coletor`, e os registros dos ciclos fechados estão em [`docs/sprints/`](sprints/).

## Próximo passo

1. Instalar nos dois celulares e ativar o push dos bancos. O segundo membro entra no app, e o `scripts/casa.mjs adicionar` o põe na casa.
2. Importador do histórico da planilha.

## Em aberto

- **Allowlist.**
  - Os 4 pacotes (`com.nu.production`, `br.com.intermedium`, `com.mercadopago.wallet` e `com.google.android.apps.walletnfcrel`) estão instalados no celular do usuário.
  - **[SUPOSIÇÃO]** Os avisos de compra saem desses mesmos pacotes. A Carteira do Google pode avisar pelo Google Play Services. Para conferir, ler no logcat do build debug o pacote da primeira notificação real de cada banco.
  - Há outros apps de banco no celular do usuário fora da allowlist. Decidir com ele quais entram.
- **Configurações restritas.** Com o APK instalado pelo adb, o acesso a notificações saiu sem "Permitir configurações restritas". **[SUPOSIÇÃO]** O APK instalado por outro caminho (arquivo, navegador) pede esse passo. Verificar no segundo celular.
- **[SUPOSIÇÃO]** Os limites da captura nas regras (pacote até 200 caracteres, título até 500, texto até 4000) folgam para os avisos de banco. Conferir com as amostras reais do coletor e, se algum passar, ajustar regra e teste juntos.
- **Regras publicadas.** O `firestore.rules` local difere do publicado só num comentário. Publicar no próximo deploy de regras.
- **[SUPOSIÇÃO]** O plano gratuito do Meu Pluggy é para uso pessoal, mas os limites não foram confirmados. Confirmar ao abrir o C4.
- **Planilha:**
  - O caminho do `.xlsx` para o importador do C1 ainda não foi informado.
  - Três datas da aba de dezembro parecem erro de digitação. Confirmar com o usuário antes de fixar o teste de aceitação.
  - Falta confirmar se a linha de reserva é um aporte em conta de investimento.
