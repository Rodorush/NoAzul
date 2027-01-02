# CLAUDE.md

Regras de execução deste repositório. O que o projeto é está no [`README.md`](README.md). O estado corrente (o que existe, o ciclo aberto, o próximo passo) está em [`docs/estado.md`](docs/estado.md).

## Regras de produto

1. **O app se constrói pelo modelo dele, conta a conta, e não pelo da planilha.** A referência dos números é o saldo de cada conta no banco, pela conferência.
   - O app é onde se lança. A planilha do casal continua preenchida só para conferir, e sai de cena quando o C7 aprovar o No Azul em uso diário.
   - O histórico da planilha está na casa, até a véspera do uso diário. Ela não se importa de novo: o que está no app contaria duas vezes.
   - O projeto fecha só com o uso do usuário. Nenhum ciclo nem critério depende do segundo membro da casa.
2. **O fluxo de caixa trabalha com faturas de cartão, não compra a compra.** A compra capturada alimenta a fatura prevista sem pedir confirmação.
   - A compra cai na fatura que fecha depois dela, e a do dia do fechamento já vai para a seguinte. A compra parcelada põe uma parcela em cada fatura seguida.
   - A fatura fecha no dia do cartão, também no fim de semana e no feriado. No banco que só fecha em dia útil, como o Inter, o fechamento passa para o dia útil mais perto. Banco só entra nessa regra depois de visto nas faturas dele, e não pelo que o site diz.
   - A fatura vence no dia do cartão, ou no dia útil seguinte, e sai da conta de débito dele.
   - O valor da fatura é a soma das compras do ciclo até o casal pôr o valor do banco.
   - Os finais de um cartão dividem a mesma fatura, o mesmo limite e a mesma estimativa. A compra diz de qual final é, e a fatura soma cada um. No cartão com mais de um, quem lança à mão escolhe o final ou "Sem final", como no IOF e na anuidade. Na do push, ele vem do aviso e não se edita.
   - A fatura aberta entra no saldo projetado com essa soma mais a média por dia do cartão nos dias que faltam para o fechamento. A fatura que ainda não abriu e vence até o fim do mês seguinte entra do mesmo jeito, com a média no ciclo todo dela. A estimativa nunca é gravada, e a tela diz quanto do valor já foi gasto.
   - No cartão com limite, a fatura estimada para nele, descontadas as outras faturas que só se pagam do fechamento dela em diante, como as seguintes, com as parcelas. A que se paga antes devolve o limite. As compras ficam inteiras mesmo acima do limite.
   - A compra à vista que não se repete sai da média quando o casal a marca. Ela continua na fatura e no relatório, e só não puxa a estimativa.
   - A fatura abre a conta da estimativa: o que há até agora, as compras previstas, o que ainda deve entrar e a soma, com as compras de onde a média vem.
   - A compra que o banco ainda não cobrou é prevista. A de data futura é sempre assim: a feita já está no banco. A prevista entra no saldo projetado e no relatório, por cima da estimativa, e não no gasto, no limite usado nem na média. Passado o dia dela sem a cobrança, ela acompanha a fatura aberta até chegar ou o casal a apagar.
   - Da compra do aviso e da prevista que ela confirma fica uma só: a do aviso, com o nome, o dia e o valor do banco e com a categoria e a marca da média da prevista. Ela não conta duas vezes, e o estorno a acha.
   - A compra estornada antes de a fatura fechar aparece riscada e sai da soma. Depois de fechada, ela continua na fatura dela, e o estorno entra como crédito na que está aberta. O app grava só o dia do estorno na compra, nunca uma compra positiva.
   - O limite usado do cartão é o valor de toda fatura dele ainda não paga, com as parcelas dos meses seguintes. A estimativa não entra, e o crédito de estorno que passa das compras da fatura aberta abate as outras até ela fechar.
