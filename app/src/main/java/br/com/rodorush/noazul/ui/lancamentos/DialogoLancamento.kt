package br.com.rodorush.noazul.ui.lancamentos

import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import br.com.rodorush.noazul.R
import br.com.rodorush.noazul.cadastro.Cadastros
import br.com.rodorush.noazul.cadastro.Categoria
import br.com.rodorush.noazul.cadastro.NovaCategoria
import br.com.rodorush.noazul.fatura.Compra
import br.com.rodorush.noazul.fatura.ErroCompra
import br.com.rodorush.noazul.fatura.Faturas
import br.com.rodorush.noazul.fatura.FinalDoCartao
import br.com.rodorush.noazul.fatura.ValidacaoCompra
import br.com.rodorush.noazul.lancamento.Dinheiro
import br.com.rodorush.noazul.lancamento.ErroLancamento
import br.com.rodorush.noazul.lancamento.FalhaNoPrevisto
import br.com.rodorush.noazul.lancamento.Lancamento
import br.com.rodorush.noazul.lancamento.Natureza
import br.com.rodorush.noazul.lancamento.Origem
import br.com.rodorush.noazul.lancamento.StatusLancamento
import br.com.rodorush.noazul.lancamento.Transferencia
import br.com.rodorush.noazul.lancamento.ValidacaoLancamento
import br.com.rodorush.noazul.lancamento.aindaPrevisto
import br.com.rodorush.noazul.sugestao.CamposDoLugar
import br.com.rodorush.noazul.sugestao.LugaresConhecidos
import br.com.rodorush.noazul.sugestao.MudancaDeNome
import br.com.rodorush.noazul.sugestao.NomesDosLugares
import br.com.rodorush.noazul.sugestao.SugestaoDeCategoria
import br.com.rodorush.noazul.ui.cadastros.DialogoCategoria
import br.com.rodorush.noazul.ui.comum.AcimaDoTeclado
import br.com.rodorush.noazul.ui.comum.BotaoSugestao
import br.com.rodorush.noazul.ui.comum.CampoData
import br.com.rodorush.noazul.ui.comum.CorpoDoFormulario
import br.com.rodorush.noazul.ui.comum.DescricaoComLugares
import br.com.rodorush.noazul.ui.comum.Opcoes
import br.com.rodorush.noazul.ui.comum.OpcoesValorConfirmado
import br.com.rodorush.noazul.ui.comum.Rotulo
import br.com.rodorush.noazul.ui.comum.Seletor
import br.com.rodorush.noazul.ui.comum.ignorarToqueNoQueMudou
import br.com.rodorush.noazul.ui.comum.nomesDasCategorias
import br.com.rodorush.noazul.ui.comum.opcoesDeCategoria
import br.com.rodorush.noazul.ui.comum.opcoesDeConta
import br.com.rodorush.noazul.ui.comum.opcoesDeTransferencia
import br.com.rodorush.noazul.ui.comum.textoNatureza
import java.time.LocalDate

