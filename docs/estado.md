# Estado do projeto

Retrato de 11/12/2026. Andamento, pontos e horas ficam no [quadro do Trello](https://trello.com/b/ph6OFop5), que é privado.

## O que existe

- **Repositório:** só documentação e licença. Ainda não há código, projeto Firebase nem remoto no GitHub.
- **Quadro:** "No Azul: uso diário aprovado", com 8 ciclos (C0 a C7), cada um com seu cartão na lista `Ciclos`.

## Ciclo atual

**C0, quadro e repositório**, aberto (etiqueta `C0 Quadro`).

- Em `Em teste`: a skill `trello` com suporte a vários quadros, e o quadro com a carga inicial.
- Falta o remoto `Rodorush/NoAzul` no GitHub. É ação externa: pede o OK do usuário, que também decide se ele nasce público ou privado.

## Próximo passo

1. Criar o remoto no GitHub e fechar o C0.
2. Abrir o C1 (coletor de notificações). O primeiro cartão é do usuário: criar o projeto Firebase, ativar o Blaze e criar o alerta de orçamento.

## Em aberto

- **[SUPOSIÇÃO]** Pacotes dos apps de banco na allowlist: `com.nu.production` (Nubank), `br.com.intermedium` (Inter), `com.mercadopago.wallet`, `com.google.android.apps.walletnfcrel` (Carteira do Google). Saíram de memória. Confirmar no log do coletor, no C1.
- **[SUPOSIÇÃO]** No Android 13 ou mais novo, um APK instalado fora da loja exige "Permitir configurações restritas" antes do acesso a notificações. Verificar na primeira instalação.
- **[SUPOSIÇÃO]** O plano gratuito do Meu Pluggy é para uso pessoal, mas os limites não foram confirmados. Confirmar ao abrir o C4.
- **Planilha:**
  - O caminho do `.xlsx` para o importador do C1 ainda não foi informado.
  - Três datas da aba de dezembro parecem erro de digitação. Confirmar com o usuário antes de fixar o teste de aceitação.
  - Falta confirmar se a linha de reserva é um aporte em conta de investimento.