3. **Nada é obrigatório na entrada.** A categoria vem sugerida, e "sem categoria" é válido. Dos avisos do banco, só vai para a caixa de entrada o que o parser não reconheceu, o que não achou a conta ou o cartão, o estorno sem a compra, o Pix entre contas da casa sem uma conta certa do outro lado, o saque sem a conta Dinheiro, o que falhou na leitura por mais de 1 hora e o da Carteira do Google sem o aviso do banco da mesma operação.
   - A receita realizada sem categoria, de uma conta do fluxo de caixa ou sem conta, espera na caixa de entrada até ganhar uma, venha de onde vier, para não ficar esquecida. Ela já está lançada, e nada trava por ela. A despesa sem categoria só aparece na lista do mês.
   - O autocompletar do lançamento à mão preenche só o que a linha tocada mostra, e nunca o valor.
   - O casal dá nome ao lugar que veio do push, e o nome vale para tudo dele, na tela, na sugestão e no autocompletar. O texto do banco nunca muda: o estorno acha a compra por ele, e a tela o mostra no detalhe.
4. **O previsto nasce sozinho**, das recorrências. Valor variável sai da média ou da mediana do histórico.
   - A recorrência cai num dia fixo do mês, no N-ésimo dia útil, como o salário do quinto dia útil, ou a cada N semanas a partir de um dia, como a faxina a cada duas terças. Dia útil é de segunda a sexta, fora o calendário bancário da ANBIMA: os feriados nacionais, a segunda e a terça de Carnaval, a Sexta-feira Santa e Corpus Christi. Feriado municipal não entra.
   - Receita, despesa e transferência se repetem. A transferência recorrente é a do lançamento: De e Para, uma delas no fluxo de caixa, sem categoria.
   - O previsto nasce até o fim do mês seguinte, só com data de hoje em diante.
   - O aviso do banco com o valor de um previsto da mesma conta, até 10 dias antes ou depois, paga o previsto em vez de lançar outro. Com o valor parecido e o previsto que pode mudar, o app e a página perguntam. Com dois previstos à mesma distância, também.
   - No cartão, a compra do aviso confirma a prevista do mesmo cartão, final e valor, mas só até 3 dias antes ou depois: o cartão tem movimento demais para os 10. De 4 a 10 dias, ou com o valor parecido, a fatura pergunta. O nome nunca decide, porque o do banco costuma ser outro. A parcelada não se confirma pelo aviso, que não diz as parcelas: o casal a marca como feita.
   - O previsto já pago não volta a previsto com uma edição que começou antes. Por isso, no app, a edição que o mantém previsto espera o servidor e precisa de rede, ao contrário do resto do lançamento. Passar o realizado de volta a previsto, aberto já pago, é escolha do casal e vale.
   - O previsto e a recorrência dizem se o valor está confirmado. Sem a marca, ele pode mudar. A fatura só se confirma com o valor do banco.
5. **O fluxo de caixa soma as contas marcadas com "Fluxo de caixa".** Toda conta é `caixa` (na tela, "conta corrente": corrente, carteira) ou `investimento`, e tem a marca, que não depende do tipo. A conta corrente nasce marcada, o investimento nasce desmarcado, e a marca muda quando o casal quiser.
   - O saldo projetado soma só as contas marcadas, cada uma com o seu saldo, e o total é a soma delas. A conta desmarcada não paga despesa.
   - Patrimônio = o saldo de hoje de todas as contas, só com o realizado. A fatura do cartão não o abate. A conta sem conferência fica fora da soma, e a tela diz quantas são. O total é sempre a soma das linhas da tela, e todo caso de `casos/patrimonio.json` confere isso nos dois lados.
   - O dinheiro entra no fluxo de caixa ou sai dele só por transferência entre uma conta marcada e uma desmarcada. O aporte é saída, e o resgate é entrada.
   - Pix entre contas marcadas do próprio casal é transferência interna, não despesa nem receita, e não muda o total. Em "Todas", a linha dela vai sem sinal.
   - A subconta é um investimento dentro de uma conta corrente, como a caixinha na conta do banco. Toda tela diz o nome das duas, "Nubank › Caixa". O saldo e a marca são dela, e o saldo da mãe não a soma.
   - O cashback que o banco avisa entra na subconta marcada para ele, no máximo uma por conta corrente. Sem nenhuma, entra na conta corrente.
   - A receita e a despesa de uma conta desmarcada não aparecem no fluxo de caixa, no relatório nem nas sugestões de lugar. Só o saldo dela as mostra, no patrimônio e em Cadastros, e é neles que ele se confere.
   - O dinheiro em espécie é uma conta corrente sem banco. O saque é transferência para ela, e não despesa: a despesa é o que se gasta dela, lançada à mão.
   - O cartão só debita a fatura em conta corrente marcada.
   - Toda conta e todo cartão têm um titular, que é uma das pessoas da casa. A pessoa existe antes de ter conta no app, e o uid dela se liga quando ela entra.