/**
 * Formulário do lançamento e da compra no cartão. O lançamento novo é sempre manual, de receita,
 * despesa ou transferência, e o tipo "Cartão" faz dele uma compra, que vai para a fatura do cartão. A
 * transferência vai de uma conta para outra, sem categoria, e [Transferencia] decide como ela é
 * gravada. No importado, só a categoria se edita, e nada se apaga. O lançamento não vira compra, nem a
 * compra vira lançamento. A compra que o banco ainda não cobrou é prevista, e a de data futura já começa assim. A já feita
 * e gravada, a do push inclusive, se marca e se desmarca como estornada, e a à vista, também a nova, como fora da média que
 * estima a fatura aberta.
 *
 * No que veio do push, a descrição é o texto do banco, e o casal dá um nome ao lugar, que vale para tudo dele.
 *
 * @param original o lançamento como está gravado, ou `null` num lançamento novo ou numa compra.
 * @param dataInicial o dia que o formulário mostra ao abrir.
 * @param onSalvar grava o lançamento, com `true` se o formulário abriu com ele previsto, e devolve o erro que impediu o
 * pedido, ou `null`. Sem erro, a função que ele recebe diz como terminou e devolve se o formulário ainda mostra a falha
 * ([EdicaoDeLancamentos.salvar]). Até lá, nada se edita. O formulário só fecha sozinho com o que foi
 * gravado. Cancelar antes da resposta não desiste do pedido, e a falha vai para o aviso da tela.
 * @param onCadastrarCategoria grava a categoria cadastrada por cima do formulário, que fica escolhida nele. Quem grava
 * o lançamento continua sendo o Salvar.
 * @param contaInicial a conta do lançamento novo ao abrir, ou `null` para sem conta.
 * @param compraOriginal a compra como está gravada, quando o formulário abre uma compra.
 * @param onSalvarCompra grava a compra e devolve o erro que impediu a gravação, ou `null`. O `true` diz que o casal
 * não mexeu no estorno, e fica o que está no servidor.
 * @param descricaoInicial a descrição do lançamento novo ao abrir, como o título do aviso que veio da
 * caixa de entrada.
 * @param aviso o texto da notificação que o lançamento novo resolve, mostrado no topo para o casal ler o
 * valor, ou `null` fora da caixa de entrada. O app não interpreta o texto: quem interpreta é a Cloud
 * Function.
 * @param sugestao a categoria de cada lugar. Enquanto o campo está sem categoria, a do lugar da descrição
 * aparece num botão, que só preenche o campo: quem grava é o Salvar.
 * @param lugares os lugares já usados, que completam a descrição do lançamento novo. O toque num deles
 * preenche o que a linha dele mostra, e nunca o valor. Vazio, nada aparece.
 * @param onDarNome grava o nome do lugar, depois de o resto ser aceito, e só se o casal o mudou.
 */
