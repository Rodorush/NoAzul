# Estado do projeto

Retrato de 22/12/2026. Andamento, pontos e horas ficam no [quadro do Trello](https://trello.com/b/ph6OFop5), que é privado.

## O que existe

- **Repositório:** público em https://github.com/Rodorush/NoAzul, sob Apache-2.0.
- **Firebase:** projeto `no-azul-rodorush` no plano Blaze, com alerta de orçamento.
  - Login Google ativo.
  - App Android `br.com.rodorush.noazul` com o SHA-1 da chave de debug desta máquina.
  - Firestore `(default)` em `southamerica-east1`. Só os membros leem a casa, o cliente cria captura, o membro resolve a pendente na caixa de entrada, e o membro cria e altera os cadastros, as recorrências, os lançamentos manuais, transferência e fatura do cartão incluídas, as compras manuais no cartão e as âncoras, uma por conta por dia e a do caixa todo. No que veio do push ou da planilha, o cliente muda só a categoria e, na compra, o estorno.
  - As regras publicadas são as do `firestore.rules` da `feat/c2-mvp`, com o TTL das capturas do `firestore.indexes.json`.
  - A Cloud Function `interpretarCaptura` está publicada em `southamerica-east1`. O Artifact Registry da região apaga as imagens com mais de 1 dia.
  - A casa do casal existe, por enquanto só com o uid do usuário. O segundo membro entra pelo `scripts/casa.mjs adicionar`.
  - Os cadastros da casa têm os dados reais do casal, com uma conta de investimento por caixinha da Nubank. No fluxo de caixa estão as 3 contas correntes e 1 das 4 caixinhas, que o casal marcou no app (medido em 18/12/2026). A pessoa do usuário está ligada ao uid dele, e a do segundo membro espera ele entrar no app.
  - A casa não tem recorrência nem lançamento à mão. Os 34 lançamentos e as 36 compras no cartão vieram do push. 5 dos lançamentos são transferências entre contas da casa, e 1 das compras está estornada (medido em 22/12/2026).
  - As 4 contas correntes (Bradesco, Inter, Mercado Pago e Nubank) e os 3 cartões (Inter, Mercado Pago e Nubank) têm o banco, e os cartões do Inter e do Nubank, os finais.
  - A casa tem 151 capturas reais, de 13/12 a 22/12: 71 lançadas, 56 ignoradas, 23 duplicadas e 1 `naoEntendida`, uma propaganda de financiamento do Mercado Pago que nenhum padrão reconhece. Das duplicadas, 21 são da Carteira do Google: 19 apontam cada uma um aviso de banco diferente (13 do Nubank e 6 do Bradesco), e 2 repetem outra captura da Carteira. Outra é o aviso do segundo banco sobre um Pix entre contas da casa (medido em 22/12/2026).
- **App Android:** em Kotlin, Compose e Material 3, com Koin e CustomLogs, na `main`.
  - Faz o login com Google pelo Credential Manager.
  - Coleta as notificações da allowlist em `households/{hid}/captures`, com o texto e o canal, com o cache offline do Firestore. A tela inicial mostra o que falta liberar (acesso a notificações, bateria e casa) e leva aos ajustes do sistema.
  - Na `feat/c2-mvp`, a tela de cadastros de pessoas, contas, cartões e categorias, com o banco da conta e do cartão, os finais do cartão e o nome completo da pessoa, que os bancos escrevem nos avisos. As duas pessoas da casa têm o nome completo.
  - Na `feat/c2-mvp`, a tela de fluxo de caixa do mês, no lugar da de lançamentos:
    - Cada lançamento mostra a coluna da planilha (a receber, recebido, a pagar ou pago) e o saldo depois dele, a partir do saldo anterior, com o negativo em vermelho.
    - No topo, "Todas" e cada conta ativa do fluxo, com o saldo de hoje no banco. Tocar numa conta filtra a lista e o saldo.
    - Lança, marca o previsto como realizado e apaga o manual, com desfazer. O ✓ do previsto com data futura realiza com a data de hoje.
    - Cada mês parte das conferências de até o fim dele, e o mês que acabou antes da primeira fica sem saldo.
  - Na `feat/c2-mvp`, o motor do saldo projetado (`fluxo/SaldoProjetado.kt`), no total e por conta, e o fluxo do mês linha a linha (`fluxo/FluxoDoMes.kt`). O teste de aceitação confere o saldo final, a última linha do fluxo e o menor saldo, com a data, nas 13 abas da planilha real.
  - Na `feat/c2-mvp`, a marca "Fluxo de caixa" em cada conta, que decide o que entra no saldo projetado, na conferência e no campo de conta do lançamento, qualquer que seja o tipo.
  - Na `feat/c2-mvp`, as recorrências (`recorrencia/`), numa tela aberta pelo botão de repetir do fluxo de caixa. O previsto nasce até o fim do mês seguinte, num dia fixo ou no N-ésimo dia útil do calendário bancário. Salvar leva a mudança ao previsto futuro intocado e precisa de rede.
  - Na `feat/c2-mvp`, a transferência no formulário do lançamento, com De e Para (`lancamento/Transferencia.kt`). É um lançamento só, gravado na conta do lado do fluxo de caixa. O Pix entre contas do fluxo não muda o total, o aporte tira dele e o resgate põe.
  - Na `feat/c2-mvp`, as faturas do cartão (`fatura/`). A compra entra pelo tipo "Cartão" do formulário, em `purchases`, com parcelas. A fatura de cada mês é a soma das parcelas do ciclo, calculada no app, no vencimento ou no dia útil seguinte, na conta de débito do cartão. Tocar nela mostra as compras e deixa gravar o valor do banco, que a compra nova do ciclo não muda mais, até "Voltar às compras". A compra estornada sai riscada da soma ou, com a fatura dela já fechada, volta como crédito na que está aberta. A chave "Estornada", no formulário da compra, marca e desmarca à mão.
  - Na `feat/c2-mvp`, o que vem do push: a compra, o lançamento e a transferência entre contas da casa que a Cloud Function grava aparecem com a marca "push", mudam só a categoria e, na compra, o estorno, e se apagam, com Desfazer.
  - Na `feat/c2-mvp`, a caixa de entrada (`caixadeentrada/`, `ui/caixadeentrada/`), aberta pela faixa "N avisos para ver" do fluxo de caixa. Lista a captura `naoEntendida` e a `semCadastro`, que se lança à mão no formulário do lançamento, com o dia e o título do aviso, se descarta, com Desfazer, ou, a `semCadastro`, se lê de novo.
  - Na `feat/c2-mvp`, a conferência conta a conta no topo do fluxo de caixa. O diálogo tem um campo por conta, com o que o app espera e a diferença, e só salva com todas preenchidas. Grava a âncora de cada conta e a do caixa todo no fim de ontem, num lote só.
  - No celular do usuário, o build da `feat/c2-mvp` está instalado, com acesso a notificações e bateria liberados, e os 12 apps da allowlist podem notificar. Nos apps de banco que têm essa opção, o aviso de compra e de Pix está ligado. Ele grava em `captures` os avisos reais de Nubank, Inter, Mercado Pago, Bradesco, XP e Carteira do Google.
  - No OnePlus 5 de teste (Android 10, sem app de banco), um build anterior ao merge do C1 está logado na conta do usuário, com acesso e bateria liberados, e grava em `captures` as notificações geradas pelo adb.
  - Versões: AGP 9.5.3, Kotlin 2.5.0, Gradle 9.6.0, `compileSdk` 37, `targetSdk` 35 e `minSdk` 28.
- **Leitor e import da planilha:** `scripts/planilha.mjs` lê a cópia da planilha do casal em `dados-reais/` e confere as 13 abas mensais, de 12/2025 a 12/2026, contra as somas e o saldo acumulado da própria planilha. Com `--casa`, mostra o que mudaria nos importados da casa; com `--gravar`, grava, sem duplicar no reimport. É a base da importação final, no C7.
- **Cloud Function:** a `interpretarCaptura`, em TypeScript, com os parsers de Nubank, Inter, Mercado Pago, Bradesco e XP, o pareamento da Carteira do Google com o aviso do banco (`functions/src/vizinhas.ts`), o Pix entre contas da casa como uma transferência só (`functions/src/transferencia.ts`) e o estorno do Mercado Pago, que marca a compra (`functions/src/estorno.ts`). Nas 151 capturas reais, todos os avisos de dinheiro movido são reconhecidos, e as 19 da Carteira que não são repetição acham o aviso do banco, com no máximo 16 s entre os dois (medido em 22/12/2026). O `scripts/capturas.mjs` exporta as capturas para `dados-reais/`, as reprocessa e relança a que a Function passou a ler de outro jeito.
- **Testes das regras:** em `firestore-tests/`, no emulador. O `@firebase/rules-unit-testing` fica na 5, com o `firebase` 12, porque a 6 exige Node 24.12 e o WSL tem o 22.
- **Proteções:** as mesmas do ChartPatternTracker.
  - Secret scanning com push protection.
  - Relato privado de vulnerabilidade.
  - A `main` só recebe PR, sem aprovação obrigatória, sem force push e sem deleção, e a regra vale também para o administrador.
- **Commits:** saem com o e-mail noreply do GitHub, configurado no repositório. A conta recusa push com o e-mail particular.
- **Quadro:** "No Azul: uso diário aprovado", com 8 ciclos (C0 a C7), cada um com seu cartão na lista `Ciclos`.

## Ciclo atual

**C2, MVP Android**, aberto (etiqueta `C2 MVP`), com 20 cartões e 74 pontos, 17 deles e 65 pontos concluídos, e o do estorno, de 5 pontos, em teste (medido em 22/12/2026). O objetivo é um fluxo de caixa sólido no app, conta a conta, com as categorias. A conferência contra o saldo de cada conta no banco começa com o uso diário, logo depois do C2, e até lá os saldos do app servem para testar telas e regras, não para decidir pagamento. A planilha segue em uso como referência aproximada. O trabalho do ciclo fica na branch `feat/c2-mvp`.

**C1, coletor de notificações**, também aberto (etiqueta `C1 Coletor`). Os 10 cartões e os 21 pontos estão concluídos, e o código está na `main`. Falta só o tempo de amostra: as capturas reais começaram em 13/12, e o ciclo fecha quando elas cobrirem de 1 a 2 semanas. O segundo celular, do outro membro da casa, entra só perto do uso beta.

Os registros dos ciclos fechados estão em [`docs/sprints/`](sprints/).

## Próximo passo

1. O OK do usuário no cartão do estorno (https://trello.com/c/hNn7rlrE), em `Em teste`, com as horas dele. Depois, o próximo do C2 no `Ciclo atual`. Sugerido: o README com capturas de tela. O da casa e do convite está sem descrição, e falta decidir se fica no C2.
2. Fechar o C1 até 27/12, quando as capturas cobrirem de 1 a 2 semanas, num PR só de docs a partir da `main`, com os números em `docs/sprints/ciclo-1.md`.
3. Com o C2 fechado, começar o uso diário por uma conferência de todas as contas, que vira o ponto de partida dos saldos. No primeiro mês, conferir uma vez por semana, para achar logo o lançamento que causou a diferença.

## Em aberto

- **Allowlist.** Os 12 pacotes de `Allowlist.bancos` estão instalados no celular do usuário. Os pacotes de Nubank, Inter, Mercado Pago, Bradesco, XP e Carteira do Google estão confirmados por capturas reais.
  - **[SUPOSIÇÃO]** Os avisos dos outros 6 saem desses mesmos pacotes. Para conferir, ler no logcat do build debug a linha `ColetorService: <pacote>: <resultado>` da primeira notificação real de cada banco.
  - O segundo celular pode ter bancos fora da lista. Conferir com `pm list packages` quando ele entrar.
- **Configurações restritas.** Com o APK instalado pelo adb, o acesso a notificações saiu sem "Permitir configurações restritas". **[SUPOSIÇÃO]** O APK instalado por outro caminho (arquivo, navegador) pede esse passo. O Android 10 do OnePlus de teste não tem essa trava. Verificar quando o segundo celular entrar.
- **Limites da captura nas regras:** pacote até 200 caracteres, título até 500, texto até 4000 e canal até 200. Nas 114 capturas reais medidas em 20/12/2026, o maior título tem 48 caracteres, o maior texto, 271, e o maior canal, 49. **[SUPOSIÇÃO]** Os outros bancos também cabem. Conferir quando eles notificarem e, se algum passar, ajustar regra e teste juntos.
- **Janela da Carteira do Google.** O aviso da Carteira procura o do banco com o mesmo valor em até 60 s.
  - **[SUPOSIÇÃO]** Os dois avisos sempre chegam dentro disso. Nos 19 pares reais, o maior intervalo foi de 16 s. O teste com o dado real (`functions/src/test/real.test.ts`) imprime o maior intervalo e falha se uma Carteira ficar sem par: rodá-lo depois de cada exportação.
  - **[SUPOSIÇÃO]** O valor é o mesmo nos dois avisos. Numa compra em moeda estrangeira, ele pode diferir, e a Carteira vai para a caixa de entrada. Conferir na primeira compra assim.
- **Pix entre contas da casa.**
  - **[SUPOSIÇÃO]** Os dois bancos avisam o mesmo Pix em até 5 min. O único par real tem menos de 1 s. O teste com o dado real imprime o maior intervalo a cada exportação.
  - **[SUPOSIÇÃO]** O Pix avisado por um banco só saiu da conta corrente que a outra pessoa tem no app. Para conferir, comparar o saldo do Nubank no app com o do banco nas primeiras conferências do uso diário.
- **Cashback do Mercado Pago.** A Function o lança como receita na conta Mercado Pago, no dia do aviso. **[SUPOSIÇÃO]** Ele cai no saldo da conta nesse dia. Conferir no extrato do Mercado Pago nas primeiras conferências do uso diário.
- **Estorno no cartão.** O único aviso real é de uma compra com a fatura ainda aberta, que o app do Mercado Pago risca.
  - **[SUPOSIÇÃO]** Com a fatura já fechada, o banco cobra a compra nela e devolve o valor na que está aberta. Vem do resumo de busca de um [texto do Mercado Pago](https://www.mercadopago.com.br/blog/compra-recusada-cancelada-devolvida). Conferir na fatura do banco no primeiro estorno assim.
  - **[SUPOSIÇÃO]** Na compra parcelada, o banco devolve de uma vez as parcelas já cobradas e cancela as outras. Conferir no primeiro estorno de compra parcelada.
- **Compilação no Cloud Build.** **[SUPOSIÇÃO]** O Cloud Build roda o script `build` do `functions/package.json` quando ele existe, e o `gcp-build` vazio o evita. Conferir no log do primeiro deploy da Function.
- **Resto da parcela.** A compra parcelada põe o resto dos centavos na primeira parcela. **[SUPOSIÇÃO]** Os bancos fazem igual. Para conferir, comparar com uma fatura real que tenha compra parcelada com valor que não divide por igual.
- **[SUPOSIÇÃO]** O plano gratuito do Meu Pluggy é para uso pessoal, mas os limites não foram confirmados. Confirmar ao abrir o C4.