6. **Saldo projetado do dia D** = Σ âncoras das contas do fluxo de caixa + Σ realizados depois da âncora + Σ previstos até D.
   - A âncora é o saldo conferido no fim do dia dela: o realizado com data até esse dia já está nela.
   - No fluxo do mês, o saldo anterior mais as linhas dá o saldo final. O que a conferência acha e nenhum lançamento explica é uma linha no dia dela, "Sem lançamento", que diminui quando se lança o que falta com data de até esse dia. O que uma conta já tinha antes da primeira conferência dela é outra linha, "Primeira conferência".
   - O realizado que não segue conferência nenhuma aparece no fluxo sem mover o saldo, e no quadro do relatório é a linha "Fora do saldo". É o de conta ainda sem conferência e o sem conta, quando falta a conferência de todas.
   - O mês parte do saldo final do anterior. O da primeira conferência parte do que se calcula dela para trás, e a tela diz isso: o que faltou lançar até ela fica dentro do saldo inicial.
   - O topo do fluxo de caixa mostra, no total e em cada conta, o saldo de hoje no banco e o do fim do mês à vista, que é o da última linha da lista. O do fim some quando é igual ao de hoje e nenhum previsto o move. Com previsto dentro, os dois ficam, mesmo iguais.
   - A cor de todo saldo diz se ele é real ou projeção: o real em verde ou vermelho, e a projeção em azul ou laranja. É projeção o saldo que tem um previsto dentro, mesmo o atrasado, e o do fim de um dia que ainda não acabou. O de uma linha da lista é o de depois dela, e por isso só um previsto o torna projeção. No quadro do relatório, quem diz é a coluna: só o realizado é real. O aviso do vermelho fica em vermelho se o banco já está negativo, e em laranja se ainda vai ficar.
   - O app avisa quando o total fica abaixo de zero de hoje até o fim do mês seguinte, com o valor e o dia. Conta a conta não há aviso: o dinheiro circula entre elas, e a que fica negativa se cobre com o saldo de outra. O aviso diz se o valor cabe na soma dos cheques especiais das contas.
   - O cheque especial é crédito, e não dinheiro da casa: ele não entra no saldo, na projeção nem no patrimônio, e o aviso continua a partir do zero.
7. **Categorias têm dois níveis: categoria e subcategoria**, as duas cadastradas pelo usuário. Exemplo: Transporte → Uber, Combustível, Pedágios.
   - O lançamento aponta para uma subcategoria ou só para a categoria.
   - A categoria muda de nível quando o casal quiser, e o que aponta para ela vai junto. A que tem subcategorias, mesmo arquivadas, não entra em outra: quem recusa é o app e a página, porque a regra do Firestore não consulta as filhas.
   - Duas categorias ativas não têm o mesmo nome, nem duas subcategorias ativas da mesma categoria, porque o relatório dividiria o gasto entre as duas. O mesmo nome vale em categorias diferentes, como "Manutenção" em Casa e em Transporte. Quem recusa também é só o app e a página.
   - Relatórios, médias e orçamento por categoria somam as subcategorias dela.
   - A sugestão automática propõe o nível mais fundo que o histórico sustenta.