@Composable
internal fun DialogoLancamento(
    original: Lancamento?,
    cadastros: Cadastros,
    dataInicial: LocalDate,
    hoje: LocalDate,
    onSalvar: (Lancamento, Boolean, (FalhaNoPrevisto?) -> Boolean) -> ErroLancamento?,
    onApagar: (Lancamento) -> Unit,
    onCadastrarCategoria: (Categoria) -> NovaCategoria,
    onFechar: () -> Unit,
    contaInicial: String? = null,
    compraOriginal: Compra? = null,
    onSalvarCompra: (Compra, Boolean) -> ErroCompra? = { _, _ -> null },
    onApagarCompra: (Compra) -> Unit = {},
    descricaoInicial: String = "",
    aviso: String? = null,
    sugestao: SugestaoDeCategoria = SugestaoDeCategoria(),
    lugares: LugaresConhecidos = LugaresConhecidos(),
    onDarNome: (MudancaDeNome) -> Unit = {},
) {
    val importado = original?.origem == Origem.IMPORT
    val doPush = original?.origem == Origem.CAPTURA || compraOriginal?.origem == Origem.CAPTURA
    // O nome dado ao lugar do que veio do push, e se este é um dos que têm lugar.
    val nomeDado = original?.let(cadastros.nomes::dado) ?: compraOriginal?.let(cadastros.nomes::dado)
    val aceitaNome = original?.let(NomesDosLugares::aceitaNome) ?: compraOriginal?.let(NomesDosLugares::aceitaNome) ?: false
    // No importado e no do push, só a categoria muda. No do push, também o nome do lugar e, na compra, o estorno e a marca
    // da média.
    val soCategoria = importado || doPush
    // O previsto que o aviso do banco paga com o formulário aberto fica pago.
    val abertoPrevisto = rememberSaveable { original?.status == StatusLancamento.PREVISTO }
    var enviando by remember { mutableStateOf(false) }
    val editavel = !soCategoria && !enviando
    var natureza by rememberSaveable { mutableStateOf(original?.natureza ?: Natureza.DESPESA) }
    // A compra no cartão, que não é uma natureza de lançamento.
    var naCompra by rememberSaveable { mutableStateOf(compraOriginal != null) }
    val valorOriginal = original?.valorCentavos ?: compraOriginal?.valorCentavos
    var valor by rememberSaveable { mutableStateOf(valorOriginal?.let(Dinheiro::paraEditar).orEmpty()) }
    var data by rememberSaveable { mutableStateOf(dataInicial.toString()) }
    var descricao by rememberSaveable { mutableStateOf(original?.descricao ?: compraOriginal?.descricao ?: descricaoInicial) }
    // O nome do lugar que o casal digitou, ou null sem ter mexido. Até lá, vale o que está na casa.
    var nomeDigitado by rememberSaveable { mutableStateOf<String?>(null) }
    // No lançamento e na compra novos, o status segue a data até ser escolhido: futuro é previsto.
    val statusGravado = original?.status
        ?: compraOriginal?.let { if (it.prevista) StatusLancamento.PREVISTO else StatusLancamento.REALIZADO }
    var status by rememberSaveable { mutableStateOf(statusGravado) }
    // Só vale no previsto, e fica como foi escolhido se o status vai e volta.
    var valorConfirmado by rememberSaveable { mutableStateOf(original?.valorConfirmado ?: false) }
    var conta by rememberSaveable { mutableStateOf((if (original != null) original.conta else contaInicial).orEmpty()) }
    var categoria by rememberSaveable { mutableStateOf((original?.categoria ?: compraOriginal?.categoria).orEmpty()) }
    // As pontas da transferência como ela está gravada: o importado pode vir sem conta.
    val pontasOriginais = original?.takeIf { it.natureza == Natureza.TRANSFERENCIA }?.let(Transferencia::deEPara)
    var de by rememberSaveable { mutableStateOf(pontasOriginais?.first.orEmpty()) }
    var para by rememberSaveable { mutableStateOf(pontasOriginais?.second.orEmpty()) }
    var cartao by rememberSaveable { mutableStateOf(compraOriginal?.cartao.orEmpty()) }
    // Um dos finais do cartão, o "sem final" ou vazio, até ser escolhido. O campo só aparece se há o que escolher.
    var final by rememberSaveable { mutableStateOf(compraOriginal?.let { it.final ?: FinalDoCartao.SEM_FINAL }.orEmpty()) }
    var parcelas by rememberSaveable { mutableStateOf((compraOriginal?.parcelas ?: 1).toString()) }
    // Só vale na compra à vista, e fica como foi escolhida se as parcelas vão e voltam.
    var foraDaMedia by rememberSaveable { mutableStateOf(compraOriginal?.foraDaMedia ?: false) }
    // O estorno que o casal viu ao mexer nele, com "" para sem estorno, ou null sem ter mexido. Até lá, vale o da
    // compra gravada, que o aviso do banco pode marcar com o formulário aberto.
    var estornoVisto by rememberSaveable { mutableStateOf<String?>(null) }
    var estornoEscolhido by rememberSaveable { mutableStateOf("") }
    // A descrição que veio do toque num lugar: a lista só volta quando ela muda.
    var completada by rememberSaveable { mutableStateOf<String?>(null) }
    // O que esse lugar preencheu: o toque em outro limpa só isto, e não o que o casal escolheu.
    var doLugar by rememberSaveable(stateSaver = SalvaCamposDoLugar) { mutableStateOf(CamposDoLugar()) }
    var cadastrando by rememberSaveable { mutableStateOf(false) }
    var erro by remember { mutableStateOf<ErroLancamento?>(null) }
    var erroCompra by remember { mutableStateOf<ErroCompra?>(null) }
    var falha by remember { mutableStateOf<FalhaNoPrevisto?>(null) }
    // A resposta do servidor pode chegar com o formulário já fechado, e outro no lugar dele.
    var aberto by remember { mutableStateOf(true) }
    DisposableEffect(Unit) { onDispose { aberto = false } }

    val dia = LocalDate.parse(data)
    val statusEfetivo = status ?: if (dia.isAfter(hoje)) StatusLancamento.PREVISTO else StatusLancamento.REALIZADO
    val compraPrevista = naCompra && statusEfetivo == StatusLancamento.PREVISTO
    val centavos = Dinheiro.centavosDe(valor)
    val valorInvalido = valor.isNotBlank() && centavos == null
    val transferencia = !naCompra && natureza == Natureza.TRANSFERENCIA
    val nomeLongo = nomeDigitado?.let { NomesDosLugares.longo(descricao, it) } ?: false
    val doCartao = cadastros.cartoes.firstOrNull { it.id == cartao }
    // O final gravado vale no cartão da compra, mesmo que já tenha saído do cadastro.
    val finalGravado = compraOriginal?.takeIf { it.cartao == cartao }?.let { it.final ?: FinalDoCartao.SEM_FINAL }
    val numeroDeParcelas = parcelas.trim().toIntOrNull()?.takeIf { it in 1..ValidacaoCompra.PARCELAS_MAX }
    val faltaOFinal = doCartao != null && FinalDoCartao.falta(doCartao, final, finalGravado)
    val estornoGravado = compraOriginal?.estornadaEm?.toString().orEmpty()
    val manterEstorno = estornoVisto == null
    val estorno = (if (manterEstorno) estornoGravado else estornoEscolhido).takeIf { it.isNotEmpty() }?.let(LocalDate::parse)
    // O tipo Cartão é a opção null: a compra não é uma natureza de lançamento.
    val tipos: List<Natureza?> = when {
        compraOriginal != null -> listOf(null)
        soCategoria -> listOf(natureza)
        original != null -> listOf(Natureza.DESPESA, Natureza.RECEITA, Natureza.TRANSFERENCIA)
        else -> listOf(Natureza.DESPESA, Natureza.RECEITA, Natureza.TRANSFERENCIA, null)
    }

    val fecharGravado = {
        nomeDigitado?.let { cadastros.nomes.mudanca(descricao, it) }?.let(onDarNome)
        onFechar()
    }

    AlertDialog(
        onDismissRequest = onFechar,
        modifier = Modifier.safeDrawingPadding().ignorarToqueNoQueMudou(),
        properties = AcimaDoTeclado,
        title = { Text(nomeDado ?: original?.descricao ?: compraOriginal?.descricao ?: stringResource(R.string.lancamentos_novo)) },
        text = {
            // O do formulário: o de fora é o da tela de trás, e não fecharia o teclado.
            val foco = LocalFocusManager.current
            val rolagem = rememberScrollState()
            val recusa = when {
                naCompra -> erroCompra?.let { mensagemCompra(it) }
                falha != null -> falha?.let { mensagemDoPrevisto(it) }
                transferencia && erro == ErroLancamento.CONTA_INVALIDA -> stringResource(R.string.lancamentos_erro_conta_transferencia)
                else -> erro?.let { mensagem(it) }
            }
            CorpoDoFormulario(recusa, rolagem) {
                if (importado) Rotulo(stringResource(R.string.lancamentos_importado))
                if (doPush) {
                    Rotulo(
                        stringResource(
                            when {
                                naCompra -> R.string.compras_veio_do_push
                                aceitaNome -> R.string.lancamentos_veio_do_push
                                else -> R.string.transferencia_veio_do_push
                            },
                        ),
                    )
                }
                aviso?.let {
                    Rotulo(stringResource(R.string.caixa_de_entrada_aviso))
                    Text(it, style = MaterialTheme.typography.bodyMedium)
                }
                Opcoes(
                    rotulo = stringResource(R.string.lancamentos_natureza),
                    opcoes = tipos,
                    escolhida = if (naCompra) null else natureza,
                    texto = { tipo -> if (tipo == null) stringResource(R.string.lancamentos_cartao) else textoNatureza(tipo) },
                    enabled = editavel,
                ) {
                    naCompra = it == null
                    if (it != null) {
                        // A conta já escolhida vira a origem da transferência.
                        if (it == Natureza.TRANSFERENCIA && de.isEmpty()) de = conta
                        natureza = it
                    }
                }
                OutlinedTextField(
                    value = valor,
                    onValueChange = { valor = it },
                    label = { Text(stringResource(R.string.lancamentos_valor)) },
                    singleLine = true,
                    enabled = editavel,
                    isError = valorInvalido,
                    supportingText = if (valorInvalido) {
                        { Text(stringResource(R.string.lancamentos_valor_exemplo)) }
                    } else {
                        null
                    },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.fillMaxWidth(),
                )
                CampoData(dia, editavel) { data = it.toString() }
                if (aceitaNome) {
                    CampoNomeDoLugar(nomeDigitado ?: nomeDado ?: descricao, doBanco = descricao, longo = nomeLongo) { nomeDigitado = it }
                } else {
                    DescricaoComLugares(
                        descricao,
                        editavel,
                        lugares = if (descricao == completada) emptyList() else lugares.para(descricao),
                        cadastros = cadastros,
                        rolagem = rolagem,
                        onEscolher = { lugar ->
                            descricao = lugar.nome
                            completada = lugar.nome
                            naCompra = lugar.natureza == null
                            lugar.natureza?.let { natureza = it }
                            val campos = CamposDoLugar(conta, de, para, cartao, categoria, final).com(lugar, doLugar, contaInicial.orEmpty())
                            doLugar = CamposDoLugar.de(lugar)
                            conta = campos.conta
                            de = campos.de
                            para = campos.para
                            cartao = campos.cartao
                            final = campos.final
                            categoria = campos.categoria
                            foco.clearFocus()
                        },
                    ) { descricao = it }
                }
                Opcoes(
                    rotulo = stringResource(R.string.lancamentos_status),
                    opcoes = StatusLancamento.entries,
                    escolhida = statusEfetivo,
                    texto = {
                        stringResource(if (it == StatusLancamento.PREVISTO) R.string.lancamentos_previsto else R.string.lancamentos_realizado)
                    },
                    enabled = editavel,
                ) { status = it }
                if (naCompra) {
                    CamposDaCompra(
                        cadastros,
                        compraOriginal,
                        cartao,
                        finais = doCartao?.let { FinalDoCartao.paraEscolher(it, finalGravado) }.orEmpty(),
                        final,
                        parcelas,
                        numeroDeParcelas,
                        Faturas.diaNaFatura(dia, compraPrevista, hoje),
                        editavel,
                        onCartao = {
                            // O final é do cartão que estava escolhido.
                            if (it != cartao) final = ""
                            cartao = it
                        },
                        onFinal = { final = it },
                    ) { parcelas = it }
                    // A parcelada nunca entra na média.
                    if (numeroDeParcelas == 1) {
                        LinhaDeMarca(
                            stringResource(R.string.compras_fora_da_media),
                            stringResource(R.string.compras_fora_da_media_dica),
                            foraDaMedia,
                        ) { foraDaMedia = it }
                    }
                    if (compraOriginal != null && !compraPrevista) {
                        CampoEstorno(
                            compra = compraOriginal.copy(
                                data = dia,
                                valorCentavos = -(centavos ?: 0),
                                parcelas = numeroDeParcelas ?: 1,
                                prevista = false,
                            ),
                            cartao = doCartao,
                            hoje = hoje,
                            dia = estorno,
                        ) {
                            val visto = estornoVisto ?: estornoGravado
                            estornoEscolhido = it?.toString().orEmpty()
                            // Marcar e desmarcar é não ter mexido.
                            estornoVisto = visto.takeIf { estornoEscolhido != visto }
                        }
                    }
                } else if (statusEfetivo == StatusLancamento.PREVISTO) {
                    OpcoesValorConfirmado(valorConfirmado, editavel) { valorConfirmado = it }
                }
                if (transferencia) {
                    // Só o importado chega sem conta: o caixa todo, como na planilha.
                    val semConta = if (importado) listOf("" to stringResource(R.string.lancamentos_sem_conta)) else emptyList()
                    Seletor(
                        stringResource(R.string.lancamentos_de),
                        // A conta da despesa e da receita vira a origem: arquivada, ela também continua entre as opções.
                        semConta + opcoesDeTransferencia(
                            cadastros.contas,
                            if (pontasOriginais != null) pontasOriginais.first else original?.conta,
                        ),
                        de,
                        enabled = editavel,
                    ) { de = it }
                    Seletor(
                        stringResource(R.string.lancamentos_para),
                        semConta + opcoesDeTransferencia(cadastros.contas, pontasOriginais?.second),
                        para,
                        enabled = editavel,
                    ) { para = it }
                } else if (!naCompra) {
                    Seletor(
                        stringResource(R.string.lancamentos_conta),
                        listOf("" to stringResource(R.string.lancamentos_sem_conta)) + opcoesDeConta(cadastros.contas, original?.conta),
                        conta,
                        enabled = editavel,
                    ) { conta = it }
                }
                // A transferência não é receita nem despesa. Só a que não se edita mostra a categoria, que é o que muda nela.
                if (!transferencia || soCategoria) {
                    val previstoDaRecorrencia = SugestaoDeCategoria.previstoDaRecorrencia(original?.recorrencia, statusEfetivo)
                    val sugerida = when {
                        categoria.isNotEmpty() -> null
                        naCompra -> sugestao.paraCompra(descricao)
                        else -> sugestao.paraLancamento(descricao, natureza, previstoDaRecorrencia)
                    }
                    val nomeDaSugerida = nomesDasCategorias(cadastros.categorias)[sugerida]
                    Seletor(
                        stringResource(R.string.lancamentos_categoria),
                        listOf("" to stringResource(R.string.lancamentos_sem_categoria)) +
                            opcoesDeCategoria(cadastros.categorias, original?.categoria ?: compraOriginal?.categoria),
                        categoria,
                        enabled = !enviando,
                        // Acima do botão, para aparecer sem rolar: a categoria é o último campo.
                        sugestao = {
                            if (sugerida != null && nomeDaSugerida != null) BotaoSugestao(nomeDaSugerida) { categoria = sugerida }
                        },
                    ) { categoria = it }
                    TextButton(onClick = { cadastrando = true }, enabled = !enviando) { Text(stringResource(R.string.cadastros_nova_categoria)) }
                }
            }
        },
        confirmButton = {
            TextButton(
                onClick = {
                    val absoluto = centavos ?: 0
                    if (naCompra && compraOriginal != null && doPush) {
                        erroCompra = onSalvarCompra(
                            compraOriginal.copy(
                                categoria = categoria.ifEmpty { null },
                                estornadaEm = estorno,
                                foraDaMedia = foraDaMedia && numeroDeParcelas == 1,
                            ),
                            manterEstorno,
                        )
                        if (erroCompra == null) fecharGravado()
                        return@TextButton
                    }
                    if (naCompra) {
                        erroCompra = onSalvarCompra(
                            Compra(
                                id = compraOriginal?.id.orEmpty(),
                                cartao = cartao,
                                data = dia,
                                descricao = descricao,
                                valorCentavos = -absoluto,
                                parcelas = numeroDeParcelas ?: 0,
                                categoria = categoria.ifEmpty { null },
                                origem = compraOriginal?.origem ?: Origem.MANUAL,
                                // O campo do estorno some na prevista, e a marca sai com ele.
                                estornadaEm = estorno.takeUnless { compraPrevista },
                                foraDaMedia = foraDaMedia && numeroDeParcelas == 1,
                                prevista = compraPrevista,
                                final = doCartao?.let { FinalDoCartao.daCompra(it, final, finalGravado) },
                            ),
                            compraOriginal != null && manterEstorno,
                        )
                        if (erroCompra == null) onFechar()
                        return@TextButton
                    }
                    val confirmado = statusEfetivo == StatusLancamento.PREVISTO && valorConfirmado
                    val novo = when {
                        original != null && soCategoria -> original.copy(categoria = categoria.ifEmpty { null })
                        transferencia -> {
                            val gravacao = Transferencia.gravacao(de, para, absoluto, cadastros.contas, original?.conta)
                            Lancamento(
                                id = original?.id.orEmpty(),
                                data = dia,
                                descricao = descricao,
                                valorCentavos = gravacao.valorCentavos,
                                status = statusEfetivo,
                                natureza = natureza,
                                conta = gravacao.conta,
                                contraConta = gravacao.contraConta,
                                recorrencia = original?.recorrencia,
                                valorConfirmado = confirmado,
                            )
                        }
                        else -> Lancamento(
                            id = original?.id.orEmpty(),
                            data = dia,
                            descricao = descricao,
                            valorCentavos = if (natureza == Natureza.RECEITA) absoluto else -absoluto,
                            status = statusEfetivo,
                            natureza = natureza,
                            conta = conta.ifEmpty { null },
                            categoria = categoria.ifEmpty { null },
                            recorrencia = original?.recorrencia,
                            valorConfirmado = confirmado,
                        )
                    }
                    falha = null
                    enviando = true
                    erro = onSalvar(novo, abertoPrevisto) {
                        enviando = false
                        falha = it
                        if (it == null && aberto) fecharGravado()
                        aberto
                    }
                    if (erro != null) enviando = false
                },
                enabled = !enviando && if (soCategoria) !nomeLongo else (
                    centavos != null && centavos > 0 && descricao.isNotBlank() &&
                        (!transferencia || (de.isNotEmpty() && para.isNotEmpty() && de != para)) &&
                        (!naCompra || (cartao.isNotEmpty() && numeroDeParcelas != null && !faltaOFinal))
                    ),
            ) { Text(stringResource(if (enviando) R.string.lancamentos_salvando else R.string.lancamentos_salvar)) }
        },
        dismissButton = {
            Row {
                if (original != null && original.origem != Origem.IMPORT) {
                    TextButton(
                        onClick = {
                            // Como no Salvar, o que já foi pago fica como está: o formulário ainda mostra o previsto.
                            if (abertoPrevisto && !aindaPrevisto(original)) {
                                falha = FalhaNoPrevisto.MUDOU
                            } else {
                                onApagar(original)
                                onFechar()
                            }
                        },
                        enabled = !enviando,
                    ) { Text(stringResource(R.string.lancamentos_apagar)) }
                }
                if (compraOriginal != null) {
                    TextButton(onClick = {
                        onApagarCompra(compraOriginal)
                        onFechar()
                    }) { Text(stringResource(R.string.lancamentos_apagar)) }
                }
                TextButton(onClick = onFechar) { Text(stringResource(R.string.lancamentos_cancelar)) }
            }
        },
    )
    // Depois do formulário, para abrir por cima dele, que fica como está.
    if (cadastrando) {
        DialogoCategoria(
            original = null,
            cadastros = cadastros,
            onSalvar = { nova ->
                when (val resultado = onCadastrarCategoria(nova)) {
                    is NovaCategoria.Gravada -> {
                        categoria = resultado.id
                        null
                    }
                    is NovaCategoria.Recusada -> resultado.erro
                }
            },
            onFechar = { cadastrando = false },
        )
    }
}

