# Estado do projeto

Retrato de 29/12/2026. Andamento, pontos e horas ficam no [quadro do Trello](https://trello.com/b/ph6OFop5), que é privado.

## O que existe

- **Repositório:** público em https://github.com/Rodorush/NoAzul, sob Apache-2.0.
- **Firebase:** projeto `no-azul-rodorush` no plano Blaze, com alerta de orçamento.
  - Login Google ativo, com o cadastro de contas novas fechado. O Authentication tem 1 conta, a do usuário.
  - App Android `br.com.rodorush.noazul` com o SHA-1 da chave de debug desta máquina.
  - Firestore `(default)` em `southamerica-east1`. Só os membros leem a casa, o cliente cria captura, o membro resolve a pendente na caixa de entrada, e o membro cria e altera os cadastros, as recorrências, os lançamentos manuais, transferência e fatura do cartão incluídas, as compras manuais no cartão e as âncoras, uma por conta por dia e a do caixa todo. No que veio do push ou da planilha, o cliente muda só a categoria e, na compra, o estorno. O nome que o casal dá a um lugar fica à parte, em `places`.
  - As regras publicadas são as do `firestore.rules`, e o TTL das capturas é o do `firestore.indexes.json`.
  - A Cloud Function `interpretarCaptura` está publicada em `southamerica-east1`. O Artifact Registry da região apaga as imagens com mais de 1 dia.
  - A casa do casal existe, com o usuário como único membro.
  - Os cadastros da casa têm os dados reais do casal, com as 4 caixinhas da Nubank como subcontas dela e a Cashback como subconta do Mercado Pago, que recebe o cashback. No fluxo de caixa estão as 5 contas correntes, com a Dinheiro, e 1 das 4 caixinhas, que o casal marcou no app (medido em 28/12/2026). A pessoa do usuário está ligada ao uid dele. A outra pessoa da casa não tem login, e os avisos de todos os bancos chegam pelo celular do usuário.
  - A casa tem o histórico importado da planilha, com 302 lançamentos sem conta e sem categoria, 14 recorrências, 18 previstos, 4 lançamentos do push e 58 compras no cartão, todas do push. Nenhum lançamento tem categoria, só 2 compras têm, e há 4 categorias cadastradas. Nenhum previsto está marcado como confirmado. As 6 contas do fluxo de caixa e a Cashback têm conferência de 27/12 (medido em 28/12/2026).
  - As 4 contas correntes de banco (Bradesco, Inter, Mercado Pago e Nubank) e os 3 cartões (Inter, Mercado Pago e Nubank) têm o banco, e os cartões do Inter e do Nubank, os finais.
  - A casa tem 277 capturas reais, desde 13/12: 127 lançadas, 108 ignoradas, 42 duplicadas e nenhuma na caixa de entrada (medido em 29/12/2026).
- **App Android:** em Kotlin, Compose e Material 3, com Koin e CustomLogs, na `main`.
  - Faz o login com Google pelo Credential Manager.
  - Coleta as notificações da allowlist em `households/{hid}/captures`, com o texto e o canal, com o cache offline do Firestore. A tela inicial mostra o que falta liberar (acesso a notificações, bateria e casa) e leva aos ajustes do sistema.
  - A tela de cadastros de pessoas, contas, cartões e categorias, com o banco da conta e do cartão, os finais do cartão e o nome completo da pessoa, que os bancos escrevem nos avisos. As duas pessoas da casa têm o nome completo. A conta de investimento pode ser subconta de uma corrente, no máximo uma delas recebe o cashback (`cadastro/Subcontas.kt`), e o nome das duas aparece em toda tela. A conta corrente pode ter cheque especial, e o cartão, o limite. A conta fora do fluxo de caixa mostra ali o saldo dela, que se confere no formulário.
  - A tela de fluxo de caixa do mês, no lugar da de lançamentos:
    - Cada lançamento mostra a coluna da planilha (a receber, recebido, a pagar ou pago) e o saldo depois dele, a partir do saldo anterior, que é o final do mês passado. O que a conferência acha e nenhum lançamento explica tem uma linha própria, "Sem lançamento". O valor e o saldo real ficam em verde ou vermelho, e o saldo com previsto dentro, em azul ou laranja. Em "Todas", a transferência entre contas do fluxo diz "entre contas", sem sinal nem cor, e o que é só de uma conta fora do fluxo não aparece.
    - No topo, "Todas" e cada conta ativa do fluxo, com o saldo de hoje no banco e o do fim do mês à vista. Tocar numa conta filtra a lista e o saldo. Depois delas, um botão por fatura a pagar, com o gasto e a projeção, que a abre.
    - Lança, marca o previsto como realizado e apaga o manual, com desfazer. O ✓ do previsto com data futura realiza com a data de hoje. O formulário cadastra a categoria que falta, sem sair dele (`cadastro/NovaCategoria.kt`).
    - O previsto e a recorrência dizem se o valor está confirmado ou pode mudar (`valorConfirmado`, que só existe quando é `true`). O cadeado na linha confirma o previsto e a fatura fechada, sem abrir o formulário (`lancamento/Previsto.kt`).
    - A linha do push perto de um previsto parecido oferece a baixa nele, com Desfazer (`lancamento/Baixa.kt`).
    - Cada mês parte do saldo final do anterior, e o da primeira conferência, do que se calcula dela para trás. O mês que acabou antes dela fica sem saldo.
  - O motor do saldo projetado (`fluxo/SaldoProjetado.kt`), no total e por conta, e o fluxo do mês linha a linha (`fluxo/FluxoDoMes.kt`). O teste de aceitação confere o saldo final, a última linha do fluxo e o menor saldo, com a data, nas 14 abas da planilha real.
  - A marca "Fluxo de caixa" em cada conta, que decide o que entra no saldo projetado, na conferência e no campo de conta do lançamento, qualquer que seja o tipo.
  - As recorrências (`recorrencia/`), numa tela aberta pelo botão de repetir do fluxo de caixa. O previsto nasce até o fim do mês seguinte, num dia fixo ou no N-ésimo dia útil do calendário bancário. Salvar leva a mudança ao previsto futuro intocado e precisa de rede.
  - A transferência no formulário do lançamento, com De e Para (`lancamento/Transferencia.kt`). É um lançamento só, gravado na conta do lado do fluxo de caixa. O Pix entre contas do fluxo não muda o total, o aporte tira dele e o resgate põe.
  - As faturas do cartão (`fatura/`). A compra entra pelo tipo "Cartão" do formulário, em `purchases`, com parcelas. A fatura de cada mês é a soma das parcelas do ciclo, calculada no app, no vencimento ou no dia útil seguinte, na conta de débito do cartão. Tocar nela mostra as compras e deixa gravar o valor do banco, que a compra nova do ciclo não muda mais, até "Voltar às compras". As setas levam à anterior e à seguinte do cartão, e a fatura diz quanto resta do limite dele. A compra estornada sai riscada da soma ou, com a fatura dela já fechada, volta como crédito na que está aberta. A chave "Estornada", no formulário da compra, marca e desmarca à mão.
  - O que vem do push: a compra, o lançamento e a transferência entre contas da casa que a Cloud Function grava aparecem com a marca "push", mudam só o nome do lugar, a categoria e, na compra, o estorno, e se apagam, com Desfazer. O nome dado ao lugar vale para tudo dele (`sugestao/NomesDosLugares.kt`).
  - A projeção da fatura aberta e da que vence até o fim do mês seguinte (`fatura/ProjecaoDaFatura.kt`): a soma das compras mais a média por dia do cartão, dos últimos 60 dias ou desde a primeira compra do push, nos dias que ainda recebem compra. Ela entra no saldo projetado e nunca é gravada.
  - O aviso do menor saldo (`fluxo/MenorSaldo.kt`), no topo do fluxo de caixa: uma linha só, com o menor saldo do total até o fim do mês seguinte e o dia dele. No vermelho, ela diz se ele cabe no cheque especial das contas. A conta escolhida mostra o cheque especial dela e quanto há disponível.
  - A categoria sugerida (`sugestao/`), num botão na linha do fluxo de caixa, na compra da fatura e no formulário. Ela sai dos 5 usos mais recentes do mesmo lugar, no nível mais fundo em que eles concordam, e só o toque do casal a grava.
  - Os lugares já usados que completam a descrição do lançamento novo (`sugestao/LugaresConhecidos.kt`), uma linha por conta ou cartão. O toque preenche o que a linha mostra, e nunca o valor.
  - A caixa de entrada (`caixadeentrada/`, `ui/caixadeentrada/`), aberta pela faixa "N avisos para ver" do fluxo de caixa. Lista a captura `naoEntendida` e a `semCadastro`, que se lança à mão no formulário do lançamento, com o dia e o título do aviso, se descarta, com Desfazer, ou, a `semCadastro`, se lê de novo.
  - A conferência no topo do fluxo de caixa, de todas as contas ou só da escolhida, com cada campo já no saldo que o app espera e a diferença do que mudou. A de todas só salva com todos os campos preenchidos e grava a âncora de cada conta e a do caixa todo no fim de ontem, num lote só. A de uma conta grava só a âncora dela e lista os realizados sem conta que a de todas ainda não descontou, para receberem a conta antes de salvar.
  - Os relatórios do mês (`relatorio/`, `ui/relatorios/`), abertos pela tela inicial e pelo fluxo de caixa: o quadro que vai do saldo inicial ao final, no realizado, no confirmado e no projetado, com a lista do que forma cada valor (`relatorio/ItensDoFechamento.kt`), as receitas, as despesas e o resultado, e cada categoria com as subcategorias, o mês a mês e os lançamentos. A compra no cartão conta no mês em que a fatura é paga, e o resultado bate com o fluxo de caixa.
  - O segundo toque de um toque duplo não vale quando o primeiro mudou a tela (`ui/comum/ToqueDuplo.kt`).
  - A demonstração do build debug (`app/src/debug/`): o app com uma casa inventada, em memória, de onde saem as capturas de tela do README. Nela, lançar, categorizar, cadastrar categoria e conferir funcionam até ela fechar, sem tocar na casa do casal.
  - No celular do usuário, o build debug do C7 está instalado, com acesso a notificações e bateria liberados, e os 12 apps da allowlist podem notificar. Nos apps de banco que têm essa opção, o aviso de compra e de Pix está ligado. Ele grava em `captures` os avisos reais de Nubank, Inter, Mercado Pago, Bradesco, XP e Carteira do Google.
  - No OnePlus 5 de teste (Android 10, sem app de banco), onde rodam os testes instrumentados, o build debug tem acesso e bateria liberados.
  - A tela inicial mostra a versão do app, que o build tira da tag do git. A página mostra a dela no topo (`hosting/src/versao.ts`), e a aba com a versão antiga avisa e oferece Recarregar. A última tag é a versão no ar.
  - Versões: AGP 9.5.3, Kotlin 2.5.0, Gradle 9.6.0, `compileSdk` 37, `targetSdk` 35 e `minSdk` 28.
- **Página web:** em `hosting/`, no ar em https://no-azul-rodorush.web.app, com o app web "No Azul web" registrado no projeto. Faz o login com Google pela janela, busca a casa e mostra o fluxo de caixa do mês: as contas com o saldo de hoje e o do fim do mês, as faturas a pagar, o aviso do menor saldo, com o cheque especial, a lista e a fatura, com as vizinhas e o limite do cartão. Lança, edita e apaga com Desfazer o manual, confirma o valor do previsto e o marca como realizado, grava o valor do banco na fatura, marca o estorno da compra e dá nome ao lugar do que veio do push. O formulário cadastra a categoria que falta, como no app. A caixa de entrada lança, descarta com Desfazer e manda ler de novo o aviso do banco. A conferência grava os saldos do banco, de todas as contas ou de uma só, com as mesmas âncoras do app. A categoria sugerida se aceita na lista, na fatura e no formulário, e os lugares já usados completam a descrição do lançamento novo. O lançamento do push dá baixa num previsto parecido, como no app. Um menu no topo leva aos relatórios, com o saldo realizado, o confirmado e o projetado, as receitas e as despesas do mês por categoria, a média dos meses anteriores e os lançamentos de cada uma, às recorrências, que se criam, se mudam e se arquivam como no app, e aos cadastros de pessoas, contas, cartões e categorias, com as recusas do app. O previsto das recorrências nasce com a página aberta em qualquer tela.
  - A casa vem por uma escuta por coleção inteira (`hosting/src/casa/`), com tudo na memória, menos as capturas: delas só vêm as que esperam na caixa de entrada. A gravação é por transação (`hosting/src/casa/gravacao.ts`), com o id do item nascido no formulário.
  - As regras do saldo, do fluxo do mês, do menor saldo, da conferência, das faturas, da projeção delas, do lançamento à mão, da caixa de entrada, da categoria sugerida, do nome dos lugares, dos lugares já usados, da baixa no previsto, das recorrências, dos cadastros e do relatório estão em `hosting/src/regras/`. Os casos de `casos/`, lidos pelos testes do app e da página, mantêm os dois lados iguais.
  - Os testes com navegador rodam no WSL, com o Chromium do Playwright, contra os emuladores de Auth, Firestore e Hosting.
  - O `firebase` da página é o 13, que tem a correção de segurança do `grpc-js`. Ele pede Node 24, o que não a afeta, porque roda no navegador.
- **Leitor e import da planilha:** `scripts/planilha.mjs` lê a cópia da planilha do casal em `dados-reais/` e confere as 14 abas mensais, de 12/2025 a 01/2027, contra as somas e o saldo acumulado da própria planilha. Com `--casa`, mostra o que mudaria nos importados da casa; com `--gravar`, grava, sem duplicar no reimport. O histórico realizado, de 12/2025 a 12/2026, está na casa, sem conta e sem categoria. Não rodar o `--gravar` de novo: o que se lança no app contaria duas vezes.
- **Cloud Function:** a `interpretarCaptura`, em TypeScript, com os parsers de Nubank, Inter, Mercado Pago, Bradesco e XP, o pareamento da Carteira do Google com o aviso do banco (`functions/src/vizinhas.ts`), o Pix entre contas da casa como uma transferência só, o saque como transferência para a conta Dinheiro (os dois em `functions/src/transferencia.ts`), o estorno do Mercado Pago, que marca a compra (`functions/src/estorno.ts`), o cashback, que entra na subconta marcada para ele (`functions/src/lancar.ts`), e a baixa no previsto de mesmo valor (`functions/src/baixa.ts`). Nas 277 capturas reais, o único aviso de dinheiro movido sem parser é o do pagamento da fatura do Cartão XP, que não está cadastrado. Dos 40 avisos da Carteira que não são repetição nem compra recusada, 39 acham o do banco, e o outro não teve aviso do banco (medido em 29/12/2026). O `scripts/capturas.mjs` exporta as capturas para `dados-reais/`, as reprocessa e relança a que a Function passou a ler de outro jeito.
- **Testes das regras:** em `firestore-tests/`, no emulador. O `@firebase/rules-unit-testing` fica na 5, com o `firebase` 12, porque a 6 exige Node 24.12 e o WSL tem o 22.
- **Proteções:** as mesmas do ChartPatternTracker.
  - Secret scanning com push protection.
  - Relato privado de vulnerabilidade.
  - A `main` só recebe PR, sem aprovação obrigatória, sem force push e sem deleção, e a regra vale também para o administrador.
- **Commits:** saem com o e-mail noreply do GitHub, configurado no repositório. A conta recusa push com o e-mail particular.
- **Quadro:** "No Azul: uso diário aprovado", com 8 ciclos (C0 a C7), cada um com seu cartão na lista `Ciclos`.

## Ciclo atual

O C7, da aprovação em uso diário, está aberto. O C0, o C1, o C2, o C3 e o C5 estão fechados, e o MVP está completo. O C4 vem depois da aprovação.

O uso diário vai de 28/12/2026 a 10/02/2027. O No Azul está aprovado se, até lá:

- em cada conferência semanal, toda diferença se explica por algo que faltou lançar;
- cada fatura de ciclo completo fecha com o valor do banco, ou com a diferença explicada. São a do Mercado Pago que fecha em 15/01 e as do Inter e do Nubank que fecham em 03/02. As que os dois fecham em 03/01 não contam, porque só têm compras desde 13/12/2026.

O projeto fecha só com o uso do usuário. A entrada do outro membro da casa é a ideia https://trello.com/c/ZTIy05Lr, e nenhum ciclo depende dela.

O usuário lança no app desde 28/12/2026, e a planilha serve só para conferir.

Os registros dos ciclos fechados estão em [`docs/sprints/`](sprints/).

## Próximo passo

1. Pôr o uso diário de pé:
   - uma conferência de todas as contas de uma vez, porque sem ela o que se lança sem conta não entra no saldo;
   - as recorrências de valor certo marcadas como confirmadas, para a coluna Confirmado dizer alguma coisa;
   - a conta da recorrência que está sem conta, porque o banco dela não está cadastrado;
   - as categorias, no histórico e nas recorrências;
   - o nome dos lugares que o aviso do banco não deixa claros;
   - o cheque especial de cada conta e o limite de cada cartão, em Cadastros;
   - as faturas abertas e o disponível de cada cartão comparados com o app do banco.
2. Até 10/02/2027, conferir todas as contas uma vez por semana, para achar logo o lançamento que causou a diferença. O Nubank não avisa o Pix enviado, que se lança à mão.
3. Em 10/02/2027, decidir a aprovação. Depois dela, abrir o C4 ou o que mais incomodar no uso.

## Em aberto

- **Allowlist.** Os 12 pacotes de `Allowlist.bancos` estão instalados no celular do usuário. Os pacotes de Nubank, Inter, Mercado Pago, Bradesco, XP e Carteira do Google estão confirmados por capturas reais.
  - **[SUPOSIÇÃO]** Os avisos dos outros 6 saem desses mesmos pacotes. Para conferir, ler no logcat do build debug a linha `ColetorService: <pacote>: <resultado>` da primeira notificação real de cada banco.
  - O segundo celular pode ter bancos fora da lista. Conferir com `pm list packages` se ele entrar.
- **Configurações restritas.** Com o APK instalado pelo adb, o acesso a notificações saiu sem "Permitir configurações restritas". **[SUPOSIÇÃO]** O APK instalado por outro caminho (arquivo, navegador) pede esse passo. O Android 10 do OnePlus de teste não tem essa trava. Verificar se o segundo celular entrar.
- **Limites da captura nas regras:** pacote até 200 caracteres, título até 500, texto até 4000 e canal até 200. Nas 277 capturas reais, o maior título tem 48 caracteres, o maior texto, 271, e o maior canal, 49. **[SUPOSIÇÃO]** Os outros bancos também cabem. Conferir quando eles notificarem e, se algum passar, ajustar regra e teste juntos.
- **Janela da Carteira do Google.** O aviso da Carteira procura o do banco com o mesmo valor, de até 30 min antes ou 60 s depois. Quando ela cita o cartão do banco, espera até 5 min: só o cartão separa a compra avisada com atraso da tentativa que não seguiu e foi paga em outro banco. Nas capturas reais, o maior atraso é de 17 min, e o maior adianto, de 73 s, e só os cartões do Nubank e do Mercado Pago apareceram com o nome (medido em 28/12/2026). O teste com o dado real (`functions/src/test/real.test.ts`) falha quando a Carteira não acha um aviso do banco que existe, e roda antes de cada deploy.
  - A Carteira sem nenhum aviso do banco fica na caixa de entrada. **[SUPOSIÇÃO]** É a tentativa que não seguiu. Conferir na fatura a única vista até aqui (detalhe no cartão `lJTaIBUO`): se a compra existe, o banco deixa de avisar algumas.
  - **[SUPOSIÇÃO]** O valor é o mesmo nos dois avisos. Numa compra em moeda estrangeira, ele pode diferir, e a Carteira vai para a caixa de entrada. Conferir na primeira compra assim.
- **Baixa no previsto pelo aviso.** **[SUPOSIÇÃO]** Os 10 dias de distância e os 30% de diferença são uma escolha, sem medição, porque a casa ainda não teve um previsto pago com aviso. Conferir no salário e nas contas de janeiro: se o aviso certo não paga nem oferece a baixa, ou se oferece a errada, ajustar os três lados (`Baixa.kt`, `regras/baixa.ts` e `functions/src/baixa.ts`) e o caso.
- **Pix entre contas da casa.**
  - **[SUPOSIÇÃO]** Os dois bancos avisam o mesmo Pix em até 5 min. O único par real tem menos de 1 s. O teste com o dado real imprime o maior intervalo a cada exportação.
  - **[SUPOSIÇÃO]** O Pix avisado por um banco só saiu da conta corrente que a outra pessoa tem no app. Para conferir, comparar o saldo do Nubank no app com o do banco nas primeiras conferências do uso diário.
- **Tentativa de compra do Inter.** O aviso "Reconhecer transação" fica ignorado. O único real foi de uma compra que não seguiu adiante. **[SUPOSIÇÃO]** Quando a compra segue, o Inter manda também o aviso de compra no crédito. Conferir na próxima tentativa que o casal reconhecer.
- **Estorno no cartão.** O único aviso real é de uma compra com a fatura ainda aberta, que o app do Mercado Pago risca.
  - **[SUPOSIÇÃO]** Com a fatura já fechada, o banco cobra a compra nela e devolve o valor na que está aberta. Vem do resumo de busca de um [texto do Mercado Pago](https://www.mercadopago.com.br/blog/compra-recusada-cancelada-devolvida). Conferir na fatura do banco no primeiro estorno assim.
  - **[SUPOSIÇÃO]** Na compra parcelada, o banco devolve de uma vez as parcelas já cobradas e cancela as outras. Conferir no primeiro estorno de compra parcelada.
- **Código da cobrança no nome do lugar.** A categoria sugerida tira a palavra de 5 ou 6 letras e números do fim do nome, vista nos avisos de dois lugares. **[SUPOSIÇÃO]** Ela muda a cada cobrança: só há um aviso real de cada lugar. Conferir na próxima cobrança dos dois. A regra tem um custo: dois lugares que só diferem nessa última palavra, como duas lojas com um código de 5 letras e números no fim do nome, contam como um.
- **Projeção da fatura abaixo do costume.** No Mercado Pago, ela fica bem abaixo das faturas da planilha. **[SUPOSIÇÃO]** Faltam as parceladas de antes do app. Para conferir, comparar a fatura no app do banco com as compras no No Azul e lançar as que faltam, com as parcelas restantes.
  - As faturas abertas do Inter e do Nubank só têm as compras desde 13/12/2026, quando a captura começou, e o ciclo delas começou antes. Pôr o valor do banco quando fecharem.
- **Cashback do Mercado Pago.** A Function o lança como receita na subconta, no dia do aviso. **[SUPOSIÇÃO]** Ele entra no saldo do banco nesse dia, e o saldo inicial da subconta já tinha os avisados até a conferência. Comparar com o app do Mercado Pago depois do próximo cashback. Se diferir, "Conferir saldo", em Cadastros, acerta.
- **Limite usado do cartão.** O app conta a compra parcelada inteira, com as parcelas dos meses seguintes. **[SUPOSIÇÃO]** O banco faz igual, porque é a prática comum dos cartões. Para conferir, comparar o disponível com o app de cada banco, depois de lançar as parceladas de antes do app.
- **Resto da parcela.** A compra parcelada põe o resto dos centavos na primeira parcela. **[SUPOSIÇÃO]** Os bancos fazem igual. Para conferir, comparar com uma fatura real que tenha compra parcelada com valor que não divide por igual.
- **[SUPOSIÇÃO]** O plano gratuito do Meu Pluggy é para uso pessoal, mas os limites não foram confirmados. Confirmar ao abrir o C4.