8. **O relatório do mês soma as receitas e as despesas por categoria, com o previsto junto**, e cada coisa conta uma vez. O quadro que vai do saldo inicial ao final tem três colunas, o realizado, o confirmado e o projetado, e cada uma fecha sozinha.
   - Realizado é o que aconteceu. Confirmado é o realizado mais o previsto de valor confirmado. Projetado é o confirmado mais o que ainda pode mudar. Nos totais de receitas, despesas e resultado, o destaque é o confirmado, com o projetado embaixo. As categorias, a média e o mês a mês são do projetado.
   - O resultado do mês é igual às entradas menos as saídas do fluxo de caixa, sem as transferências. Todo caso de `casos/relatorio.json` confere isso nos dois lados.
   - A categoria com receita e despesa nos 12 meses até o que está na tela tem também o saldo, o do mês e o dos 12. Ele é sempre a receita menos a despesa que o relatório já mostra, sem conta nova.
   - Cada valor do quadro se abre na lista do que o forma, e a soma da lista é o valor. Todo caso com o fechamento confere isso nos dois lados. O saldo inicial e o final não são lista e não se abrem.
   - A compra no cartão conta na categoria dela, no mês em que a fatura é paga, e a parcelada, uma parcela em cada fatura. O crédito do estorno abate na fatura em que cai, e a compra riscada não conta.
   - Da fatura com o valor do banco, entra também a diferença para as compras. Da que ainda recebe compras, entra a estimativa, numa linha própria, porque não tem categoria.
   - A transferência não conta nas receitas, nas despesas nem no resultado, e o "Sem lançamento" também não. Os dois têm linha própria no quadro, que sempre fecha.
   - A média é a dos 12 últimos meses encerrados, sem o primeiro mês da casa, que começou no meio. Ela é a mesma em todo mês à frente. No mês que passou, é a dos 12 anteriores a ele.

## Convenções

- **Dinheiro em centavos, `Long`**, com sinal. Nunca `Double` ou `Float` para valor. Na página web, `number` inteiro, e divisão só pela `dividir` (`hosting/src/regras/centavos.ts`), que corta a fração como o `Long`.
- **Dia sem hora.** Na página web, o dia é o texto "AAAA-MM-DD" do Firestore, com a conta em `hosting/src/regras/dias.ts`. Nunca um `Date` no fuso do navegador, com uma exceção: o "hoje" sai do relógio do aparelho, pela `hojeNoAparelho` do mesmo arquivo.
- **Regra que existe no app e na página** (`hosting/src/regras/`) muda nos dois lados e em `casos/` na mesma mudança. O caso vem primeiro, numa casa inventada, com o resultado calculado à parte. Regra que nenhum caso exercita pode divergir sem aviso. O app lê tudo o que está em `casos/`.
- **Tela e regra nascem no app e na página na mesma entrega.** Nenhum dos dois fica com uma função que o outro não tem, fora o que só existe num lado por natureza, como a captura de push.
- **Dado financeiro real nunca entra no repositório**: planilha, notificações capturadas, extratos, nomes e valores da família.
  - Fixtures de teste são sintéticas ou anonimizadas.
  - Captura de tela que entra no repositório sai da demonstração do build debug (`app/src/debug/`), nunca da casa do casal.
  - Teste que precisa do dado real lê de `dados-reais/`, que o git ignora, e é pulado quando o arquivo não existe.
  - O repositório é público: o que entra num commit fica visível para qualquer pessoa, mesmo apagado depois.