/**
 * O nome do lugar do que veio do push, com o texto que o banco mandou embaixo.
 *
 * @param doBanco o texto do aviso. O campo vazio, ou igual a ele, tira o nome dado.
 * @param longo se o [nome] passa do limite.
 */
@Composable
private fun CampoNomeDoLugar(nome: String, doBanco: String, longo: Boolean, onMudar: (String) -> Unit) {
    OutlinedTextField(
        value = nome,
        onValueChange = onMudar,
        label = { Text(stringResource(R.string.lancamentos_nome_do_lugar)) },
        singleLine = true,
        isError = longo,
        supportingText = {
            Text(
                if (longo) {
                    stringResource(R.string.lancamentos_erro_nome_longo, NomesDosLugares.NOME_MAX)
                } else {
                    stringResource(R.string.lancamentos_nome_do_lugar_dica, doBanco)
                },
            )
        },
        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words),
        modifier = Modifier.fillMaxWidth(),
    )
}

/** Guarda os [CamposDoLugar] quando a tela gira. */
private val SalvaCamposDoLugar = listSaver<CamposDoLugar, String>(
    save = { listOf(it.conta, it.de, it.para, it.cartao, it.categoria, it.final) },
    restore = { CamposDoLugar(conta = it[0], de = it[1], para = it[2], cartao = it[3], categoria = it[4], final = it[5]) },
)

