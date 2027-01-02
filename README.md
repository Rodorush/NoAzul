# No Azul — Fluxo de Caixa Doméstico

> Em que dia o dinheiro fica no azul, sem lançar tudo à mão.

[![Android](https://img.shields.io/badge/Android-API%2028%2B-3DDC84?logo=android&logoColor=white)](https://developer.android.com)
[![Kotlin](https://img.shields.io/badge/Kotlin-2.5.0-7F52FF?logo=kotlin&logoColor=white)](https://kotlinlang.org)
[![Jetpack Compose](https://img.shields.io/badge/Jetpack%20Compose-2026.09-4285F4?logo=jetpackcompose&logoColor=white)](https://developer.android.com/jetpack/compose)
[![Firebase](https://img.shields.io/badge/Firebase-BoM%2035.3-FFCA28?logo=firebase&logoColor=black)](https://firebase.google.com)
[![Material 3](https://img.shields.io/badge/Material-3-757575?logo=materialdesign&logoColor=white)](https://m3.material.io)
[![Licença](https://img.shields.io/badge/Licen%C3%A7a-Apache%202.0-blue)](LICENSE)

---

## Sumário

1. [Sobre o projeto](#sobre-o-projeto)
2. [Demonstração](#demonstração)
3. [Funcionalidades](#funcionalidades)
4. [Arquitetura](#arquitetura)
5. [Fluxo de dados](#fluxo-de-dados)
6. [Pré-requisitos](#pré-requisitos)
7. [Configuração e instalação](#configuração-e-instalação)
8. [Estrutura do repositório](#estrutura-do-repositório)
9. [Cloud Function](#cloud-function)
10. [Testes](#testes)
11. [Segurança e privacidade](#segurança-e-privacidade)
12. [Limitações conhecidas](#limitações-conhecidas)
13. [Roteiro](#roteiro)
14. [Licença](#licença)
15. [Autor](#autor)

---

## Sobre o projeto

Fluxo de caixa doméstico para um casal, no Android e no navegador. Responde em que dia o dinheiro fica no azul ou no vermelho, com lançamento automático a partir das notificações dos apps de banco e da Carteira do Google.

> Em desenvolvimento, com o MVP completo. O app Android faz login com Google e coleta as notificações dos apps de banco, e uma Cloud Function as lança: a compra no crédito vai para a fatura do cartão, e o débito e o Pix, para a conta. O app também lança à mão receitas, despesas e transferências, previstas e realizadas, e compras no cartão, que formam a fatura de cada cartão, gera o previsto das recorrências, mostra o fluxo de caixa do mês com o saldo linha a linha, no total e por conta, confere o saldo do banco e soma o patrimônio. Um script lê e confere a planilha do casal e a importa para a casa. A versão web mostra o fluxo de caixa do mês, lança, edita e apaga à mão, resolve a caixa de entrada, confere os saldos, sugere a categoria, completa a descrição com os lugares já usados, soma as receitas e as despesas por categoria, com o saldo da que tem as duas, mostra o patrimônio e tem os cadastros e as recorrências. O estado está em [`docs/estado.md`](docs/estado.md).

### A ideia

O app nasce de uma planilha de fluxo de caixa diário que funciona há anos, e mantém o raciocínio dela:

- **Partir do saldo real conferido.** O saldo de cada dia é o saldo atual mais o que ainda está **previsto** até aquela data. O que já foi **realizado** está no saldo do banco.
- **Cartão é uma linha de fatura.** As compras alimentam a fatura prevista sozinhas, e o fluxo de caixa trabalha com a fatura.
- **O fluxo de caixa é das contas marcadas.** Cada conta, corrente ou de investimento, entra no fluxo de caixa se tiver a marca "Fluxo de caixa": uma caixinha que paga as contas entra, e uma conta corrente parada fica fora. Todas compõem o patrimônio, e o dinheiro entra no fluxo ou sai dele por transferência (aporte e resgate).

Apps de finanças costumam exigir que tudo seja lançado à mão. Aqui, o objetivo é o contrário:

- a compra chega pelo push do banco;
- o previsto do mês seguinte nasce das recorrências;
- a categoria vem sugerida e nunca é obrigatória.

O app não copia o formato da planilha: ele trabalha conta a conta, e a referência dos números é o saldo de cada conta no banco. O histórico da planilha entra uma vez, no começo do uso diário. Dali em diante ela serve só para conferir, até sair de cena.

---

## Demonstração

As telas mostram uma casa inventada: pessoas, lojas e valores não são de ninguém.

| Fluxo de caixa | Fatura do cartão | Conferência |
|:---:|:---:|:---:|
| <img src="docs/screenshots/fluxo-de-caixa.png" width="240" alt="Fluxo de caixa de janeiro, com o aviso de que o saldo total entra no vermelho, cada conta com o saldo de hoje e o do fim do mês, os valores em verde ou vermelho e o saldo projetado em azul ou laranja, negativo na fatura e de volta ao positivo no salário, o confirmado em azul-claro, e o que ainda pode mudar, como a fatura fechada, em amarelo, com o cadeado ao lado do ✓"> | <img src="docs/screenshots/fatura.png" width="240" alt="Fatura do cartão com as compras separadas em dois finais, cada um com a soma dele, e, no primeiro, uma compra parcelada, a 2 de 10, uma estornada depois de a fatura fechar e uma com o nome dado pelo casal e o do banco embaixo"> | <img src="docs/screenshots/conferencia.png" width="240" alt="Conferência dos saldos, com cada campo já no saldo que o app espera e a diferença da conta que mudou"> |
| O saldo de hoje e o do fim do mês, o de depois de cada lançamento e o aviso de quando ele fica no vermelho | As compras que formam a fatura, com a soma de cada final do cartão, parcela, estorno e o nome dado ao lugar | O saldo de cada conta, já preenchido, e a diferença do que mudou |

| Caixa de entrada | Recorrências | Cadastros |
|:---:|:---:|:---:|
| <img src="docs/screenshots/caixa-de-entrada.png" width="240" alt="Caixa de entrada com dois avisos de banco, cada um com o motivo de não ter sido lançado e os botões Lançar e Descartar, e uma receita sem categoria, com o botão Escolher a categoria"> | <img src="docs/screenshots/recorrencias.png" width="240" alt="Lista de recorrências, com o dia do mês ou o dia útil, a conta, a categoria, o valor de cada uma e se ele está confirmado"> | <img src="docs/screenshots/cadastros.png" width="240" alt="Cadastro das contas, com duas contas correntes no fluxo de caixa, uma delas com cheque especial, e, abaixo de cada uma, a subconta de investimento dela, com o saldo"> |
| O aviso do banco que não virou lançamento sozinho | O que gera o previsto do mês seguinte | As contas, com a marca do fluxo de caixa e as subcontas |

| Relatórios | Uma categoria |
|:---:|:---:|
| <img src="docs/screenshots/relatorios.png" width="240" alt="Relatório de janeiro, com o quadro que vai do saldo inicial ao final, no realizado, no confirmado e no projetado, com o valor que se abre numa lista sublinhado, e as receitas do mês"> | <img src="docs/screenshots/relatorio-da-categoria.png" width="240" alt="A categoria Moradia por dentro, com o que cada subcategoria soma em janeiro e os lançamentos dela"> |
| O saldo realizado, o confirmado e o projetado no fim do mês, e para onde o dinheiro vai | O que há em cada subcategoria, embaixo do mês a mês |

---

## Funcionalidades

### Login
- No app, login com Google pelo Credential Manager e pelo Firebase Authentication.
- No navegador, a janela de login do Google. Quem é membro da casa vê o fluxo de caixa dela, e quem não é vê que a conta não está em nenhuma casa. O login fica salvo até o Sair.

### Versão
- O app mostra a versão na tela inicial, embaixo do Sair, e a página, embaixo do nome dela, em toda tela. Os dois publicados juntos mostram o mesmo número, que é o da tag do git ([Publicar uma versão](#7-publicar-uma-versão)).
- A aba do navegador aberta antes de uma publicação continua na versão antiga. Quando se volta para ela, a página avisa que há uma versão nova e oferece Recarregar. Ela não recarrega sozinha, para não perder o que está sendo digitado.

### Coletor de notificações
- Lê só as notificações dos apps de banco e da Carteira do Google listados em `captura/Allowlist.kt`. As dos outros apps são descartadas antes de o texto ser lido.
- Grava o texto bruto e o canal da notificação em `households/{hid}/captures`, sem interpretá-los. A maioria dos bancos manda a propaganda num canal próprio, e a Cloud Function a descarta por ele. Com o cache offline do Firestore, a captura feita sem rede sobe quando a conexão volta, e a casa sai do cache quando a consulta ao servidor falha por rede.
- Descarta o resumo de grupo, a notificação sem título nem texto e a repetição da mesma notificação, para a mesma compra não virar duas capturas. A repetição é a mesma notificação com o mesmo texto e a mesma hora: duas compras iguais no mesmo lugar viram duas capturas.

### Lançamento pelo push
- A [Cloud Function](#cloud-function) lê cada captura nova. A compra no cartão de crédito vira compra na fatura do cartão, à vista, e o débito, o Pix e a TED viram lançamento realizado na conta corrente do banco. O cashback entra na subconta marcada para ele ([Cadastros](#cadastros)) ou, sem nenhuma, na conta corrente.
- O cartão é o do banco do aviso com o final dele entre os finais do cartão. Sem final no aviso, como no Mercado Pago, é o único cartão ativo do banco. A compra guarda o final do aviso ou, sem ele, o único do cartão, e a [fatura](#faturas-do-cartão) soma cada final. A conta é a conta corrente ativa do banco, no fluxo de caixa ([Banco e finais](#cadastros)).
- A propaganda, o lembrete e o aviso sem dinheiro movido, como o da compra recusada, não lançam nada. O mesmo aviso do mesmo app em até 10 s é a repetição dele e também não lança.
- **Baixa no previsto:** o débito, o Pix e a TED com o valor de um previsto da mesma conta, até 10 dias antes ou depois, não viram outro lançamento. Eles pagam o previsto, que fica realizado no dia do aviso e mantém a descrição e a categoria.
  - De dois previstos assim, vale o mais perto. Com os dois à mesma distância, o aviso lança, e o casal escolhe no [Fluxo de caixa](#fluxo-de-caixa).
  - Com outro valor, o aviso também lança, e o fluxo de caixa oferece a baixa.
  - Se o aviso era de outra coisa, abrir o lançamento, voltar a Previsto e lançar o do aviso à mão.
- **Compra prevista no cartão:** a compra no crédito com o cartão, o final e o valor de uma [prevista](#faturas-do-cartão), até 3 dias antes ou depois, toma o lugar dela. Fica a compra do aviso, com o nome e o dia do banco, a categoria da prevista e a marca "Não contar na média", se ela a tinha.
  - De duas previstas assim, vale a mais perto. Com as duas à mesma distância, com o valor parecido ou de 4 a 10 dias de diferença, a compra entra, e a fatura pergunta.
  - Se o aviso era de outra compra, lançar a prevista de novo.
- **Pix entre contas da casa:** vira uma transferência só, com De e Para, e não receita nem despesa. A pessoa é reconhecida pelo nome completo do cadastro ([Cadastros](#cadastros)).
  - Quando os dois bancos avisam, com até 5 min entre um e outro, o segundo aviso fica como duplicado do primeiro.
  - Quando só um avisa, a outra conta é a única conta corrente ativa da outra pessoa. Se ela tem mais de uma, o aviso vai para a [Caixa de entrada](#caixa-de-entrada) e sai de lá se o do outro banco chegar.
  - O Pix de quem não tem outra conta no app veio de fora e continua receita ou despesa.
- **Saque:** o aviso do Bradesco vira uma transferência da conta dele para a conta Dinheiro. Com ela no fluxo de caixa, como toda conta corrente nasce, o total não muda. A conta Dinheiro é a conta corrente ativa sem banco ([Cadastros](#cadastros)). O que se gasta em espécie se lança à mão nela.
- A Carteira do Google repete o aviso do banco da compra e do Pix por aproximação e não lança: o aviso dela fica como duplicado do aviso do banco de mesmo valor. Ela pode chegar até 60 s antes do banco ou até 30 min depois, porque o celular às vezes a mostra com atraso. Quando ela cita o cartão do banco que avisa, como o do Nubank, o do Mercado Pago e o do Bradesco, pode chegar até 5 min antes, e só o aviso desse banco serve.
  - Ao pagar de novo por aproximação, ela às vezes reposta o aviso da compra anterior. O aviso repetido, de até 2 h depois do anterior, também fica como duplicado.
- **Estorno:** o aviso do Mercado Pago de que a loja devolveu o dinheiro não lança nada. Ele marca como estornada a compra do cartão com a mesma loja e o mesmo valor, a mais recente se houver mais de uma ([Faturas do cartão](#faturas-do-cartão)). Sem essa compra, como no estorno de uma parte do valor, ele vai para a [Caixa de entrada](#caixa-de-entrada).
- Os bancos com parser são Nubank, Inter, Mercado Pago, Bradesco e XP, nos formatos dos avisos que já chegaram. O aviso que nenhum parser entende, o que não acha a conta ou o cartão, o estorno sem a compra, o Pix da casa sem a outra conta certa, o saque sem a conta Dinheiro, o da Carteira sem o do banco e que não reposta outro dela, e o que falhou na leitura por mais de 1 hora vão para a [Caixa de entrada](#caixa-de-entrada).

### Caixa de entrada
- O aviso do push que não vira lançamento sozinho: o que nenhum parser reconhece (`naoEntendida`), o da Carteira do Google sem o aviso do banco e que não reposta outro dela, que também fica `naoEntendida`, e o reconhecido que não acha a conta, o cartão, a compra do estorno, a outra conta do Pix da casa ou a conta Dinheiro do saque (`semCadastro`). O que falhou na leitura por mais de 1 hora também fica `semCadastro`. O da Carteira e o do Pix da casa saem sozinhos quando o aviso do banco que faltava chega. Uma faixa no topo do fluxo de caixa diz quantos esperam e leva à caixa. Com a caixa vazia, a faixa não aparece.
- Cada aviso mostra o app, o dia e a hora, o título e o texto como chegaram e, no `semCadastro`, o que faltou, como "nenhum cartão ativo deste banco tem o final do aviso". O mais novo vem primeiro.
- **Lançar:** abre o formulário do lançamento com o dia do aviso, o título como descrição e o texto no topo, para ler o valor. Vale receita, despesa, transferência ou compra no cartão, como no lançamento à mão. O lançamento e a saída do aviso da caixa sobem juntos. O lançamento fica manual e se edita e se apaga como os outros.
- **Descartar:** para o aviso que não move dinheiro ou que já está lançado. O Desfazer o devolve à caixa na hora, como estava. O descartado se apaga em 30 dias.
- **Ler de novo:** no aviso sem a conta ou o cartão, depois de cadastrar o que faltava, no estorno sem a compra, depois de lançá-la no fluxo de caixa, e no que falhou na leitura. A Cloud Function lê o aviso de novo e o lança, com a marca "push", ou marca a compra como estornada.
- **Receita sem categoria:** depois dos avisos vêm as receitas realizadas que ainda não têm uma, como o Pix que chegou de alguém novo, a mais nova primeiro. Elas já estão lançadas e contam no saldo como as outras, e a faixa as conta à parte, como "2 avisos para ver e 1 receita sem categoria". Vale a de qualquer data, do push, lançada à mão ou da planilha (`caixadeentrada/ReceitasSemCategoria.kt` e, na página, `regras/receitasSemCategoria.ts`).
  - Se o lugar já teve uma categoria, a [sugerida](#fluxo-de-caixa) vem num botão, e um toque a grava. "Escolher a categoria" abre o formulário da receita, onde se escolhe outra, se cadastra a que falta ou se dá nome ao lugar.
  - Com uma categoria, ela sai da caixa. A que o fluxo de caixa não mostra, como o cashback numa subconta fora dele, e a prevista não entram.
- **No navegador:** a mesma caixa, com a mesma faixa e as mesmas ações, num painel ao lado ou, na tela estreita, na tela toda. Lançado um aviso, a tela volta à caixa, para o próximo.
  - Cada ação espera a resposta do servidor. Se ela falha, a tela diz por quê, e o aviso ou a receita continua na caixa.
  - Ler de novo tira o aviso da tela até a Cloud Function o ler. Ele volta se ainda faltar algo, e a página diz isso.
  - O aviso resolvido em outro aparelho com o formulário aberto não é lançado outra vez.
  - O que falta cadastrar se cadastra em [Cadastros](#cadastros), no menu do topo.

### Tela inicial
- Mostra o que falta liberar para o coletor funcionar (acesso a notificações, bateria e casa) e leva aos ajustes do sistema.
- Leva ao fluxo de caixa, aos relatórios, ao patrimônio e aos cadastros.

### Fluxo de caixa
- O fluxo de caixa de um mês, como a aba da planilha: os lançamentos em ordem de data, com as setas para o mês anterior e o seguinte. O previsto que ainda pode mudar fica em amarelo, como a célula prevista da planilha, o confirmado, em azul-claro, e o realizado, sem cor.
- **Saldo linha a linha:** a primeira linha é o saldo anterior, o do fim do mês anterior, e cada lançamento mostra embaixo do valor o saldo depois dele. No mesmo dia vêm os créditos e depois os débitos, cada grupo do menor valor para o maior. Em "Todas", a transferência entre contas do fluxo fica entre os dois.
- **Sem lançamento:** quando a conferência não bate com os lançamentos, a diferença é uma linha no dia dela, depois das outras. Ela diminui conforme se lança o que faltou, ou se põe a conta no lançamento que está sem, com data de até o dia dela: a conferência de hoje fica no dia de ontem, porque confere o saldo do fim dele. O que uma conta já tinha antes da primeira conferência dela, fora o que os lançamentos puseram nela, também tem uma linha, "Primeira conferência".
- **Cores:** o valor que entra fica em verde e o que sai, em vermelho. O saldo real segue as mesmas duas, e o que ainda é projeção fica em azul no positivo e em laranja no negativo. O saldo de uma linha é projeção desde que haja um previsto dentro dele, mesmo o atrasado, e o do fim de um dia que ainda não acabou também é, como o do fim deste mês. São as mesmas no app e na página, e não seguem o papel de parede do Android.
- **A coluna da planilha:** cada lançamento diz onde cairia na planilha. O previsto é "a receber" ou "a pagar", e o realizado, "recebido" ou "pago".
- **Transferência entre contas do fluxo:** em "Todas", ela não entra nem sai, e a linha diz "entre contas", com o valor sem sinal e na cor do texto. Com uma das contas escolhida, ela é a saída de uma ou a entrada da outra. O aporte e o resgate, com uma conta fora do fluxo, têm sinal e cor também em "Todas", porque mudam o total.
- **O valor do previsto:** cada previsto diz "pode mudar", como a conta de luz, ou "confirmado", como o aluguel. A escolha fica no lançamento e na recorrência, e passa dela para o previsto que ninguém editou. Sem escolha, o valor pode mudar. A fatura do cartão fica confirmada com o valor do banco.
  - O cadeado, na linha que diz "pode mudar", confirma o valor com um toque, só naquele lançamento. Ele grava só a marca e precisa de rede, como a baixa: o previsto que já foi pago, ou que mudou de valor em outro aparelho, fica como está, e a tela avisa. Na fatura fechada, ele grava a soma das compras como o valor do banco, e a que ainda recebe compras não o tem. A linha confirmada não tem o cadeado, e volta-se atrás no formulário, em "Pode mudar", ou na fatura, em "Voltar às compras".
  - O previsto confirmado conta como editado: mudar ou arquivar a recorrência não mexe mais nele.
- **Por conta:** no topo, "Todas" e uma entrada por conta ativa do fluxo de caixa, cada uma com o saldo de hoje no banco e o do fim do mês que está na tela, o mesmo da última linha da lista dela. O do fim não aparece quando só repetiria o de hoje: o valor é o mesmo, e nenhum previsto mexe na conta até lá. Trocar o mês muda só o do fim. O saldo de "Todas" conta também o que está sem conta, e por isso pode não ser a soma dos outros. Tocar numa conta mostra só os lançamentos dela, com o saldo dela. O lançamento sem conta aparece só em "Todas". Com uma conta escolhida, o lançamento novo já vem nela.
- **Faturas no topo:** depois das contas, um botão por fatura que ainda não foi paga e tem compra: a aberta de cada cartão e a que já fechou. A que fechou em zero e a de uma conta fora do fluxo não aparecem. Ele diz o dia em que ela sai da conta, o gasto até agora e quanto ela deve somar ao fechar, com a estimativa. O da que já fechou ou tem o valor do banco diz só o que falta pagar. O toque abre as compras dela, em qualquer mês que esteja na tela.
- **Menor saldo:** acima do mês, uma linha diz o menor saldo do total das contas, de hoje até o fim do mês seguinte, com o valor e o dia. Se ele entra no vermelho num dia e piora depois, a linha diz os dois. Ela só diz que o saldo já está no vermelho quando o do banco é negativo: o previsto de hoje e o atrasado ainda não saíram dele. Ela fica em vermelho nesse caso e em laranja quando o saldo ainda vai ficar negativo. Tocar nela abre o total no mês do menor saldo.
  - Com [cheque especial](#cadastros) em alguma conta do fluxo, a linha no vermelho diz também se o pior saldo cabe nele ou em quanto passa. Vale a soma dos cheques especiais, e o aviso continua a partir do zero.
  - É só do total, porque o dinheiro circula entre as contas: a que fica negativa num dia se cobre com o saldo de outra. Com uma conta escolhida, a linha é a mesma.
  - Vale o saldo do fim do dia, com o previsto atrasado e as faturas projetadas. O período não muda com o mês que está na tela.
  - Sem nenhuma conferência não há aviso, porque falta o saldo de onde partir.
- Com o celular deitado, o topo da tela rola junto com a lista.
- Em "Todas", a transferência entre contas do fluxo aparece e não muda o saldo, porque sai de uma e entra na outra. O realizado que não segue conferência nenhuma, como o sem conta quando o caixa todo não foi conferido, também não o muda depois da primeira conferência.
- **Conta fora do fluxo:** a receita e a despesa dela, como o cashback, não aparecem na lista, nos relatórios nem nas sugestões de lugar. Só o saldo dela as mostra, em [Cadastros](#cadastros).
- Cada mês parte do saldo final do anterior, e a conferência de um mês não muda os que já acabaram. No mês da primeira conferência, o saldo anterior é calculado dela para trás, pelos lançamentos, e a tela diz isso. O mês que acabou antes dela fica sem saldo.
- Com a tela aberta de um dia para o outro, o "hoje" vira sozinho, no app e no navegador, e a projeção das faturas, o saldo e as cores vão junto. O mês à vista continua o mesmo.
- **Lançar à mão:** receita ou despesa, com valor, data, descrição, previsto ou realizado, conta do fluxo de caixa e categoria. A data sugerida é a de hoje, com qualquer mês à vista. A conta e a categoria são opcionais, e as categorias vêm em ordem alfabética, cada uma seguida das subcategorias dela. Sem conta, o lançamento conta no caixa como um todo, como na planilha. O status começa pela data: futuro é previsto. O realizado é o que já está no banco, então não tem data futura. O tipo "Cartão" lança uma compra, que vai para a fatura do cartão ([Faturas do cartão](#faturas-do-cartão)).
  - **Lugares já usados:** com 2 letras na descrição do lançamento novo, aparecem até 4 lugares do histórico, cada um com o tipo, a conta ou o cartão, com o final se ele tem mais de um, e a categoria. O mesmo lugar tem uma linha por forma de pagar. O toque preenche o que a linha mostra, De e Para na transferência inclusive, e nunca o valor. A conta e a categoria escolhidas à mão ficam quando a linha não mostra outras. Quem grava é o Salvar (`sugestao/LugaresConhecidos.kt` e, na página, `regras/lugaresConhecidos.ts`).
  - A busca acha também o meio da palavra, sem diferença de acento nem de maiúscula. Vêm antes os nomes que começam com o digitado e, entre eles, o usado há menos tempo.
  - Contam as compras no cartão e os lançamentos com categoria, de qualquer data, e os sem categoria dos últimos 90 dias. A fatura e o que nasceu de recorrência ficam de fora.
  - **Nova categoria:** o botão embaixo do campo Categoria cadastra uma categoria ou uma subcategoria por cima do formulário, que fica com o que já foi digitado e com ela escolhida. Vale em todo lugar que abre esse formulário: o lançamento novo, o gravado, a compra, os relatórios e a caixa de entrada.
- **Transferência:** de uma conta para outra da casa, com De e Para no lugar da conta e da categoria. É um lançamento só, que mexe nas duas contas, e não é receita nem despesa.
  - As duas contas são diferentes, e pelo menos uma é do fluxo de caixa. A outra pode ser de qualquer tipo, e a conta fora do fluxo aparece com "(fora do fluxo)".
  - O Pix entre contas do fluxo sai de uma e entra na outra, e o total não muda. O aporte, para uma conta fora do fluxo, tira do total, e o resgate põe.
  - Na lista, a linha mostra "De → Para". Numa conta, ela aparece com o lado dela: "a pagar" ou "pago" na conta de onde o dinheiro sai, e "a receber" ou "recebido" na conta onde ele entra.
  - Com uma conta escolhida no topo, o De da transferência nova já vem nela.
- **Realizar:** o ✓ marca o previsto como realizado, sem abrir o formulário. O previsto de data futura foi pago adiantado e passa para hoje. O atrasado mantém a data, porque o caso comum é marcar depois o que foi pago no dia.
- **Dar baixa:** a linha do push perto de um previsto parecido mostra um botão, como "Dar baixa em Luz de 12/01?". Um toque paga o previsto com o dia e o valor do aviso, e a linha do push sai. O aviso oferece Desfazer, que devolve os dois.
  - Parecido é o da mesma conta e do mesmo tipo, receita ou despesa, até 10 dias antes ou depois, com o valor até 30% diferente. O previsto confirmado só aceita o valor igual (`lancamento/Baixa.kt` e, na página, `regras/baixa.ts`).
  - Cada previsto aparece numa linha só: na de valor igual e, sem ela, na do dia mais perto.
  - A categoria é a do previsto. Sem ela, fica a do lançamento do push.
  - A baixa precisa de rede. Sem conexão, ou com o previsto já pago em outro aparelho, nada é gravado, e o app e a página avisam.
- **Apagar:** o lançamento feito à mão ou vindo do push se apaga, e o aviso oferece Desfazer.
- **Previsto da recorrência:** nasce das [Recorrências](#recorrências), com a marca "recorrente", e se realiza, se edita e se apaga como o lançado à mão. O botão de repetir, na barra, leva às recorrências.
- **Lançamento do push:** vem do aviso do banco ([Lançamento pelo push](#lançamento-pelo-push)), realizado, com a marca "push". Aqui mudam só o nome do lugar e a categoria: o valor e a data são os do aviso. Ele se apaga, com Desfazer.
- **Nome do lugar:** o banco às vezes manda um nome que não lembra o lugar. No formulário do que veio do push, compra no cartão inclusive, o campo "Nome do lugar" dá outro, que vale para tudo o que já veio e o que ainda vier dele (`sugestao/NomesDosLugares.kt` e, na página, `regras/nomesDosLugares.ts`).
  - O nome dado aparece no fluxo de caixa, na fatura, nas sugestões, na caixa de entrada, na conferência e nos relatórios. O do banco continua gravado como chegou e aparece no detalhe, como "push: JOTASILVA", para conferir com o app do banco.
  - O campo vazio, ou com o texto do banco, tira o nome. Ele tem até 60 caracteres.
  - O aviso sem o lugar tem um texto igual para todos, como a TED do Bradesco, que só diz o banco de origem. O nome dado a um deles vale para todos.
  - O lançado à mão, o importado, a transferência e a fatura ficam com a descrição deles.
- **Categoria sugerida:** o lançamento sem categoria, de um lugar que já teve uma, mostra a que o app sugere num botão, como "Transporte › Uber?". Um toque a grava, e sem ele nada muda. Com duas ou mais à vista, o topo da lista diz quantas são, e o toque abre a janela com o dia, a descrição, o valor e a categoria de cada uma. Elas abrem marcadas, e só as marcadas são aceitas. No formulário, o botão só preenche o campo, e o Salvar grava.
  - O lugar é a descrição, sem diferença de acento nem de maiúscula, e sem o que os bancos põem em volta do nome: o `DL*` ou `MP*` no começo, o `* PENDING` ou o código da cobrança no fim e a palavra repetida (`sugestao/SugestaoDeCategoria.kt` e, na página, `regras/sugestaoDeCategoria.ts`). O texto do banco e o nome que o casal deu são o mesmo lugar, e dois lugares com o mesmo nome também.
  - Valem os 5 usos mais recentes do lugar que têm categoria, somando os lançamentos e as compras no cartão. Se todos estão na mesma subcategoria, ela é a sugerida. Se estão em subcategorias diferentes da mesma categoria, só a categoria. Se estão em categorias diferentes, nada.
  - O que entra e o que sai aprendem separados. A categoria arquivada não é sugerida.
  - A transferência e a fatura ficam sem sugestão. O previsto da recorrência também, até ser realizado: a categoria dele vem da recorrência.
- **Caixa de entrada:** com aviso do push ou receita sem categoria à espera, uma faixa abaixo da conferência diz quantos são e leva à [Caixa de entrada](#caixa-de-entrada).
- **Lançamento da planilha:** vem do import ([Ler e importar a planilha](#4-ler-e-importar-a-planilha)), com a marca "planilha". Ele espelha a planilha. Aqui muda só a categoria. Data, valor e status se corrigem na planilha, e o import seguinte os traz. Ele não se apaga pelo app.
- O valor fica em centavos, com o sinal do lado do caixa: a receita entra positiva, e a despesa e a fatura, negativas. A transferência é gravada na conta do lado do fluxo de caixa, com a outra em `contraConta`, e o valor leva o sinal dessa conta: o aporte é negativo, e o resgate, positivo (`lancamento/Transferencia.kt`).
- Sem rede, o lançamento já aparece na lista e sobe quando a conexão volta. A edição do previsto que continua previsto é a exceção: ela espera o servidor com o formulário aberto e, sem rede, não é gravada.
- O previsto pago com o formulário aberto, pelo aviso do banco ou em outro aparelho, continua pago. Salvar e Apagar não gravam nada, o formulário diz por quê e fica aberto com o que foi digitado. Aberto de novo, já pago, ele volta a previsto se o casal quiser.
- O segundo toque de um toque duplo não vale se o primeiro mudou o que está debaixo do dedo, no app e no navegador, para não gravar o que ninguém escolheu.
- **No navegador:** a mesma tela, com os mesmos números, ao lado dos [Relatórios](#relatórios), do [Patrimônio](#patrimônio), das [Recorrências](#recorrências) e dos [Cadastros](#cadastros) no menu do topo: as contas com o saldo de hoje e o do fim do mês, os avisos, o mês e a fatura. O que muda no celular aparece sem recarregar.
  - O botão Adicionar, o clique na linha, o cadeado, o ✓, a baixa e o Desfazer fazem o mesmo que no app, com as mesmas regras para o que veio do push e da planilha. O lançamento novo vem com a data de hoje ou, noutro mês, com o dia 1 dele.
  - Na tela larga, a lista é uma tabela, e o formulário e a fatura abrem num painel ao lado. Na estreita, a linha é como a do app, o painel ocupa a tela, e o Voltar do aparelho fecha um por vez.
  - O clique fora do painel não fecha o formulário, para não perder o que foi digitado. Fecham o Cancelar, o Esc e o Voltar.
  - Salvar espera a resposta do servidor, e o formulário só fecha com ela. Sem internet, nada é gravado, nem depois que ela volta: a tela diz isso, e o que foi digitado continua lá. Se a resposta não chega em 10 s, a tela diz que não dá para saber se salvou, e salvar de novo não duplica.
  - O que foi apagado em outro aparelho com o formulário aberto não volta ao salvar. Editado nos dois ao mesmo tempo, vale o último que salvar. O estorno que o aviso do banco marca com a compra aberta aparece no formulário e fica, se você não mexeu nele.
  - A categoria sugerida e os lugares já usados são os mesmos do app. Na lista de lugares, as setas escolhem, o Enter preenche, e o Esc fecha só a lista. Depois de uma gravação sem resposta, o formulário não oferece lugares.
  - Aceitar uma sugestão grava só a categoria e não troca a que alguém acabou de pôr em outro aparelho. Na janela das sugestões, a que falha não segura as outras, e a tela diz quantas ficaram sem confirmação.
  - Nada aparece antes de o servidor responder por toda a casa, para não mostrar um saldo pela metade.

### Faturas do cartão
- **Compra no cartão:** o botão de adicionar tem o tipo "Cartão", com cartão, valor, data, descrição, parcelas e categoria opcional. A compra não vira linha do fluxo de caixa: a linha é a fatura do cartão.
- **Final do cartão:** no cartão com mais de um [final](#cadastros), a compra à mão diz de qual é, e o Salvar espera a escolha. "Sem final" é para o que não vem de um deles, como o IOF e a anuidade. O único final do cartão entra sozinho na compra nova, e trocar o cartão limpa o que foi escolhido. A compra já gravada mostra o campo em todo cartão com final, e a que ficou sem um continua assim até se escolher. O final que saiu do cadastro continua nas compras dele (`fatura/FinalDoCartao.kt` e, na página, `regras/finalDoCartao.ts`).
- **A fatura da compra:** a que fecha depois dela. A compra do dia do fechamento já vai para a fatura seguinte. O formulário mostra o vencimento da fatura em que a compra entra.
  - Depois de salvar, a compra nova, ou a que mudou de fatura, tem um aviso quando não está na aberta, com a fatura em que ela caiu e o vencimento dela.
- **Compra prevista:** a que o banco ainda não cobrou, como a anuidade com data marcada. A compra tem o Status do lançamento: a de data futura começa em Previsto, e a feita já está no banco, então não tem data futura. A prevista não tem estorno.
  - Na fatura, as previstas vêm num grupo próprio, depois das compras feitas, com o dia esperado. Elas entram no "ao fechar", no saldo projetado e no relatório, e não no "até agora", no limite usado nem na média.
  - Elas somam por cima da estimativa. A assinatura que já se repete no cartão puxa a média, e a prevista dela contaria de novo: marcar as compras dela com "Não contar na média".
  - Passado o dia sem a cobrança chegar, a prevista continua na fatura aberta, e passa para a seguinte quando ela fecha, até ser confirmada ou apagada.
  - Quando o aviso do banco chega com o mesmo valor, ele a confirma sozinho ([Lançamento pelo push](#lançamento-pelo-push)). Com o valor até 30% diferente, como na cobrança em dólar, ou até 10 dias antes ou depois, a compra do aviso mostra na fatura um botão, como "É a prevista Anuidade de 15/12?". Um toque deixa só a do aviso, com a categoria e a marca da média da prevista, e o aviso oferece Desfazer. Vale também para a compra lançada pela [Caixa de entrada](#caixa-de-entrada) (`fatura/CompraPrevista.kt` e, na página, `regras/compraPrevista.ts`).
  - A parcelada, e a que o banco não avisou, se marcam à mão: abrir a prevista, pôr o dia da cobrança e Realizado.
- **Fechamento em fim de semana ou feriado:** a fatura fecha no dia do cartão assim mesmo, como no Nubank e no Mercado Pago. No Inter, que só fecha em dia útil, o fechamento passa para o dia útil mais perto: o do sábado vai para a sexta, e o do domingo, para a segunda. Quem diz é o banco escolhido no cadastro do cartão.
- **Vencimento:** no dia do cartão, no mês do fechamento se o vencimento vem depois dele, e no mês seguinte se não. O dia 31 cai no último dia do mês mais curto. O vencimento fora de dia útil passa para o dia útil seguinte, pelo mesmo calendário das recorrências.
- **Parcelas:** a compra parcelada põe uma parcela em cada fatura seguida, com o resto dos centavos na primeira. A parcelada que já corria antes do app entra com as parcelas que faltam e a data de hoje.
- **A linha da fatura:** "Fatura" e o nome do cartão, no vencimento, na conta de débito do cartão, prevista, com "fecha em" ou "fechada em". O valor é a soma das parcelas do ciclo e muda sozinho com a compra nova. O ✓ marca a fatura já fechada como paga, como os outros previstos.
- **A fatura aberta é projetada:** a que recebe as compras de hoje entra no saldo com a soma das compras, as previstas e a média por dia do cartão nos dias que faltam, de amanhã até a véspera do fechamento. A linha diz "projetada", quanto já foi gasto e quanto há em previstas.
  - A média é a das compras à vista do cartão nos últimos 60 dias, ou desde a primeira que veio do push, se ela for mais recente. Sem nenhuma do push, vale a primeira de todas. A lançada à mão com data de antes dessa não entra na média, para uma compra esquecida não a baixar. A parcelada fica de fora, porque as parcelas dela já estão nas faturas, e a estornada também.
  - **Fora da média:** a chave "Não contar na média", no formulário da compra à vista, é para a que não se repete, como um conserto ou a última parcela de uma compra de antes do app. A compra continua na fatura e no relatório, com "fora da média" no detalhe, e só deixa de puxar a estimativa.
  - Com menos de 14 dias desde essa primeira compra, a fatura vale só a soma das compras.
  - A linha da fatura que ainda não fechou não tem o ✓ nem o cadeado, mesmo sem projeção ou com o valor do banco: a compra que entra até o fechamento ficaria fora do valor pago. Para pagar antes de fechar, abrir a fatura, marcar Realizado e salvar: a data passa para hoje, e o valor é a soma das compras ou o do banco.
  - No dia do fechamento, a fatura volta à soma das compras, e a seguinte passa a ser a aberta.
- **A fatura que ainda não abriu também é projetada**, se vence até o fim do mês seguinte: a média por dia vezes os dias do ciclo dela, mais as parcelas e as previstas já lançadas nela.
- **A estimativa para no limite do cartão**, se ele está cadastrado, porque o banco recusa a compra que passa dele. O crédito a mais que o banco às vezes oferece na hora da compra, ela não prevê. Descontam do limite as previstas e as outras faturas do cartão que só se pagam do fechamento dela em diante, como as seguintes, com as parcelas. A que se paga antes, como a anterior na maioria dos cartões, devolve o limite a tempo. Quando ela para, a média por dia vem com "até o limite do cartão", na fatura e no relatório. As compras que já passam do limite continuam inteiras na fatura, sem mais estimativa.
- **Tocar na fatura** mostra o fechamento, o vencimento, a conta de débito, a soma das compras e as compras, com a parcela e a categoria de cada uma. A compra sem categoria mostra a sugerida, como no [Fluxo de caixa](#fluxo-de-caixa). Tocar numa compra a abre para editar ou apagar, com Desfazer. Com compras de mais de um final, elas vêm separadas por ele, cada grupo com a sua soma, e as sem final ficam por último. Os grupos somam o que a fatura soma, e a fatura, o limite e a estimativa continuam um só por cartão. A compra do push tem a marca "push", e nela mudam só o [nome do lugar](#fluxo-de-caixa), a categoria, o estorno e a marca da média.
- **Do "até agora" ao "ao fechar":** a fatura projetada abre com a conta dos dois números do topo do fluxo de caixa: as compras até agora, as previstas, a estimativa até a véspera do fechamento, com a média por dia e os dias que ela conta, e a soma delas. O crédito de estorno que passa das compras entra nela com o sinal dele, e a soma para no zero: o que sobra não vai para a fatura seguinte. A estimativa é também a última linha das compras. Tocar nela mostra de onde a média vem: as compras que entraram, da maior para a menor, quanto somam e em quantos dias. Tocar numa delas a abre, para marcá-la como fora da média.
- **Setas ‹ ›:** no alto da fatura, em volta do mês em que ela vence, levam à anterior e à seguinte do mesmo cartão. O mês sem compra, sem valor gravado e sem projeção se pula. Com uma mudança por salvar, elas travam.
- **Limite:** no cartão com o limite cadastrado, a fatura diz o limite, quanto dele está usado e quanto resta. O usado é a soma de tudo o que está em fatura ainda não paga, com as parcelas dos meses seguintes e o valor do banco onde houver. A estimativa e a compra prevista não contam, porque ainda não foram gastas.
- **Compra estornada:** a que o aviso do banco ou a chave "Estornada", no formulário da compra, marca com o dia do estorno.
  - Se a fatura dela ainda não tinha fechado nesse dia, a compra aparece riscada e sai da soma.
  - Se já tinha, o banco cobra a compra nessa fatura: ela continua lá, com o dia do estorno, e a fatura aberta no dia do estorno ganha a linha "Estorno" e o nome da loja, com o valor positivo.
  - Na parcelada, a regra vale para cada parcela, e o crédito junta as já cobradas.
  - A fatura que os estornos zeram fica no fluxo de caixa, sem o ✓ nem o cadeado.
- **Valor do banco:** trocar o valor da fatura e salvar grava a fatura com ele. Daí em diante, a compra nova, o estorno do ciclo e a projeção não mudam mais a fatura, e o formulário mostra quanto as compras somam. "Voltar às compras" apaga o valor gravado e oferece Desfazer. Se a soma das compras já é o valor do banco, a chave "É o valor do banco", ou o cadeado na linha dela, grava a fatura com ela. Mudar só a data também pede o valor do banco ou a chave, porque a fatura gravada fica confirmada.
- O cartão arquivado continua com as faturas das compras dele.

### Saldo conferido
- No topo do fluxo de caixa, cada conta do fluxo mostra, em "hoje", o que o app espera no banco, e "Todas", a soma delas. Embaixo fica o dia da última conferência: o da conta escolhida ou, em "Todas", o da conferida há mais tempo. A conta escolhida que tem cheque especial diz também o valor dele e quanto está disponível: o saldo de hoje mais o cheque. A conta do fluxo que ainda não foi conferida aparece num aviso.
- **Conferir todas:** em "Todas", um campo por conta ativa do fluxo de caixa, com o nome dela. O campo já vem com o saldo que o app espera, e o casal muda só o que o banco mostra diferente. Tocar no campo marca o valor todo, para o próximo dígito o trocar. Antes de gravar, o app mostra a diferença de cada conta que mudou e a do total. A diferença é o que falta lançar ou marcar com ✓. O saldo negativo vai com o "-" na frente, que o botão "+/−" do campo põe e tira.
  - Salvar confere todas as contas, também as que ficaram como vieram. O campo em que ninguém mexeu acompanha o lançamento que chega com a tela aberta.
  - A conta que nunca foi conferida vem vazia. O Salvar só habilita com todos os campos preenchidos, e a conta zerada vai com 0. Conferir de novo no mesmo dia troca os saldos daquele dia.
- **Conferir uma conta:** com uma conta escolhida no topo, o Conferir pede só o saldo dela, e as outras ficam como estão.
  - Embaixo do campo aparecem os realizados sem conta desde a última conferência de todas, menos os do dia dela que ela já descontou. O que é da conta conferida já está no saldo do banco e conta duas vezes no total até ganhar a conta. Tocar nele abre o formulário, e o saldo digitado fica.
  - A lista não trava o Salvar. O de até ontem se corrige ao ganhar a conta depois. O de hoje, só na conferência seguinte da conta, e por isso ele ganha a conta antes de salvar.
- O realizado sem conta entra no total, fora dos campos. Quando ele explica a diferença de uma conta, o total bate, e basta dar a conta a ele.
- **No navegador:** a mesma conferência, pelo botão Conferir, com as mesmas diferenças.
  - O clique fora fecha o painel só enquanto nada mudou.
  - Os saldos são gravados todos juntos, ou nenhum. Se a gravação falha, a tela diz por quê, e o que foi digitado continua lá.
  - Se a conta que se confere sai do fluxo de caixa em outro aparelho, a tela diz isso e não salva.

### Patrimônio
- O saldo de hoje de todas as contas da casa, aberto pela tela inicial do app e pelo menu da página. No topo ficam o total, o que está no fluxo de caixa e o que está fora dele.
- As contas correntes e os investimentos vêm em listas separadas, cada uma com a sua soma. Cada linha tem o nome da conta, o da mãe na subconta, o dia da última conferência e se ela está no fluxo de caixa. O total é sempre a soma das linhas.
- **O que conta:** o saldo conferido de cada conta mais o que se realizou nela depois disso, até hoje. O previsto não conta. O aporte e o resgate mudam o fluxo de caixa, e não o patrimônio.
- **O que não conta:** a fatura do cartão e o cheque especial. A conta que nunca foi conferida fica fora da soma, e a tela diz quantas são.
- Tocar numa conta fora do fluxo de caixa abre o "Conferir saldo" dela, o mesmo de [Cadastros](#cadastros). A conta do fluxo se confere no [fluxo de caixa](#saldo-conferido).
- O que se realizou sem conta, ou numa conta do fluxo ainda sem conferência, fica na linha "Sem conta". A conta arquivada aparece enquanto tiver saldo.

### Relatórios
- No app, pelo botão da tela inicial ou pelo do topo do fluxo de caixa. No navegador, na tela Relatórios do menu, com os mesmos números. Mostram um mês: como ele fecha, do saldo inicial ao final, as receitas, as despesas e o resultado, e uma linha por categoria, da maior para a menor, com a média dos meses anteriores ao lado. Embaixo de cada título vem a pergunta que ele responde, como "Quanto ganhamos a mais do que gastamos neste mês?", no resultado. No app, o mês começa no de hoje. No navegador, é o mesmo do fluxo de caixa.
- **Como o mês fecha** (`fluxo/FechamentoDoMes.kt` e, na página, `regras/fechamentoDoMes.ts`): um quadro com o saldo inicial das contas do fluxo de caixa, as receitas, as despesas, as transferências e o saldo final, em três colunas: o realizado, o confirmado e o projetado. Cada coluna inclui a anterior, e as linhas dela sempre somam o saldo final. Os três valores ficam lado a lado enquanto couberem, e senão um embaixo do outro.
  - A linha "Sem lançamento" é a diferença que as conferências do mês acharam e nenhum lançamento explica. Ela fica fora do resultado, porque não se sabe se é receita, despesa ou transferência.
  - A linha "Fora do saldo" é o que se lançou sem mover o saldo: sem conta, ou numa conta ainda sem conferência, quando nunca houve a de todas. Vem com o sinal trocado, porque tira do quadro o que o saldo não tem.
  - Sem conferência antes do mês, o saldo inicial é calculado, e não há como saber o que falta lançar até a primeira. A tela diz isso.
  - O realizado parte da última conferência e soma só o que aconteceu. Num mês à frente, ele é o saldo de hoje.
  - O confirmado soma também o previsto de valor confirmado, com a fatura que tem o valor do banco.
  - O projetado soma também o que ainda pode mudar: o previsto sem a marca, a fatura sem o valor do banco e a estimativa dela. É o saldo final do fluxo de caixa.
  - O saldo inicial muda de uma coluna para outra quando há previsto de antes do mês, e a tela diz isso.
  - O mês que acabou antes da primeira conferência não tem saldo, e a tela diz isso.
- **O que forma cada valor do quadro** (`relatorio/ItensDoFechamento.kt` e, na página, `regras/itensDoFechamento.ts`): tocar no valor sublinhado abre a lista dele, com o título "Despesas · Confirmado", o total em cima e os itens com o sinal do que fazem no saldo. A soma da lista é sempre o valor tocado.
  - Em Receitas e em Despesas vêm os lançamentos das contas e, depois, um grupo por fatura, com o subtotal, as compras, a diferença para o valor do banco e a estimativa.
  - Em Transferências vêm as que põem dinheiro no fluxo de caixa ou tiram dele, com a conta de onde sai e a para onde vai. Em Primeira conferência e em Sem lançamento, o dia e o valor de cada conferência. Em Fora do saldo, os realizados que não movem o saldo.
  - Tocar num lançamento ou numa compra abre o formulário. A fatura e a estimativa dela se abrem no fluxo de caixa.
  - O saldo inicial e o final não se abrem, e o valor sem nenhum item também não.
- **As receitas, as despesas e o resultado** mostram o confirmado em destaque. Quando há algo que pode mudar, o projetado vem embaixo. Os valores por categoria e o mês a mês são os projetados.
- **Cores:** as do fluxo de caixa. Nos saldos do quadro, o realizado é real, e o confirmado e o projetado são projeção. O resultado é projeção até o mês encerrar.
- **O que conta, uma vez só** (`relatorio/Relatorio.kt` e, na página, `regras/relatorio.ts`):
  - A receita e a despesa, no mês da data. O previsto soma junto, também o atrasado.
  - A compra no cartão, na categoria dela, no mês em que a fatura é paga. A parcelada conta uma parcela em cada fatura, com o resto dos centavos na primeira. O crédito do estorno abate na fatura em que cai, e a compra riscada não conta. A compra entra no confirmado quando a fatura tem o valor do banco.
  - A compra prevista no cartão, na categoria dela, só no projetado, no mês em que a fatura é paga. A fatura que já tem o valor do banco não a conta.
  - Da fatura com o valor do banco, a diferença para as compras feitas, na linha "Fatura sem compra lançada". Quando o banco cobra menos que as compras, a diferença é negativa.
  - Da fatura aberta e da que ainda não abriu, a estimativa do que falta comprar, na linha "Estimativa das faturas abertas". É a mesma do fluxo de caixa, e vai dando lugar às compras.
  - A transferência, com o aporte, o resgate e o saque, não conta: não é gasto nem ganho.
  - Assim, o resultado do mês é igual às entradas menos as saídas do fluxo de caixa, sem as transferências.
- **A média** é a dos 12 últimos meses que já acabaram, para ter uma vez cada gasto anual. Ela é a mesma em todo mês à frente, e no mês que passou é a dos 12 anteriores a ele. O primeiro mês da casa, que é o da primeira captura ou do primeiro lançamento da planilha, fica de fora, porque começou no meio.
- **Tocar numa categoria** mostra quanto ela somou no mês e em cada um dos 12 anteriores, quanto do mês ainda pode mudar, as subcategorias e os lançamentos e compras de cada uma. Tocar num deles abre o formulário, e a categoria escolhida ali muda o relatório na hora. Tocar num total mostra o mês a mês dele.
- **Saldo por categoria:** a categoria que tem receita e despesa, como a de um trabalho por fora, aparece também com o que entrou menos o que saiu, no mês e nos 12 meses até ele. Positivo é lucro, e negativo, prejuízo. Conta o projetado, como nas outras linhas, e a que só tem um dos lados nesses 12 meses não aparece. Tocar nela mostra o saldo de cada mês, o de cada subcategoria e os lançamentos, com o sinal do que fazem no saldo.
- A categoria sem nada no mês aparece com zero, se teve algo num dos 12 anteriores ou nos meses da média. A arquivada continua com o que já tem.

### Recorrências
- O salário, o aluguel, as contas de todo mês e o que se paga a cada tantas semanas, com valor, descrição e, opcionais, conta do fluxo de caixa e categoria, como no lançamento. O valor é fixo.
- **Transferência:** a que se repete, como a reserva de todo mês, tem De e Para no lugar da conta e da categoria, com uma das duas contas no fluxo de caixa. O previsto dela é uma transferência, com o sinal do lado do fluxo.
- **O valor do previsto:** "Confirmado" é o que não muda, como o aluguel, e "Pode mudar" é o que ainda se acerta, como a conta de luz. O previsto nasce com a escolha da recorrência.
- **O dia:** um dia fixo do mês, de 1 a 31, que no mês mais curto cai no último dia, ou o N-ésimo dia útil, de 1 a 23, como o salário do 5º dia útil. Dia útil é de segunda a sexta, fora os feriados nacionais e os dias sem expediente bancário (a segunda e a terça de Carnaval, a Sexta-feira Santa e Corpus Christi), como no calendário da ANBIMA. No mês com menos dias úteis, vale o último.
- **A cada tantas semanas:** de 1 a 4, a partir de um dia, como a faxina a cada duas terças. O previsto cai sempre no mesmo dia da semana, contado desse começo, e o mês tem quantos couberem nele.
- **O previsto nasce sozinho:** com o fluxo de caixa ou os relatórios abertos no app, ou a página aberta em qualquer tela, cada recorrência ativa grava o previsto até o fim do mês seguinte, só com data de hoje em diante, porque o que já passou está no saldo do banco. O mês que já nasceu não nasce de novo, nem depois de o previsto dele ser apagado.
- **Mudar a recorrência** leva junto o previsto de data futura que ninguém editou. Se o dia novo já passou no mês, o previsto fica no dia dele, recebe o resto da mudança e dali em diante conta como editado. O previsto editado, o realizado e o de data passada ficam como estão. Mudar o intervalo ou o começo da de semanas, ou trocar entre o mês e as semanas, apaga o previsto que ninguém editou, e o novo nasce a partir do começo escolhido. O editado e o realizado ficam, e o novo pode cair na mesma semana de um deles. Junto volta o que tinha sido apagado à mão, se o dia dele continua valendo. Salvar precisa de rede: sem conexão, a tela avisa, e nada é gravado.
- **Arquivar** apaga o previsto de data futura que ninguém editou, e **reativar** o devolve. Junto volta o previsto do mês corrente e do seguinte que tinha sido apagado à mão.
- A recorrência numa conta que saiu do fluxo de caixa não gera e aparece na lista com aviso.
- Nada se apaga: a recorrência arquivada sai da lista e volta pela chave "Mostrar arquivadas".
- **No navegador:** a mesma lista e o mesmo formulário, com as mesmas recusas, na tela Recorrências do menu. O previsto nasce logo depois de salvar. Se a recorrência muda em outro aparelho com o formulário aberto, arquivar e reativar não desfazem essa mudança.

### Cadastros
- Pessoas, contas, cartões e categorias da casa, numa aba cada, com criar, editar e arquivar. Nada se apaga: o item arquivado sai da lista e volta pela chave "Mostrar arquivados".
- **Pessoa** é titular de contas e cartões. Ela existe antes de entrar no app, e o uid dela se liga pelo script ([Criar a casa do casal](#3-criar-a-casa-do-casal)). A lista mostra quantas contas e cartões ativos cada pessoa tem e se ela já entrou no app. O nome completo, opcional, é o que os bancos escrevem nos avisos, e é por ele que o Pix entre contas da casa vira transferência. Acento e maiúscula não importam.
- **Conta** é conta corrente (caixa) ou investimento. O tipo não muda depois de criada.
- **Subconta:** a conta de investimento pode ficar dentro de uma conta corrente, como a caixinha na conta do banco. Na lista ela vem logo abaixo da mãe, e nas outras telas leva o nome das duas: "Nubank › Caixa". O saldo e a marca do fluxo de caixa são dela, e o saldo da mãe não a soma. A subconta entra numa conta ou sai dela quando o casal quiser.
- **Dinheiro:** o dinheiro em espécie é uma conta corrente sem banco, e é nela que o saque cai. Com mais de uma conta corrente sem banco, o saque cai na do titular da conta de onde ele saiu, se for uma só. Na conferência, o saldo dela é o que há na mão.
- **Fluxo de caixa:** a chave da conta diz se o saldo dela entra no fluxo de caixa, qualquer que seja o tipo. A conta corrente nasce marcada, e o investimento, desmarcado; até ser tocada, a chave da conta nova acompanha o tipo escolhido. A marca muda quando o casal quiser, menos na conta que debita a fatura de um cartão ativo, que fica no fluxo. A lista mostra "no fluxo de caixa" nas contas marcadas.
- **Saldo da conta fora do fluxo:** a lista mostra o saldo de hoje dela, se ela já foi conferida, e o formulário tem "Conferir saldo", que pede o saldo do banco como a conferência de uma conta do fluxo de caixa.
- **Cashback:** a chave "Recebe o cashback" da subconta diz que é nela que entra o cashback avisado pelo banco da conta corrente dela. Só uma subconta ativa de cada conta corrente a tem. Com duas contas correntes do mesmo banco, cada uma com a sua, vale a da que está no fluxo de caixa. Sem nenhuma, o cashback entra na conta corrente.
- **Cheque especial:** opcional, só na conta corrente, é até quanto o banco cobre a conta negativa. É crédito, e não dinheiro da casa: não entra no saldo nem na projeção. Ele diz quanto há disponível na conta e se o saldo no vermelho cabe nele.
- **Cartão** tem titular, dia de fechamento e de vencimento, e a conta corrente do fluxo de caixa onde a fatura é debitada.
- **Banco e finais:** a conta e o cartão dizem o banco, opcional, e o cartão diz os finais, os 4 últimos dígitos de cada cartão da mesma fatura, como o físico e o virtual. São eles que ligam o aviso do banco à conta e ao cartão, e a compra diz de qual final é. O banco do cartão também diz se a [fatura](#faturas-do-cartão) só fecha em dia útil. O mesmo final não se repete em dois cartões ativos do mesmo banco. O banco do cartão novo vem do da conta de débito até ser escolhido.
- **Limite do cartão:** opcional, é o limite total que o banco dá. Com ele, a [fatura](#faturas-do-cartão) diz quanto resta.
- **Categoria** tem dois níveis: a subcategoria fica sob uma categoria de primeiro nível. Em "Dentro de", a categoria vira subcategoria de outra, e a subcategoria troca de categoria ou volta a ser uma. O que já aponta para ela vai junto, e os relatórios dos meses passados também. A que tem subcategorias, mesmo arquivadas, só entra em outra depois que elas saírem, porque não há terceiro nível.
  - Duas categorias ativas do mesmo nível não têm o mesmo nome, sem diferença de acento, maiúscula ou espaço: o relatório dividiria o gasto entre as duas. O mesmo nome vale em categorias diferentes, como "Manutenção" em Casa e em Transporte. Arquivar uma nunca é recusado.
- No app, sem rede, o cadastro já aparece na lista e sobe quando a conexão volta. Se o servidor recusar, o item volta ao que era, e a tela avisa.
- **No navegador:** as mesmas quatro abas, com os mesmos campos e as mesmas recusas, na tela Cadastros do menu. O que se cadastra ali já vale no fluxo de caixa, sem recarregar.
  - Voltar ao fluxo de caixa, pelo menu ou pelo Voltar do aparelho, mantém o mês e a conta escolhidos. O Voltar fecha antes o formulário aberto.
  - Salvar, arquivar e restaurar esperam a resposta do servidor. Sem internet, nada muda, nem depois que ela volta, e a tela diz isso.
  - Arquivar e restaurar gravam só isso: o que foi digitado no formulário não vai, e o que mudou em outro aparelho fica.
  - Se a resposta não chega, o cadastro pode já existir: o tipo da conta trava, e salvar de novo não duplica.

### Casa do casal
- Os dados do casal ficam numa "casa" no Firestore, e só os membros dela leem e escrevem. A casa nasce por script admin ([Criar a casa do casal](#3-criar-a-casa-do-casal)).

### Leitura e import da planilha
- Lê as abas mensais da planilha de fluxo de caixa (`.xlsx`) e devolve a âncora de saldo e os lançamentos de cada mês, com status previsto ou realizado ([Ler e importar a planilha](#4-ler-e-importar-a-planilha)).
- Confere cada aba contra a própria planilha: as somas das colunas e o saldo acumulado da última linha.
- Grava na casa os lançamentos das abas até o mês corrente. Importar de novo atualiza o que mudou na planilha, sem duplicar.

O que vem depois está no [Roteiro](#roteiro).

---

## Arquitetura

| Parte | Pasta | Tecnologia |
|---|---|---|
| App Android | `app/` | Kotlin, Jetpack Compose, Material 3, Koin, Firestore com cache offline, Firebase Auth |
| Backend | `functions/` | Cloud Function de 2ª geração em TypeScript, no Node 22, com o Admin SDK |
| Web | `hosting/` | React, Vite e TypeScript, estático no Firebase Hosting, com Firebase Auth e Firestore |
| Regras do Firestore | `firestore.rules`, `firestore-tests/` | Regras de segurança, testadas no emulador com `@firebase/rules-unit-testing` |
| Scripts | `scripts/` | Node, sem dependências. Os que gravam na casa usam a sessão da Firebase CLI |

- **Captura no app, interpretação no backend.** O app grava o texto bruto, e o parser de cada banco roda numa Cloud Function. Quando um banco muda o texto do aviso, a correção é um deploy, sem reinstalar o app. Pelo mesmo motivo, a lista dos canais de propaganda de cada banco fica no servidor: o usuário não desliga nada no celular.
- **Compartilhamento.** Os dados ficam numa "casa" no Firestore, e só os membros dela leem e escrevem. A casa nasce por script admin: o app ainda não cria casa nem convida.
- **Open Finance.** No C4, o Meu Pluggy confere e completa o que o push captou.

---

## Fluxo de dados

```
Push do app de banco
        │
        ▼
NotificationListenerService (app Android)
  • só os pacotes da allowlist
  • descarta o resumo de grupo, a vazia e a repetição
        │  texto bruto, status "nova"
        ▼
Firestore: households/{hid}/captures
        │
        ▼
Cloud Function interpretarCaptura (parser por banco)
  • propaganda, aviso sem dinheiro e repetição: não lançam
  • Carteira do Google: duplicada do aviso do banco de mesmo valor, ou do aviso dela que ela reposta
  • não entendido, sem a conta ou o cartão, estorno sem a compra, ou Carteira sem par: caixa de entrada, que lança à mão
  • compra no crédito ──► households/{hid}/purchases, e o estorno marca a compra que já está lá
        │  débito, Pix, TED e cashback
        ▼
Firestore: households/{hid}/transactions      ◄── lançamento à mão, no app e na página
        │                                     ◄── import da planilha (scripts/planilha.mjs)
        │                                     ◄── previsto das recorrências (households/{hid}/recurrences)
        ▼
Saldo projetado → fluxo de caixa              ◄── faturas, das compras em households/{hid}/purchases
        ▲
Firestore: households/{hid}/anchors           ◄── conferência conta a conta, no app e na página
```

O saldo projetado do dia D soma as âncoras de saldo das contas do fluxo de caixa, os realizados depois da âncora e os previstos até D. A âncora é o saldo conferido no fim do dia dela, e o realizado com data até esse dia já está nela. O motor desse cálculo está em `fluxo/SaldoProjetado.kt`, e o fluxo do mês linha a linha, em `fluxo/FluxoDoMes.kt`:

- Vale a âncora mais recente de cada conta do fluxo e a do caixa todo. O lançamento sem conta, ou de conta sem âncora própria, segue a do caixa todo.
- O previsto entra na data dele, mesmo atrasado. O realizado entra só com data depois da âncora que ele segue.
- O aporte, de uma conta do fluxo para uma de fora, é saída, e o resgate é entrada. A transferência entre contas do fluxo soma zero.
- O saldo é o do fim de cada dia. O menor saldo do período vem com a data, e no empate vale o primeiro dia. O aviso do fluxo de caixa sai dele, no total, em `fluxo/MenorSaldo.kt`.
- Numa conta só, vale a âncora dela e o que cada lançamento move nela, com a transferência que chega com o sinal trocado. A âncora do caixa todo e o lançamento sem conta ficam de fora, e a conta sem âncora própria não tem saldo só dela.
- O fluxo do mês parte do saldo projetado no fim do mês anterior, com as âncoras de até lá, e, da primeira âncora em diante, a última linha de cada dia tem o saldo projetado do dia. No dia de uma âncora, o que falta para chegar a ele vira a linha da diferença. A primeira âncora de uma conta entra antes, menos o que os lançamentos já moveram na conta seguindo a do caixa todo.
- No mês da primeira âncora, o saldo anterior é o dela menos os lançamentos do mês até o dia dela, com os sem conta, mesmo sem a âncora do caixa todo.

A âncora nasce da conferência, no app (`fluxo/Conferencia.kt`) ou na página (`hosting/src/regras/conferencia.ts`), e fica em `households/{hid}/anchors`, uma por conta por dia, com o id `conta-{id}-AAAA-MM-DD`, e a do caixa todo com o id `caixa-AAAA-MM-DD`:

- **O que o app espera em cada conta** é a última âncora dela mais os realizados dela com data depois da âncora, até hoje. O previsto não entra, porque ainda não está no banco. O total é o saldo projetado de hoje sem os previstos.
- **A conferência grava a âncora da conta no fim de ontem:** o saldo informado menos o que os realizados de hoje movem nela. Assim o realizado de hoje entra no saldo, lançado antes ou depois da conferência.
- **A âncora do caixa todo guarda o que não tem âncora própria**, como o lançamento sem conta. Só a conferência de todas a grava, junto com as das contas, num lote só, com o oposto do que os realizados de hoje sem âncora própria movem, quase sempre zero. O realizado sem conta de até ontem já está nos saldos informados, e o de hoje em diante entra no total.
- **A conferência de uma conta grava só a âncora dela.** Ela não diz se o lançamento sem conta já está no saldo das outras. Por isso a do caixa todo não anda, e o realizado sem conta desde ela continua no total.
- A âncora do caixa todo que veio antes, da planilha ou de uma conferência de campo único, perde a vigência na primeira conferência de todas.

O previsto das recorrências nasce pelo `recorrencia/Recorrencias.kt`, e a recorrência fica em `households/{hid}/recurrences`:

- **O previsto é um lançamento** em `transactions`, com o id `{recorrência}-AAAA-MM` ou, na de semanas, `{recorrência}-AAAA-MM-DD`, e o campo `recorrencia`, que aponta para ela e não muda. O id fixo impede o mesmo previsto de nascer duas vezes.
- **O dia** está em `regra` (`fixo`, `util` ou `semanas`) e `dia`, que é o dia do mês, o N do dia útil ou o número de semanas. Só a de semanas tem o `inicio`, "AAAA-MM-DD". A transferência, e só ela, tem a `contraConta`, como no lançamento.
- **`valorConfirmado`**, no lançamento previsto e na recorrência, só existe quando é `true`. Sem o campo, o valor pode mudar. O ✓ o tira, e a fatura não o tem: ela se confirma ao ser gravada com o valor do banco.
- **`geradoAte`** guarda o último mês gerado. A geração segue nos meses depois dele, até o seguinte ao de hoje, e grava o novo `geradoAte` junto, numa transação que cria só o previsto que ainda não existe. Assim o mesmo mês gerado em dois aparelhos, o app e a página incluídos, não sobrescreve o previsto editado nem o realizado.
- **Salvar a recorrência** é outra transação: relê no servidor a recorrência e o previsto já gerado e grava ela e o previsto que segue a mudança. O previsto intocado é o igual ao que a versão gravada gera com o mesmo id. Assim o previsto que outro aparelho realizou não volta a previsto. O `geradoAte` volta ao mês anterior ao de hoje só ao reativar, na troca do intervalo ou do começo da de semanas e na troca entre o mês e as semanas, para o previsto apagado renascer.
- O dia útil sai de `recorrencia/DiasUteis.kt`, com os feriados móveis calculados a partir da Páscoa.

A fatura de cada cartão nasce pelo `fatura/Faturas.kt`, e a compra fica em `households/{hid}/purchases`:

- **A fatura que é a soma das compras não é gravada.** O app a calcula das compras e dos cartões e a junta aos lançamentos antes do saldo projetado, como um previsto na conta de débito do cartão. A compra que a Cloud Function grava entra do mesmo jeito.
- **A projeção da fatura aberta e das próximas** sai do `fatura/ProjecaoDaFatura.kt` a cada leitura e muda só o valor que vai para o fluxo de caixa. O formulário e o que se grava continuam na soma das compras.
- **A fatura gravada** fica em `transactions`, com o id `fatura-{cartão}-AAAA-MM`, do mês do vencimento, e o campo `cartao`. Ela nasce do ✓, do cadeado ou do valor do banco e toma o lugar da soma das compras. O id fixo deixa uma fatura por cartão por mês, mesmo com os dois celulares gravando.
- **O valor da compra** é a compra inteira, negativo como a despesa, e a parcela sai da divisão pelo número de parcelas.
- **O nome do lugar** fica à parte, em `households/{hid}/places`, um documento por lugar, com a chave que se compara (`lugar`) e o `nome`. O id é a chave em base64 de URL, para o mesmo lugar ter um nome só. A compra e o lançamento continuam com o texto do banco, que é por onde o estorno acha a compra.
- **O estorno** é só o dia dele, no campo `estornadaEm` da compra, que mantém o valor. O app compara esse dia com o fechamento da fatura de cada parcela e decide se a risca ou se a devolve como crédito.
- **O final** do cartão fica no campo `final` da compra, com os 4 dígitos, e só existe na que tem um. A parcela e o estorno ficam no final da compra deles.
- **A compra fora da média** tem o campo `foraDaMedia`, que só existe quando é `true` e só na compra à vista. O dia dela continua contando para o começo do histórico.
- **A compra prevista** tem o campo `prevista`, que só existe quando é `true` e só na lançada à mão. Confirmá-la apaga esse documento e leva a categoria e o `foraDaMedia` dele para a compra do aviso, os dois juntos: na Cloud Function ou, com o toque na pergunta, por uma transação do app ou da página.

---

## Pré-requisitos

- **Android SDK** com a plataforma 37, a do `compileSdk`.
- **JDK no `JAVA_HOME`** para o Gradle. O do Android Studio, na pasta `jbr`, serve.
- **Projeto Firebase próprio**, com o login Google ativo em Authentication e o Firestore criado.
- **Para os testes das regras e o script da casa:**
  - Node 20 ou mais novo.
  - [Firebase CLI](https://firebase.google.com/docs/cli).
  - Java 21 ou mais novo, que o emulador do Firestore exige.
- **Para o leitor da planilha:** Node 22 ou mais novo, pelo `node --test` com glob.
- **Para a Cloud Function:** Node 22, a Firebase CLI e o projeto no plano Blaze, que as Cloud Functions exigem.
- **Para a página web:** Node 22.12 ou mais novo, a Firebase CLI e o Java 21 dos emuladores. O `npm ci` avisa que o `firebase` pede Node 24, o que só vale para quem o executa no Node: aqui ele roda no navegador.

---

## Configuração e instalação

### 1. Firebase

1. Registrar no projeto um app Android com o pacote `br.com.rodorush.noazul` e o SHA-1 da chave que assina o build. Para o debug: `keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android`.
2. Baixar o `google-services.json` **depois** de ativar o login Google, para ele trazer o client OAuth web, e salvar em `app/`. O git ignora o arquivo.
3. Criar o `local.properties` na raiz com o `sdk.dir` do Android SDK. O git também o ignora.

### 2. Build e instalação

- `./gradlew test`: testes unitários.
- `./gradlew installDebug`: instala no aparelho conectado.

Num clone em `/mnt/c` operado pelo WSL com o Android SDK do Windows, rode pelo Windows: `cmd.exe /c "gradlew.bat test < NUL"`. O `< NUL` impede que o daemon do Gradle prenda o terminal do WSL.

### 3. Criar a casa do casal

Sem a casa, o coletor descarta as notificações, e a tela inicial do app avisa. A casa nasce pelo script `scripts/casa.mjs`, depois que cada membro entra uma vez no app ou na página web. O uid de cada um está em Authentication, no console do Firebase.

O script precisa da Firebase CLI logada (`firebase login`) com uma conta dona do projeto. Ele grava com a sessão dela, por cima das regras, e não usa chave de conta de serviço. O projeto é o `default` do `.firebaserc`, ou o de `FIREBASE_PROJECT`. O script acha o firebase-tools pelo `firebase` do `PATH`, ou na pasta de `FIREBASE_TOOLS_DIR`.

```bash
node scripts/casa.mjs criar <uid> [<uid>]             # cria a casa
node scripts/casa.mjs adicionar <hid> <uid>           # põe o segundo membro
node scripts/casa.mjs ligar <hid> <pessoaId> <uid>    # liga a pessoa da casa ao uid dela
```

O `ligar` vem depois de a pessoa ser cadastrada, no app ou na página, e o id dela está em `households/{hid}/people`, no console do Firebase. O uid tem de ser membro da casa. Um uid se liga a uma pessoa só, e a pessoa ligada não troca de uid.

**Fechar o cadastro de contas.** Sem isso, qualquer conta Google que faz login cria um usuário no Authentication, sem acesso a nada. Depois que os membros entrarem, ligar `client.permissions.disabledUserSignup` na [configuração do projeto](https://docs.cloud.google.com/identity-platform/docs/reference/rest/v2/projects/updateConfig), que vale também sem o Identity Platform. Quem já tem conta continua entrando. Para pôr outro membro, desligar, ele entra uma vez, e ligar de novo.

### 4. Ler e importar a planilha

A planilha de fluxo de caixa do casal é importada uma vez, no começo do uso diário, e traz o histórico. O script lê uma cópia dela em `dados-reais/`, que o git ignora, confere as abas e grava o histórico na casa.

```bash
node scripts/planilha.mjs dados-reais/planilha.xlsx [--regras <json>] [--json <saída>] [--hoje AAAA-MM-DD]
node scripts/planilha.mjs dados-reais/planilha.xlsx --casa <hid> [--gravar] [--ate AAAA-MM]
```

- **Abas lidas:** as de nome `MM-AAAA` ou `Resumo mês MM-AAAA`, com o cabeçalho Data, Descrição, A Receber, Recebido, A Pagar, Pago e S.Acumulado. As outras abas e as colunas a partir da H ficam de fora.
- **Âncora e status:** a linha 2 ("Saldo…") é a âncora do mês. O status sai dos valores, não da cor: é previsto quando há A Receber sem Recebido ou A Pagar sem Pago. Numa aba de mês anterior ao `--hoje`, o previsto que sobrou entra como realizado.
- **Âncora conferida:** a âncora já inclui todo realizado da aba, mesmo o de data depois da linha 2, porque o S.Acumulado soma só os previstos. Por isso ela vale como conferida no dia do último realizado da aba (`ancora.conferidaEm` no `--json`).
- **Saldo da planilha:** o `--json` traz, em `saldoPlanilha`, o S.Acumulado da última linha e o menor dele, com a data da linha, lidos sem calcular. É o gabarito do saldo projetado do app.
- **Tipo do lançamento:** a linha cuja descrição começa por `Cartão ` é fatura. A transferência para conta própria vem do arquivo de regras.
- **Erros:** data fora do mês da aba, cabeçalho diferente e soma ou saldo que não batem com a planilha param o script com código 1. A data errada se corrige na planilha.

O arquivo de regras fica em `dados-reais/planilha-regras.json`, lido sem `--regras`, porque traz descrições reais. O formato:

```json
{
  "transferencias": {
    "Reserva Viagem": { "destino": "Reserva Viagem", "tipo": "investimento", "banco": "Banco Y", "titular": "Bia" }
  }
}
```

O `--json` grava o resultado completo, com dado real: o destino é `dados-reais/`.

**Import para a casa.** Com `--casa`, o script compara os lançamentos das abas com os importados da casa e imprime, por mês, quantos são novos, quantos mudam, quantos ficam iguais e quantos saem. Nada é gravado sem `--gravar`. Ele grava com a sessão da Firebase CLI, como o script da casa ([Criar a casa do casal](#3-criar-a-casa-do-casal)), em `households/{hid}/transactions`.

- **Meses:** os das abas até o `--ate`, que por padrão é o mês de `--hoje`. A aba de mês futuro fica de fora. O mês que o casal fechar no app em paralelo com a planilha também fica de fora: passe no `--ate` o mês anterior a ele. O import avisa quando um mês importado já tem lançamento feito à mão, que é o sinal desse mês.
- **Só o que já aconteceu:** o previsto importado não se marca como realizado no app. O que ainda vai acontecer se cadastra como recorrência ou se lança à mão. Depois que o uso diário começa, importar de novo contaria duas vezes o que está no app.
- **Sem duplicar:** o id do importado sai do mês, da data e da descrição. Mudar na planilha o valor ou o status de uma linha atualiza o mesmo lançamento e mantém a categoria posta no app. Mudar a data ou a descrição troca o lançamento por outro. A linha apagada da planilha sai da casa, mas só nos meses importados.
- **Transferência:** a linha do arquivo de regras vira transferência para a conta da casa cujo nome e tipo são os do `destino` e do `tipo`. Ela precisa existir, ativa e única, antes do import.
- **Erros:** com erro em alguma aba do intervalo, ou sem a conta de uma transferência, nada é gravado.

### 5. Implantar a Cloud Function

```bash
cd functions && npm ci && cd ..
firebase deploy --only firestore
FUNCTIONS_DISCOVERY_TIMEOUT=120 firebase deploy --only functions
```

- **A ordem:** o Firestore vai primeiro, porque a regra que aceita a compra e o lançamento do push precisa estar no ar antes de o app recebê-los. O mesmo deploy aplica o `firestore.indexes.json`, que liga a política de TTL no campo `expiraEm` das capturas.
- **O predeploy** compila e roda os testes de `functions/`, e para sem publicar se um deles falha. O Cloud Build não compila de novo: o `gcp-build` vazio do `package.json` o impede ([documentação](https://cloud.google.com/docs/buildpacks/nodejs)).
- **A nova tentativa:** a `interpretarCaptura` tem `retry`, e a Firebase CLI pede confirmação no primeiro deploy com ele. Sem terminal interativo, ela para e pede `--force`.
- **O `FUNCTIONS_DISCOVERY_TIMEOUT`**, em segundos, dá tempo à Firebase CLI para carregar o código e ler as funções. Num clone em `/mnt/c` operado pelo WSL, a carga leva quase 30 s, e o prazo padrão é de 10 s.

**Reprocessar.** A Function lê a captura quando ela é gravada com o status `nova`. A captura de antes do deploy, a que um parser novo passa a entender e a que ganhou a conta ou o cartão que faltava se leem de novo pelo script, com a sessão da Firebase CLI, como o da casa:

```bash
node scripts/capturas.mjs reprocessar <hid> [--status nova,naoEntendida,semCadastro] [--desde AAAA-MM-DD] [--gravar]
node scripts/capturas.mjs relancar <hid> --id <captura>[,<captura>] [--gravar]
node scripts/capturas.mjs exportar <hid> [--saida <json>]
node scripts/capturas.mjs finais <hid> [--gravar]
```

O `reprocessar` mostra quantas capturas voltariam a `nova`, e nada muda sem `--gravar`. A captura lançada fica fora do padrão: voltando a `nova`, ela recria o que o casal apagou. A Function não troca o que já lançou. Para a captura lançada que ela passou a ler de outro jeito, o `relancar` apaga o que veio do push e volta a captura a `nova`, num lote só. Ele recusa a que o casal lançou à mão ou apagou, a do estorno e a que pagou um previsto, e avisa quando o lançamento tem categoria, estorno ou a marca da média, que se perdem. O `exportar` grava as capturas em `dados-reais/capturas.json`, a entrada do teste dos parsers com o dado real. O `finais` é para as compras de antes de o app guardar o final do cartão: põe o do aviso ou o único do cartão, e diz quantas ficam sem ele. Ele roda uma vez só, porque não distingue a compra antiga da que o casal deixou "Sem final" de propósito. Nada muda sem `--gravar`, e ele usa o parser compilado: antes, `npm --prefix functions run build`.

### 6. Rodar e publicar a página web

```bash
cd hosting && npm ci
npm run build && npm run emuladores    # a página pronta em http://127.0.0.1:5000, com os emuladores
npm run dev                            # em outro terminal: a página em http://localhost:5173, que se atualiza a cada mudança
```

- **A configuração do Firebase não fica no repositório.** A página a lê em `/__/firebase/init.json`, que o Hosting entrega. No emulador, ela é a de um projeto de mentira, `demo-noazul`, e a página se liga aos emuladores quando o projeto começa com `demo-`. O mesmo build serve ao teste e à publicação.
- **Antes da primeira publicação**, registrar um app web no projeto: `firebase apps:create web "<nome>"`. O login Google precisa estar ativo em Authentication, com o endereço do Hosting entre os domínios autorizados.
- **O endereço do login** está no `Content-Security-Policy` do `firebase.json`, em `frame-src`: num projeto próprio, trocar pelo `<projeto>.firebaseapp.com` dele.

```bash
firebase deploy --only hosting
```

O predeploy roda os testes unitários e o build, e para sem publicar se um deles falha. `firebase hosting:disable` tira a página do ar.

### 7. Publicar uma versão

A versão é a tag `vX.Y.Z` na `main`. Novidade aumenta o `Y`, e só correção, o `Z`. A tag vem antes de compilar, com a árvore limpa:

```bash
git switch main && git pull --ff-only
git tag -a v0.2.0 -m "v0.2.0" && git push origin v0.2.0
firebase deploy --only hosting
./gradlew installDebug
```

- **Se as regras do Firestore mudaram**, elas vão antes de tudo o que grava o campo novo, que é a página, o app, a Cloud Function e os scripts: `firebase deploy --only firestore:rules`. Sem isso, o servidor recusa o campo novo, e também qualquer mudança na compra ou no lançamento que já o tem, e, com uma coleção nova, a página inteira deixa de abrir, porque ela lê todas.
- **Se só a Cloud Function mudou**, a tag vem antes do deploy dela, e a página e o app não se publicam: eles continuam mostrando o número anterior.
- **O número sai do `git describe`** no build da página (`hosting/vite.config.ts`) e no do app (`app/build.gradle.kts`), e não se escreve em nenhum outro lugar.
- **O build fora de uma tag** mostra a última tag, quantos commits vieram depois e o commit, como `0.2.0-3-g1f22013`, ou só o commit, se não há tag. O `-dirty` no fim diz que havia mudança sem commit.
- **A publicação da página** põe no ar também o `versao.json`, que a aba aberta compara com a versão dela.

---

## Estrutura do repositório

```
NoAzul/
├── app/                          App Android
│   ├── src/main/java/br/com/rodorush/noazul/
│   │   ├── auth/                 Login com Google
│   │   ├── cadastro/             Pessoas, contas, cartões e categorias, com a validação
│   │   ├── captura/              Coletor e allowlist
│   │   ├── caixadeentrada/       Capturas pendentes e o que o casal faz com elas
│   │   ├── casa/                 Casa do casal no Firestore
│   │   ├── lancamento/           Lançamentos, a validação e o valor em reais
│   │   ├── fluxo/                Saldo projetado, menor saldo, fluxo do mês, conferência, patrimônio e âncoras
│   │   ├── fatura/               Compras no cartão, faturas e a validação da compra
│   │   ├── recorrencia/          Recorrências, dias úteis e a geração do previsto
│   │   ├── relatorio/            As receitas e as despesas do mês por categoria
│   │   ├── sugestao/             A categoria sugerida, o nome dos lugares e os que completam a descrição
│   │   ├── di/                   Módulos do Koin
│   │   └── ui/                   Telas em Compose
│   ├── src/debug/                Demonstração: o app com uma casa inventada, só no build debug
│   ├── src/test/                 Testes unitários (JUnit)
│   ├── src/testDebug/            Testes da demonstração
│   └── google-services.json      (não versionado)
├── functions/                    Cloud Function interpretarCaptura
│   └── src/
│       ├── index.ts              O gatilho em households/{hid}/captures
│       ├── processar.ts          A transação: duplicata, leitura e gravação
│       ├── classificar.ts        Canal, parser e valor: o que a captura é
│       ├── lancar.ts             O cartão ou a conta e o documento gravado
│       ├── baixa.ts              O previsto que o aviso paga e a compra prevista que ele confirma
│       ├── vizinhas.ts           A repetição do aviso, o par da Carteira do Google e o aviso que ela reposta
│       ├── transferencia.ts      O Pix entre contas da casa e o saque
│       ├── bancos.ts             Pacote, banco, canais de propaganda e parser
│       ├── parsers/              Um parser por banco
│       └── test/                 Testes, com o dado real e no emulador
├── hosting/                      Página web
│   ├── src/
│   │   ├── firebase.ts           A configuração, o cache só em memória e os emuladores
│   │   ├── sessao/               Login, busca da casa e a escolha da tela
│   │   ├── casa/                 Leitura da casa ao vivo, uma escuta por coleção, a gravação e a geração do previsto
│   │   ├── regras/               Saldo, faturas, menor saldo, saldo no banco, patrimônio, lançamento, recorrências, cadastros e relatório, com os mesmos resultados do app
│   │   ├── telas/                Uma tela por situação, com `fluxo/`, `relatorios/`, `patrimonio/`, `recorrencias/`, `cadastros/`, o formulário em `lancamento/` e o que elas usam em `comum/`
│   │   ├── versao.ts             A versão do build e a que está no ar
│   │   └── estilo.css            As cores do app, no claro e no escuro
│   ├── navegador/                Testes com navegador, nos emuladores
│   └── public/                   Ícone e robots.txt
├── casos/                        Casas inventadas com o resultado esperado, para o app e a página
├── firestore-tests/              Testes das regras, no emulador
├── scripts/
│   ├── casa.mjs                  Cria a casa, põe membros e liga a pessoa ao uid
│   ├── capturas.mjs              Exporta, reprocessa e relança as capturas da casa
│   ├── planilha.mjs              Lê e confere a planilha do casal e grava o histórico na casa
│   ├── planilha/                 Leitor de .xlsx, interpretação das abas, import e testes
│   └── lib/                      Cliente do Firestore pela sessão da Firebase CLI
├── docs/
│   ├── estado.md                 Estado do projeto e próximo passo
│   ├── screenshots/              Capturas de tela da Demonstração
│   └── sprints/                  Registro de cada ciclo fechado
├── gradle/
│   └── libs.versions.toml        Catálogo central de versões
├── firestore.rules               Regras do Firestore
├── firestore.indexes.json        TTL das capturas ignoradas
├── firebase.json                 Regras, índices, Function, Hosting e emuladores
├── .firebaserc                   Projeto Firebase padrão
├── dados-reais/                  (não versionado) dado real para testes locais
├── local.properties              (não versionado)
├── CLAUDE.md                     Regras de execução do repositório
├── LICENSE                       Apache License 2.0
├── NOTICE                        Nome e marca fora da licença
└── README.md
```

---

## Cloud Function

O backend mora em `functions/`, com runtime `nodejs22`. O ponto de entrada é `functions/src/index.ts`, compilado para `functions/lib/index.js`, que exporta a `interpretarCaptura`, de 2ª geração, um gatilho `onDocumentWritten` em `households/{hid}/captures/{id}`. Ela roda em `southamerica-east1`, a região do Firestore, e grava pelo Admin SDK, por cima das regras.

### interpretarCaptura

Roda a cada escrita numa captura e só segue quando a captura fica com o status `nova`: a gravação do coletor, a do `reprocessar` e a do "Ler de novo" na caixa de entrada, e nenhuma das dela. Numa transação (`functions/src/processar.ts`):

1. Relê a captura e para se ela já não está `nova`.
2. **Repetição** (`functions/src/vizinhas.ts`): procura a captura do mesmo pacote, com o mesmo título e o mesmo texto, de até 10 s antes. Achando, grava `duplicada`, com `duplicadaDe`. No empate do instante, vale a de menor id, e as duas chegam à mesma resposta. Os 10 s separam a Carteira do Google, que repete o aviso em até 1,2 s, de dois Pix iguais de verdade, feitos com 25 s entre eles.
3. **Leitura** (`functions/src/classificar.ts`), nesta ordem:
   - da Carteira do Google sai só o valor, na compra e no Pix por aproximação (o passo seguinte); a compra recusada é `informativo`; o aviso dela em outro formato vai para a caixa de entrada com valor e é `informativo` sem ele;
   - o pacote do `adb shell cmd notification post`, do build debug, é `ignorada`, com o motivo `teste`;
   - o canal de propaganda e o de lembrete do banco são `ignorada`, sem ler o texto;
   - o parser do banco reconhece a compra no crédito, o estorno, a compra no débito, a entrada e a saída;
   - o aviso sem valor em reais é `ignorada`, com o motivo `informativo`;
   - o resto é `naoEntendida`.
4. **Carteira do Google** (`functions/src/vizinhas.ts`): o aviso dela repete o do banco e nunca lança, porque não diz se a compra foi no crédito ou no débito. Ela procura o aviso de pagamento (compra ou Pix enviado) de app de banco com o mesmo valor, postado até 30 min antes dela ou até 60 s depois (5 min, se ela cita o cartão desse banco, como nos avisos reais do Nubank, do Mercado Pago e do Bradesco), que não seja repetição de outro do mesmo app, e fica com o mais próximo. O valor do aviso do banco sai do parser ou, no aviso que ele não entende, do primeiro valor em reais do texto. A entrada, o saque e o estorno que o parser reconhece não são pagamento e não entram. Cada aviso do banco tem no máximo uma captura da Carteira, e a que cita o cartão de um banco não serve ao aviso de outro.
   - Achando, a Carteira fica `duplicada`, com `duplicadaDe` apontando o aviso do banco.
   - Sem achar, ela procura outro aviso da Carteira com o mesmo texto, que diz o valor e o cartão, e o mesmo valor, de até 2 h de distância: a Carteira reposta o aviso da compra anterior quando se paga de novo por aproximação, às vezes com outro nome da loja. Achando, ela fica `duplicada` dele. O de antes serve com qualquer status, e o que foi postado depois e lido primeiro, só se já tem o aviso do banco.
   - Sem nenhum dos dois, ela fica `naoEntendida` e vai para a caixa de entrada.
   - O aviso do banco que chega depois, lançado, `semCadastro` ou `naoEntendida`, absorve na mesma transação a Carteira da janela que ficou sem par ou que ainda está `nova`, menos a que repete outra captura da Carteira em até 10 s. Ela vira `duplicada` dele e sai da caixa de entrada. Sem nenhuma, ele absorve a que ficou como reposta e cita o cartão dele: na segunda de duas compras iguais, a Carteira pode chegar antes do banco. No Pix entre contas da casa, a entrada que absorve o Pix enviado absorve também a Carteira dele.
5. **Estorno** (`functions/src/estorno.ts`): grava o dia dele em `estornadaEm`, na compra do cartão do banco com o mesmo valor e a mesma loja, sem diferença de caixa nem de acento, de até o dia do estorno, já cobrada e ainda não estornada. Vale a mais recente. A captura fica `lancada`, com o `lancamento` apontando para a compra, e não segue adiante.
   - Sem a compra, ela fica `semCadastro`, com o motivo `semCompra`.
   - A captura que já aponta para uma compra não marca de novo, nem outra: o estorno que o casal desmarcou no app não volta no reprocessamento. O mesmo vale para a que aponta para o previsto que pagou.
6. **Pix entre contas da casa** (`functions/src/transferencia.ts`): vale para a entrada e a saída cujo outro lado é uma pessoa da casa, pelo `nomeCompleto` dela ou porque o aviso diz que é o próprio titular. O nome com o CPF ou o CNPJ escrito dentro dele é o da conta de empresa, que não está no app, e não conta. Com o documento num campo à parte, só o CNPJ é de empresa.
   - Procura o par: o aviso de outro banco no sentido contrário, com o mesmo valor, de até 5 min antes ou depois, com os titulares das duas contas batendo com os nomes. Vale o mais próximo, e cada aviso tem um par só.
   - Com o par já lançado, a captura fica `duplicada` dele. Com o par ainda `nova` ou `semCadastro`, ela lança a transferência, e o par vira `duplicada` dela na mesma transação.
   - Sem par, a outra conta é a única conta corrente ativa, com banco, da outra pessoa. Com mais de uma, a captura fica `semCadastro`, com o motivo `contraContaAmbigua`. Sem nenhuma, ela segue como receita ou despesa.
   - A transferência é gravada como a do app: a `conta` é o lado do fluxo de caixa, a `contraConta` é o outro, e o valor leva o sinal da `conta`.
7. **Saque** (`functions/src/transferencia.ts`): vira uma transferência da conta corrente do banco para a conta corrente ativa sem banco. Com mais de uma, vale a do titular da conta do banco, se ele tem uma só. Sem ela, a captura fica `semCadastro`, com o motivo `semContaDinheiro`.
8. **Destino** (`functions/src/lancar.ts`): a compra no crédito vai para o cartão ativo do banco com o final do aviso entre os finais dele, ou, sem final, para o único cartão ativo do banco. O resto vai para a conta corrente ativa do banco no fluxo de caixa. Sem um deles, ou com mais de um, a captura fica `semCadastro`, com o motivo. A compra leva em `final` o do aviso ou, sem ele, o do cartão que só tem um.
9. **Baixa no previsto** (`functions/src/baixa.ts`): a receita ou a despesa que ainda não foi lançada procura o previsto com o mesmo valor, a mesma conta e a mesma natureza, até 10 dias antes ou depois. O da planilha não conta. Achando um só mais perto, ele fica `realizado`, no dia do aviso e sem o `valorConfirmado`, e a captura fica `lancada`, com o `lancamento` apontando para ele. Sem nenhum, ou com dois à mesma distância, segue a gravação. O valor diferente é com o app e a página, que perguntam.
   - **A compra prevista** (`previstaDoAviso`, no mesmo arquivo): a compra no crédito ainda não gravada procura a prevista à vista do mesmo cartão e valor, com o mesmo final ou sem ele de um dos lados, até 3 dias antes ou depois. Achando uma só mais perto, a mesma transação a apaga e grava a compra do aviso com a categoria e o `foraDaMedia` dela.
10. **Gravação:** a compra vai para `purchases/cap-{id}`, à vista, e o resto para `transactions/cap-{id}`, realizado, com a data do aviso no fuso de Brasília. Os dois têm `origem: 'captura'` e `captura` com o id dela. O documento nasce só se ainda não existe: o reprocessamento não troca a categoria posta no app. A captura fica `lancada`, com o caminho do documento em `lancamento`. A `lancada` que volta a `nova` recria o documento que o casal apagou, e por isso o `reprocessar` a deixa de fora, a não ser que o `--status` a peça.

**Falha na leitura** (`functions/src/tentativa.ts`): o gatilho tem `retry`, e o erro, como o Firestore fora do ar, repete a chamada. A leitura que passa de 30 s também conta como falha. A captura que ainda falha 1 hora depois de gravada vai para a caixa de entrada como `semCadastro`, com o motivo `falhaNaLeitura`. O log leva o id, o tipo e o código do erro, nunca a mensagem.

O banco sai do pacote da notificação (`functions/src/bancos.ts`), com o mesmo id do campo `banco` da conta e do cartão no app. Os parsers (`functions/src/parsers/`) cobrem só os formatos vistos em capturas reais:

| Banco | Crédito | Estorno | Débito | Entrada | Saída |
|---|---|---|---|---|---|
| Nubank | compra aprovada, com o final | | compra no débito | transferência recebida | |
| Inter | compra no crédito, com o final | | | | |
| Mercado Pago | pagamento na fatura do cartão, sem o final | dinheiro devolvido pela loja | | cashback e Pix recebido | |
| Bradesco | | | compra no débito | Pix e TED recebidos | Pix enviado e saque |
| XP | | | | Pix recebido | |

São `informativo` o aviso da fatura do Mercado Pago e da XP, a propaganda do canal geral do Mercado Pago, a compra negada do Nubank e a tentativa de compra que o Inter pede para reconhecer. A transferência do Nubank que traz o CNPJ é da conta de uma empresa: ela é receita, mesmo com o nome de uma pessoa da casa. O Pix da XP com CNPJ também é. Com CPF, os dois podem ser de uma pessoa da casa, como nos outros bancos. Os outros bancos da allowlist ainda não têm parser.

**O status da captura:** `lancada`, `ignorada` (com o `motivo`: `propaganda`, `informativo` ou `teste`), `duplicada` (com o `duplicadaDe`: a captura repetida ou repostada, o aviso do banco, na da Carteira do Google, ou o do outro banco, no Pix da casa), `semCadastro` (com o `motivo`: `semCartao`, `cartaoAmbiguo`, `semConta`, `contaAmbigua`, `contaForaDoFluxo`, `contraContaAmbigua`, `semContaDinheiro`, `semCompra` ou `falhaNaLeitura`) e `naoEntendida`. A Function grava também o `processadaEm`. A cada leitura, a captura fica só com os campos do resultado novo: a reprocessada perde o motivo, a origem da duplicata, o lançamento e o `expiraEm` do resultado anterior.

**A captura que o casal resolve.** A `naoEntendida` e a `semCadastro` esperam na [Caixa de entrada](#caixa-de-entrada), e o app e a página as mudam só assim:
- a lançada à mão fica `lancada`, com o `lancamento` em `transactions/cap-{id}` ou `purchases/cap-{id}`, de `origem: 'manual'`, gravado junto. O id é o mesmo que a Function daria, e a leitura nova não lança outro;
- a descartada fica `ignorada`, com o motivo `descartada` e o `expiraEm`;
- a descartada, no Desfazer, volta ao status e ao motivo de antes, sem o `expiraEm`. A Function não a lê de novo: ela poderia marcá-la como duplicada, por exemplo, e o aviso não voltaria à caixa;
- a `semCadastro` lida de novo volta a `nova`, sem o motivo.

**TTL.** A captura `ignorada`, a descartada pelo casal inclusive, e a `duplicada` levam o `expiraEm`, 30 dias depois do aviso, e o Firestore a apaga pela política de TTL do `firestore.indexes.json`. As outras ficam.

**Log:** só o id da captura e o resultado, sem texto nem valor.

---

## Testes

### Unitários

`./gradlew test` roda os testes do coletor, da validação dos cadastros, dos lançamentos, das compras e das recorrências, do valor em reais, do saldo projetado, do menor saldo, da conferência, do patrimônio, dos dias úteis, da geração do previsto, das faturas, da projeção delas, da categoria sugerida, dos lugares já usados, das capturas pendentes, do relatório, dos view models e da casa inventada da demonstração, em cada dia de um ano.

O teste de aceitação do saldo projetado confere, em cada aba da planilha real, o saldo final, a última linha do fluxo do mês e o menor saldo, com a data, contra o S.Acumulado. Ele lê o resultado do leitor e é pulado sem ele. Para gerar o resultado:

```bash
node scripts/planilha.mjs dados-reais/planilha.xlsx --json dados-reais/planilha.json
```

O arquivo é entrada do teste no Gradle: gerado de novo, ele faz o teste rodar outra vez. O `npm test` do `hosting/` faz a mesma conferência com as regras da página, e confere também as receitas e as despesas do relatório de cada aba.

### Casos do app e da página

O saldo projetado, o fluxo do mês, o menor saldo, a conferência dos saldos, o patrimônio, as faturas, a projeção delas, os dias úteis, o lançamento à mão, do valor digitado ao documento gravado, a baixa no previsto pelo que veio do push, a compra prevista que a do aviso confirma, a categoria sugerida, o nome dos lugares, os lugares já usados, o que a caixa de entrada tira do aviso, a receita que espera nela uma categoria, o previsto das recorrências, as recusas delas e dos cadastros, o relatório, o fechamento do mês e o que forma cada valor dele existem em Kotlin, no app, e em TypeScript, em `hosting/src/regras/`. Os arquivos de `casos/` guardam casas inventadas com o resultado esperado, e os dois lados leem os mesmos: `CasosTest.kt`, no `./gradlew test`, e `casos.test.ts`, no `npm test` do `hosting/`. Uma regra mudada num lado só reprova o caso que a exercita.

Cada arquivo tem a `casa`, com o que os casos dele dividem, e os `casos`. O caso traz o `nome`, os dados que faltam ou trocam os da `casa` e o `esperado`:

- **Dados:** `hoje`, `pessoas`, `contas`, `cartoes`, `categorias`, `ancoras`, `compras` e `lancamentos`, com os campos do Firestore, e `lancamento`, `compra`, `pessoa`, `conta`, `cartao`, `categoria` e `recorrencia`, o que se valida ou se grava no caso. O campo que falta fica no valor comum: a compra à vista, o lançamento à mão, a despesa ou a receita pelo sinal.
- **Esperado:** uma ou mais destas partes, comparadas inteiras.
  - `saldo`: de `inicio` a `fim`, no total ou numa `conta`. `muda` tem o primeiro dia e os dias em que o saldo muda.
  - `fluxo`: o mês, com as linhas em `[lançamento, valor, saldo, coluna]`. Na da conferência, o dia vem no lugar do lançamento. `calculado` diz que o saldo `anterior` não vem de uma conferência, e `projecaoDesde`, de onde o saldo passa a ter um previsto dentro: `anterior` ou o lançamento da linha. Em todo caso, o saldo do fim do mês que o topo mostra se confere com o `final`.
  - `ehProjecao`: em cada mês, se o saldo `anterior` e o `final` são projeção ou já são reais.
  - `topo`: em cada mês, os valores que o topo mostra em `todas` e em cada uma das `contas`: o de hoje e, se ele não só o repetir, o do fim do mês.
  - `faturas`: os itens em `[compra, parcela, valor, situação, data]` e o lançamento em `[data, descrição, valor, status, natureza, origem, conta, cartão]`.
  - `porFinal`: em cada fatura, os grupos na ordem da tela, com o `final`, ou `null` nas compras sem um, a `soma` e os `itens`, em `[compra, parcela]`. Em todo caso, a soma dos grupos se confere com a da fatura.
  - `finalDaCompra`: para cada `cartao` e final `escolhido`, os que o campo `oferece`, ou nenhum quando ele não aparece, o que a compra `grava` e se `falta` escolher. `atual` é o que a compra já tinha: um final ou `semFinal`.
  - `previstas`, na fatura: as parcelas das compras que o banco ainda não cobrou, em `[compra, parcela, valor]` ou, em `projecao`, só a soma. `noFluxo` é o que a fatura com elas põe no fluxo de caixa.
  - `previstasDosAvisos`: para cada compra vinda de um aviso, pelo id, a `prevista` que ela pode confirmar e o que a confirmação `grava`, ou nenhuma. Em todo caso se confere que nenhuma prevista serve a duas.
  - `porPagar`: as faturas que o fluxo de caixa põe no topo, em `[fatura, dia em que sai da conta, valor]`.
  - `vizinhas`: em cada fatura, a anterior e a seguinte do mesmo cartão, em `[fatura, anterior, seguinte]`.
  - `limite`: o de cada cartão que o tem, em `[cartão, limite, usado, disponível]`.
  - `projecao`: as faturas no dia de hoje, com a média por dia e os dias que ela conta. `noLimite` diz que a estimativa parou no limite do cartão.
  - `media`: em cada fatura projetada, a `estimativa` do que falta entrar, sem descontar o crédito de estorno, o `gasto` e as `compras` da média, da maior para a menor, e os `dias` que ela conta, a partir de `desde`.
  - `menor`: o menor saldo do total, com o dia, o aviso de quando ele fica no vermelho e, em `foraDoChequeEspecial`, quanto o pior saldo passa do cheque especial, ou 0 quando cabe.
  - `chequeEspecial`: as contas que o têm, em `[conta, cheque especial, disponível]`, e a soma, em `total`.
  - `conferencia`: o saldo esperado hoje no banco, com o dia da conferência, em `[conta, saldo, dia]` e no `total`.
  - `foraDoFluxo`: o mesmo `[conta, saldo, dia]`, em cada conta fora do fluxo de caixa.
  - `patrimonio`: o `total`, o que está em `noFluxo` e em `foraDoFluxo`, o `semConta` e quantas contas estão em `semConferencia`. Em `caixa` e em `investimento`, a `soma` das contas do tipo e cada uma delas, no mesmo `[conta, saldo, dia]`. Em todo caso, o total se confere com a soma das contas e do `semConta`.
  - `aConferir`: a parte do total que não está em conta nenhuma, em `semConta`, e os `lancamentos` sem conta que a última conferência de todas não cobriu.
  - `conferir`: para os `saldos` digitados, as `diferencas`, a `diferencaTotal` e as âncoras que se gravam, em `[conta, data, valor]`. Com `conta`, só a dela.
  - `feriados`, `proximoUtil`, `utilMaisProximo` e `enesimoUtil`, o dia em que cai cada N-ésimo dia útil do mês.
  - `valorDigitado`, o texto do campo em centavos, e `valorParaEditar`, o caminho de volta. `saldoDigitado` aceita o sinal, `saldoParaEditar` o traz de volta, e `trocarSinal` é o botão "+/−".
  - `transferencia`, a conta, a contraConta e o valor gravados para um De e um Para, e `deEPara`, o caminho de volta.
  - `validarLancamento`, `validarCompra`, `validarPessoa`, `validarConta`, `validarCartao`, `validarCategoria` e `validarRecorrencia`: em cada pergunta, `com` tem os campos trocados, `gravado`, o que já existia, e `erro`, o que impede de salvar.
  - `realizar`: o que o ✓ grava, com o id do lançamento.
  - `confirmar`: o que o cadeado grava, com o id do lançamento, ou `null` quando a linha não o tem.
  - `baixas`: para cada lançamento do push, pelo id, o `previsto` em que ele pode dar baixa e o que ela `grava`, ou nenhum.
  - `documento`: os campos exatos que vão para o Firestore.
  - `podeMudar`: se o valor de cada lançamento ainda pode mudar.
  - `podeRealizar`: se a linha de cada lançamento tem o ✓.
  - `fechamento`: o caminho do saldo `inicial` ao `final` de cada `mes`, no `realizado`, no `confirmado` e no `projetado`, os três de fora sem conferência até lá. Em todo caso, cada valor se confere com a soma do que se abre nele.
  - `itensDoFechamento`: em cada `mes`, por linha e por coluna do quadro, os grupos com o `valor` e os `itens`, em `[lançamento ou compra, valor]`. O da fatura de cartão tem o id dela em `fatura`, e nele `fatura` é a diferença para o valor do banco, e `estimativa`, o que falta comprar. No que a conferência acha, o dia vem no lugar do lançamento.
  - `relatorio`: num `mes`, os meses da média e, nas `receitas`, nas `despesas` e no `resultado`, o `valor`, o que `podeMudar`, o `porMes` e a `media`. A `ordem` das categorias vem inteira, e os `grupos`, só os que o caso confere. Os `saldos` são os das categorias com os dois lados, com o de cada uma das `partes`, e em todo caso se conferem com as receitas menos as despesas.
  - `diasDaRecorrencia`, os dias dela em cada mês, e `previstosDaRecorrencia`, os campos de cada previsto de um mês, pelo id.
  - `gerar`: o previsto que falta nascer, em `[id, dia]`, e o novo `geradoAte`. Sem `nascem`, nada falta.
  - `salvarRecorrencia`: o documento que se `grava` e, do previsto já nascido, os que `trocam` e os que `somem`. `gravada` é a que está no servidor.
  - `nomeDoLugar`: para cada descrição, o nome que se compara e o que se mostra.
  - `sugeridas`: a categoria sugerida para os lançamentos e as compras do caso, pelo id. `sugeridaPara` pergunta por uma `descricao`, numa compra ou num lançamento com a `natureza`.
  - `nomeDado`: para cada lançamento e cada compra, pelo id, o nome que o casal deu ao lugar, em `nomesDosLugares`, ou nenhum.
  - `darNome`: o que se `grava` com um texto `digitado` no formulário do `item`. O `nome` nulo tira o que havia, e `longo` diz que ele não cabe.
  - `lugares`: para cada texto digitado, as linhas que aparecem. Sem a `natureza`, a linha é a compra no cartão.
  - `tocar`: o que fica nos campos do formulário depois de tocar em cada um dos lugares de `toques`, um depois do outro.
  - `avisos`: cada aviso da caixa de entrada como chegou, com o `dia`, a `descricao`, o `lancamento` que ele vira e o `expiraEm` do descartado. Com o `hoje` do aparelho, `hojeNoFormulario` é o dia que vale como hoje no que se lança dele.
  - `receitasSemCategoria`: os ids das que esperam uma categoria na caixa de entrada, na ordem dela.
  - `finaisDigitados`: os finais que saem de cada texto digitado, ou nenhum quando ele não vale.
  - `nomesDasContas`: o nome que cada conta leva nas telas, na ordem delas, com o da mãe na subconta.
  - `resumos`: quantas contas e cartões ativos cada pessoa tem, e se ela já entrou no app.
  - `statusPendentes`, `motivos`, `bancos`, `bancosDoCadastro` e `fechamEmDiaUtil`: as listas inteiras, iguais nos dois lados.

O saldo, o fluxo e o menor saldo já contam com as faturas que nascem das compras do caso. Pasta sem casos e campo desconhecido reprovam. O valor esperado se calcula à parte, nunca se copia do que o código respondeu.

### Regras do Firestore

O emulador sobe com o projeto `demo-noazul`, que não toca no projeto real.

```bash
cd firestore-tests
npm ci
npm test
```

### Leitor da planilha

```bash
node --test "scripts/planilha/*.test.mjs"
```

Os testes montam planilhas sintéticas, inclusive os do import, que conferem o id estável e o que muda num reimport. O teste com a planilha real lê `dados-reais/planilha.xlsx` e é pulado quando ela não existe.

### Cloud Function

```bash
cd functions
npm ci
npm test                 # parsers, leitura e destino, com fixtures sintéticas
npm run test:emulador    # a Function no emulador, com o Firestore do emulador
```

As fixtures seguem o formato dos avisos reais, com nome, valor e final inventados. O teste com o dado real lê `dados-reais/capturas.json`, que o `scripts/capturas.mjs exportar` grava, e é pulado sem ele. Ele confere que todo aviso de dinheiro movido é reconhecido e imprime a contagem por resultado, o maior intervalo entre os dois bancos que avisam o mesmo Pix e a maior distância do aviso que a Carteira reposta, sem texto nem valor. O teste no emulador sobe com o projeto `demo-noazul` e confere a compra, a transferência, a propaganda, a repetição em 5 s e em 30 s, a Carteira do Google e o aviso que ela reposta, o Pix entre contas da casa, o estorno, a baixa no previsto, a compra prevista e o reprocessamento.

### Página web

```bash
cd hosting
npm ci
npm test                                          # unitários e os casos divididos com o app
npx playwright install chromium --only-shell      # uma vez, o navegador de teste
npm run test:navegador                            # a página pronta, nos emuladores
```

Os testes com navegador abrem o build que vai ao ar, com os cabeçalhos do `firebase.json` e as regras do `firestore.rules`, sobre casas inventadas. Só os endereços dos emuladores são somados à política de segurança, e qualquer outra violação dela reprova o teste. O que a página grava é lido de volta do emulador e conferido campo a campo, também com a internet cortada, a conexão travada, a resposta perdida e a recusa do servidor. As telas ficam em `hosting/test-results/`. Eles precisam de internet, porque a janela de login carrega uma biblioteca do Google.

### No aparelho

No build debug, `adb shell cmd notification post -S bigtext -t 'Título' tag 'texto'` gera uma notificação que o coletor grava. O pacote dela, `com.android.shell`, entra na allowlist só no debug, e o canal gravado é `shell_cmd`. A Cloud Function a marca como `ignorada`, com o motivo `teste`.

**A demonstração.** O build debug abre as mesmas telas sobre uma casa inventada (`app/src/debug/`), que fica na memória e não passa pelo Firebase. As capturas de tela da [Demonstração](#demonstração) saem dela. Só o adb a abre:

```bash
adb shell am start -n br.com.rodorush.noazul/.demonstracao.DemonstracaoActivity
```

A `.demonstracao.DemonstracaoEscuraActivity` abre a mesma casa no tema escuro.

As datas andam com o dia de hoje, e o mês seguinte sempre entra no vermelho com o aluguel e volta ao azul com o salário. Os dois cartões fecham em dias diferentes, para sempre haver uma fatura projetada, o aviso de uma oficina pode dar baixa num previsto, e o de uma padaria, confirmar uma compra prevista. Os lançamentos, as compras, as conferências e as categorias mudam só na memória, até a demonstração fechar. O resto é só de leitura: salvar e apagar não mudam nada.

---

## Segurança e privacidade

- **Login** pelo Firebase Authentication, com conta Google. O app não guarda senha.
- **Regras do Firestore** em `firestore.rules`, testadas no emulador.
  - Só os membros leem a casa.
  - O cliente cria captura no formato do coletor e em nome de quem grava, e ninguém apaga. A captura pendente, `naoEntendida` ou `semCadastro`, o membro resolve na caixa de entrada mudando só o status e os campos do resultado. A lançada à mão aponta para o lançamento ou a compra `cap-{id}` gravado no mesmo lote. A descartada leva o motivo `descartada` e o `expiraEm` de 30 dias depois do aviso. A descartada volta a ser a pendente que era, e só a `semCadastro` volta a `nova`. O texto do aviso não muda, e a lançada não volta.
  - Nos cadastros, o membro cria e altera no formato do app, e ninguém apaga. A regra confere que o titular é pessoa da casa, que a marca do fluxo de caixa é booleana, que o cartão debita numa conta corrente do fluxo de caixa, que a subconta é um investimento dentro de uma conta corrente, que só ela recebe o cashback, que o cheque especial é um valor maior que zero numa conta corrente, o formato do banco e dos finais, que o limite do cartão é um valor maior que zero e que a subcategoria fica sob outra categoria, de primeiro nível. O nome completo da pessoa é opcional, com até 100 caracteres. O uid dela só o admin grava.
  - Nos nomes dos lugares, o membro lê, dá, troca e tira. A regra confere que o id é a chave do lugar em base64 de URL e que o nome tem de 1 a 60 caracteres.
  - Nos lançamentos, o membro cria, altera e apaga o manual, de receita, despesa ou transferência. A transferência manual tem as duas contas, diferentes, e a conta do lado do fluxo de caixa. No importado, muda só a categoria, e só o import o grava e o remove. No que veio do push, muda só a categoria, e o membro o apaga e o recria só com o id `cap-{captura}` de uma captura da casa, que é o Desfazer. A transferência do push volta com as duas contas, diferentes. A regra confere o formato da data, o valor inteiro com o sinal da natureza, que a conta é do fluxo de caixa, que a categoria existe e que o vínculo com a recorrência aponta para uma recorrência da casa e não muda. O lançamento que já estava numa conta que saiu do fluxo continua se alterando, sem trocar de conta. O membro grava também a fatura do cartão, com o cartão da casa, a conta e o id `fatura-{cartão}-AAAA-MM`, e só a fatura tem o cartão.
  - Nas compras no cartão, o membro lê, cria, altera e apaga a que lançou à mão. A regra confere o cartão da casa, a data, a descrição, o valor inteiro e negativo, as parcelas de 1 a 48, com pelo menos um centavo cada, que a categoria existe, que o dia do estorno, opcional, não é de antes da compra, que o final, opcional, tem 4 dígitos e que só a compra à vista sai da média. Na compra do push, o membro muda só a categoria, o estorno e a marca da média e a apaga, e a recria só com o id `cap-{captura}` de uma captura da casa, que é o Desfazer.
  - Nas recorrências, o membro lê, cria e altera, e ninguém apaga. A regra confere a descrição, o valor inteiro com o sinal da natureza, as duas contas da transferência, que só ela tem, o dia no intervalo da regra, o começo da de semanas, que só ela tem, o último mês gerado no formato AAAA-MM, que a conta é do fluxo de caixa e que a categoria existe.
  - Nas âncoras, o membro lê, cria e confere de novo no mesmo dia, e ninguém apaga. A regra confere a data, o valor inteiro, que a conta, quando há, existe na casa e que o id junta a conta e a data.
  - O que não tem regra é negado.
- **Escrita por cima das regras** só com credencial de admin.
  - A Cloud Function grava pelo Admin SDK, com a conta de serviço do projeto: o resultado na captura e a compra ou o lançamento do push.
  - Os scripts usam a sessão de dono da Firebase CLI, sem chave de conta de serviço. O `casa.mjs` cria a casa, põe membros e liga a pessoa ao uid, o `planilha.mjs` grava o histórico da planilha, e o `capturas.mjs` volta capturas a `nova`, apaga o que veio delas, no `relancar`, e põe o final do cartão nas compras, no `finais`.
- **Captura mínima.** O coletor lê só os pacotes da allowlist e guarda o pacote, o título, o texto, a hora e o uid de quem capturou.
- **Página web.** O endereço é público, e a página não traz dado nenhum: tudo vem do Firestore, depois do login, pelas mesmas regras do app.
  - O cadastro de contas novas fica fechado no Authentication: só entra a conta Google que já entrou antes de ele fechar ([Criar a casa do casal](#3-criar-a-casa-do-casal)). Quem não é membro da casa não lê nada, mesmo com o cadastro aberto.
  - Nenhum dado da casa fica no navegador: o cache do Firestore é só em memória, e sair recarrega a página. O mês e a conta à vista não vão para o endereço nem para o histórico. O navegador guarda só a sessão do login.
  - O `Content-Security-Policy` aceita só o código da página e o do login do Google, e só o Firebase como destino. A página não abre dentro de outro site e pede para não ser indexada.
  - O console recebe só o lugar e o código do erro.
- **Logs** pela [CustomLogs](https://github.com/Rodorush/CustomLogs), sem valor, texto de notificação ou e-mail. No build release, os erros vão para o Crashlytics. A Cloud Function registra só o id da captura e o resultado.
- **Dado financeiro real** nunca entra no repositório: os testes usam fixtures sintéticas, e o que precisa de dado real lê de `dados-reais/`, que o git ignora.
- **Configuração local** (`google-services.json`, `local.properties`) fica fora do versionamento.

---

## Limitações conhecidas

- A captura existe só no Android: o iOS não deixa um app ler notificações de outros apps.
- O lançamento que veio da planilha muda só pela planilha. No app, só a categoria dele se edita.
- A primeira fatura de cada cartão tem só as compras lançadas no app. A diferença para o banco se corrige no valor da fatura.
- Só o Mercado Pago tem o aviso de estorno lido. O dos outros bancos, que ainda não chegou, vai para a caixa de entrada, e a compra se marca como estornada à mão.
- A fatura de cada compra sai dos dias de fechamento e vencimento e do banco que o cartão tem agora. Mudar um dos dias, ou trocar entre um banco que só fecha em dia útil e outro, leva as compras antigas para outras faturas, e uma fatura já paga pode ser descontada de novo. O formulário do cartão avisa antes de salvar.
- O estorno de uma parte do valor não tem marca na compra: ele se corrige no valor da fatura.
- O crédito de estorno que passa das compras da fatura não vai para a seguinte: a fatura fica em zero. No limite usado, ele abate as outras faturas só até ela fechar.
- O disponível do cartão conta só o que está no app: a parcelada de antes dele ainda não lançada deixa o número maior que o do banco. O app também não sabe do pagamento antecipado nem do limite que o banco divide com outro cartão.
- O aviso do menor saldo só conhece o que está no app: sem o salário e as contas do mês nas recorrências, ele conta só as saídas já lançadas e as faturas.
- A projeção não conhece a parcelada de antes do app até ela ser lançada com as parcelas que faltam. A média segue o gasto recente: uma compra grande ou um mês atípico a puxam até sair dos 60 dias, ou até o casal marcar a compra como fora da média.
- O app lê todas as compras da casa, de qualquer data, porque a parcela de uma compra antiga ainda cai na fatura de hoje. Lê também todos os lançamentos com categoria, para sugerir a de cada lugar, as receitas, para contar as que estão sem, e os lançamentos dos últimos 90 dias, para completar a descrição. A caixa de entrada e os relatórios abertos leem todos.
- O lugar que cada banco escreve de um jeito, fora os formatos já tratados, conta como lugares diferentes, e cada nome aprende a sua categoria. Dar o mesmo nome a eles os junta.
- O nome que o casal dá ao lugar também se compara sem o código do fim: "Posto BR101" e "Posto BR116" contam como o mesmo lugar na sugestão e ao completar a descrição.
- O estorno acha a compra pelo texto do banco. A compra lançada à mão com o nome que o casal deu não é achada, e o aviso do estorno espera na caixa de entrada: pôr na descrição dela o texto do banco e tocar em Ler de novo.
- O aviso na caixa de entrada não sugere categoria nem completa a descrição: o formulário dele abre com o título do aviso, e não com o nome do lugar. O que sai dela recebe a sugestão no fluxo de caixa.
- A receita sem categoria não se dispensa da caixa de entrada: a que não cabe em nenhuma pede uma categoria para ela, como "Outras receitas".
- O Pix entre contas da casa avisado por um banco só supõe que o dinheiro saiu da conta corrente que a outra pessoa tem no app. Se ele saiu de uma conta fora do app, o saldo dela fica errado: apagar a transferência e lançar a receita à mão. O Nubank não avisa o Pix enviado, e o Bradesco avisa os dois lados.
- O Pix da casa cujos dois avisos chegam com mais de 5 min entre eles pode contar duas vezes, quando cada pessoa tem uma conta corrente só. Com mais de uma, o segundo aviso vai para a caixa de entrada.
- A recorrência tem valor fixo. O valor pela média e a detecção da recorrência no histórico ficam para depois de alguns meses de uso.
- O previsto das recorrências nasce só até o fim do mês seguinte, e só com o fluxo de caixa ou os relatórios abertos no app, ou a página aberta, e com rede: sem conexão, ele espera a próxima abertura do app ou, na página, a conexão voltar. Salvar a recorrência também precisa de rede.
- O dia útil não conhece feriado estadual nem municipal: o previsto que cai num deles se corrige à mão.
- A conta arquivada que continua marcada com "Fluxo de caixa" sai da conferência, mas a última âncora dela fica no total. Ao encerrar uma conta, desmarcar a marca.
- Que a conta que debita um cartão ativo fique no fluxo de caixa, só o app e a página conferem. A regra do Firestore não consulta os cartões.
- O realizado que já estava no banco na hora da conferência, mas é lançado no app depois dela, conta duas vezes até a conferência seguinte. Zerar a diferença antes de gravar evita o caso.
- O realizado sem conta que a conferência de todas já descontou, por ser do dia dela, deixa o total errado pelo valor dele se depois ganhar uma conta e ela for conferida sozinha. O saldo da conta fica certo, e a conferência seguinte de todas acerta o total. A conferência de uma conta não o lista, mas ele pode voltar à lista quando os sem conta daquele dia mudam depois da de todas, como um que ganha a conta ou outro que entra: o app compara só a soma deles.
- A casa nasce por script admin. O app ainda não cria casa nem convida.
- O relatório mostra o gasto do cartão no mês em que a fatura é paga, e não no da compra: o que se gasta depois do fechamento aparece no mês seguinte.
- Na casa sem histórico importado, a primeira fatura de cada cartão só tem as compras desde a instalação, e o mês em que ela é paga entra na média com só uma parte do gasto. O valor do banco na fatura corrige isso.
- A fatura sem o valor do banco fica fora do saldo confirmado, mesmo com compras já feitas. Com a fatura alta, o confirmado fica melhor do que vai ser, até ela ser confirmada.
- A página web precisa de internet: sem cópia dos dados no navegador, ela não abre a casa nem grava sem rede. Se a conexão cai com ela aberta, os números ficam, com o aviso de que são de antes.
- A allowlist é fixa no código: um banco novo pede um build novo.
- O mesmo aviso do mesmo app em até 10 s lança uma vez só, mesmo que sejam duas compras iguais no mesmo lugar. O aviso reenviado depois disso lança de novo.
- A Carteira do Google não lança: o aviso dela sem o do banco, de até 30 min antes ou 60 s depois (5 min, se ela cita o cartão dele), e que não reposta outro dela, vai para a caixa de entrada, onde se lança à mão, no crédito ou no débito. Lançado à mão antes de o aviso do banco chegar, ele não é absorvido, e a compra conta duas vezes até um dos dois ser apagado.
- A conta corrente sem banco é tomada como a do dinheiro em espécie, e o saque cai nela. A conta de um banco que o app não lista também fica sem banco: enquanto ela for a única assim, o saque cai nela, e não na caixa de entrada. Criar a conta Dinheiro com o mesmo titular da conta do saque evita o caso.
- O aviso só dá baixa no previsto da mesma conta. O previsto sem conta e o de transferência, como o aporte, se marcam com o ✓, e o que veio do push se apaga à mão. Dois pagamentos do mesmo valor na mesma conta, com até 10 dias entre eles, podem trocar de previsto: o total fica certo, e a descrição, não.
- A compra prevista se confirma pelo cartão, pelo final, pelo valor e pelo dia, e não pelo nome. Outra compra de mesmo valor, no mesmo final e até 3 dias da prevista, toma o lugar dela, e a cobrança que ainda vem sai da projeção até a prevista ser lançada de novo.
- A cobrança que chega mais de 10 dias antes ou depois do dia da prevista, ou com o valor mais de 30% diferente, não pergunta nada: as duas contam até a prevista ser apagada.
- O cartão não tem recorrência: a assinatura se lança como prevista a cada cobrança.
- O par da Carteira do Google sai do valor, da hora e do banco do cartão que ela cita, quando ele já apareceu num aviso real. Se o banco não avisa uma compra, a Carteira dela pode ficar como duplicada de outra compra de mesmo valor no mesmo banco, ou em qualquer um, se o cartão não é conhecido, ou de um aviso de mesmo valor que o parser não entendeu, de até 30 min antes, ou de outro aviso dela com o mesmo valor e o mesmo cartão, de até 2 h antes. A compra não aparece no app, e a conferência do saldo ou o valor da fatura no banco mostra a diferença.
- O parser conhece só os formatos de aviso que já chegaram. O de formato novo, como o da compra parcelada, fica `naoEntendida` e vai para a caixa de entrada, onde se lança à mão.
- O aviso lança na conta corrente do banco no fluxo de caixa. Com duas do mesmo banco, como uma de cada pessoa, ele fica `semCadastro` e vai para a caixa de entrada, onde se lança à mão na conta certa.
- O cashback do Mercado Pago entra no saldo no dia do aviso. O que o app não viu, como o avisado com o celular desligado, se acerta no "Conferir saldo" da subconta dele.
- No Android 13 ou mais novo, o app instalado fora da Play Store pode precisar de "Permitir configurações restritas", nas informações do app, antes de receber o acesso a notificações. Nessas versões, a tela inicial leva até lá.

---

## Roteiro

| Ciclo | Objetivo |
|---|---|
| C0 Quadro e repositório | Quadro de acompanhamento e repositório prontos |
| C1 Coletor | Notificações reais no Firestore e o histórico da planilha lido e conferido |
| C2 MVP Android | Fluxo de caixa sólido no app, conta a conta, com as categorias |
| C3 Sugestões e projeção | A categoria vem sugerida, a fatura aberta é projetada, e o app avisa o menor saldo do período |
| C5 Web | O No Azul inteiro no navegador, menos a coleta dos avisos, e o MVP fica completo |
| C6 Investimentos | O patrimônio soma todas as contas, dentro e fora do fluxo de caixa |
| C4 Open Finance | O Meu Pluggy confere e completa o que o push captou |
| C7 Aprovação | O No Azul é aprovado em uso diário, conferido com a planilha, e a planilha sai de cena |

A tabela está na ordem de execução. O uso diário do C7 começa com o MVP completo, depois do C5, e corre junto com o C6 e o C4. O ciclo em andamento está em [`docs/estado.md`](docs/estado.md).

---

## Licença

[Apache License 2.0](LICENSE). Nome e marca ficam fora da licença: ver [`NOTICE`](NOTICE).

---

## Autor

**Rodolfo Pereira de Andrade**

- LinkedIn: [linkedin.com/in/rodorush](https://www.linkedin.com/in/rodorush)
- GitHub: [@Rodorush](https://github.com/Rodorush)