- **Captura de push.** O app Android grava o texto bruto do que passa pela allowlist de pacotes. Fora a allowlist, descarta só o resumo de grupo, a notificação sem título nem texto e a repetição da mesma notificação, sem interpretar o texto. Toda interpretação fica na Cloud Function, para um banco que muda o texto ser corrigido sem reinstalar o app.
  - O `com.android.shell`, pacote do `adb shell cmd notification post`, entra na allowlist só no build debug.
  - Parser só para formato visto numa captura real, com a fixture sintética no formato dela.
- **Regras do Firestore** em `firestore.rules`, com teste em `firestore-tests/` na mesma mudança.
  - Coleção nova da casa nasce negada e abre no cartão que a cria, com teste.
  - O cliente não muda `memberIds`. Quem grava com credencial de admin não passa pelas regras: a Cloud Function, pelo Admin SDK, e os scripts `casa.mjs`, `planilha.mjs` e `capturas.mjs`, pela sessão da Firebase CLI.
- **Não copiar código do financerto-app.** Ele é AGPL-3.0, e este projeto é Apache-2.0. Ler para tirar ideias pode.
- **Web estático, sem renderização no servidor.** React + Vite no Firebase Hosting, sem Next.js. O web fica todo atrás de login e não precisa de SEO, e o backend são as Cloud Functions. Um servidor traria sessão com o Admin SDK e uma superfície de ataque a mais.
  - Nenhum dado da casa é gravado no navegador: o cache do Firestore é só em memória. O que se grava espera a confirmação do servidor.
  - Toda gravação da página passa pela transação de `hosting/src/casa/gravacao.ts`. A gravação comum do Firestore, sem rede, entra numa fila na memória: a tela a mostra como feita, e ela se perde ao fechar a aba.
  - "Não existe" só se diz com resposta do servidor. O cache vazio é falta de conexão.
  - O build testado é o publicado: nada de build, chave ou configuração só do teste. Endereço novo que a página chame entra no `Content-Security-Policy` do `firebase.json`, com o teste no navegador.
- **Logs** pela `io.github.rodorush:customlogs`, nunca `android.util.Log` direto. No web, só pelo `registrarFalha`, que põe no console o lugar e o código do erro. Nada de valor, texto de notificação ou e-mail em log.
- **Commits em PT-BR**, em Conventional Commits (`feat(captura): ...`, `fix(fluxo): ...`), terminando em `Refs: https://trello.com/c/<id>`.
- **KDoc em PT-BR** onde o comportamento não é óbvio pelo nome.
- **Marcador [SUPOSIÇÃO]** em tudo que não foi verificado, junto de como verificar.

## Quadro do projeto

Andamento, pontos, ciclos e horas ficam no quadro privado do Trello: https://trello.com/b/ph6OFop5. Operar pela skill `trello`: de dentro desta pasta o script escolhe o quadro `noazul` sozinho.

- Cada ciclo é uma sprint, com branch própria. A `main` recebe por PR (`gh pr create` e `gh pr merge --merge`).
- No máximo 2 cartões em `Em andamento`.
- **Teste no celular é do Claude**, pelo `adb`, antes de o cartão ir para `Em teste`. O comentário diz o que foi observado em cada passo. O usuário só entra no passo que só ele pode fazer. O aparelho e as receitas estão na skill `android-ambiente`.
- **Toda publicação tem versão**, uma tag `vX.Y.Z` na `main`, posta depois do merge e antes do build da página e do app: novidade sobe o `Y`, e só correção, o `Z`. A `v1.0.0` é a da aprovação do C7. O passo a passo está no `README.md`, em Publicar uma versão. O relatório da entrega diz o número, que é como o usuário sabe se está na versão certa.
- Cartão terminado vai para `Em teste` com comentário dizendo o commit e como testar. Só vai para `Concluído` com o OK do usuário, e nesse momento entram as horas dele.
- Ao fechar um ciclo, gravar os números em `docs/sprints/ciclo-N.md`.
- Nenhum segredo nem dado financeiro real entra em cartão.