/** Por que a edição de um previsto não foi salva. */
@Composable
internal fun mensagemDoPrevisto(falha: FalhaNoPrevisto): String = when (falha) {
    FalhaNoPrevisto.SEM_CONEXAO -> stringResource(R.string.previsto_sem_conexao)
    FalhaNoPrevisto.MUDOU -> stringResource(R.string.confirmar_mudou)
    FalhaNoPrevisto.RECUSADA -> stringResource(R.string.lancamentos_falha_ao_salvar)
}

@Composable
internal fun mensagem(erro: ErroLancamento): String = when (erro) {
    ErroLancamento.DESCRICAO_VAZIA -> stringResource(R.string.lancamentos_erro_descricao_vazia)
    ErroLancamento.DESCRICAO_LONGA ->
        stringResource(R.string.lancamentos_erro_descricao_longa, ValidacaoLancamento.DESCRICAO_MAX)
    ErroLancamento.VALOR_INVALIDO -> stringResource(R.string.lancamentos_erro_valor)
    ErroLancamento.REALIZADO_FUTURO -> stringResource(R.string.lancamentos_erro_realizado_futuro)
    ErroLancamento.CONTA_INVALIDA -> stringResource(R.string.lancamentos_erro_conta)
    ErroLancamento.CONTRA_CONTA_INVALIDA -> stringResource(R.string.lancamentos_erro_contra_conta)
    ErroLancamento.CATEGORIA_INVALIDA -> stringResource(R.string.lancamentos_erro_categoria)
    ErroLancamento.NATUREZA_INVALIDA -> stringResource(R.string.lancamentos_erro_natureza)
    ErroLancamento.IMPORTADO_IMUTAVEL -> stringResource(R.string.lancamentos_erro_importado)
    ErroLancamento.DO_PUSH_IMUTAVEL -> stringResource(R.string.lancamentos_erro_do_push)
    ErroLancamento.RECORRENCIA_IMUTAVEL -> stringResource(R.string.lancamentos_erro_recorrencia)
    ErroLancamento.INDISPONIVEL -> stringResource(R.string.lancamentos_erro_indisponivel)
    ErroLancamento.CARTAO_INVALIDO -> stringResource(R.string.lancamentos_erro_cartao)
    ErroLancamento.FATURA_SEM_VALOR_DO_BANCO -> stringResource(R.string.faturas_erro_so_a_data)
}
