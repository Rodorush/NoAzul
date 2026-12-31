package br.com.rodorush.noazul.lancamento

import br.com.rodorush.noazul.cadastro.Conta

/**
 * A transferência como o casal a vê, de uma conta para outra, e como ela é gravada: a
 * [Lancamento.conta] é o lado do fluxo de caixa, a [Lancamento.contraConta] é a outra conta própria,
 * e o valor leva o sinal do lado da conta, negativo quando o dinheiro sai dela. O aporte sai da conta
 * do fluxo, e o resgate entra nela.
 */
object Transferencia {

    /** Como a transferência é gravada: a [conta], a [contraConta] e o valor com o sinal do lado da [conta]. */
    data class Gravacao(val conta: String, val contraConta: String, val valorCentavos: Long)

    /**
     * Como gravar a transferência de [de] para [para]. A conta do lançamento é o [de], se ele é do
     * fluxo de caixa ou já era a conta gravada, e senão o [para]. Quando nenhum dos dois serve,
     * fica o [de], e a validação recusa.
     *
     * @param valorCentavos o valor transferido, positivo.
     * @param contaOriginal a conta como está gravada, ou `null` numa transferência nova. Ela continua
     * valendo depois de sair do fluxo de caixa, e a transferência não vira de lado ao ser editada.
     */
    fun gravacao(de: String, para: String, valorCentavos: Long, contas: List<Conta>, contaOriginal: String?): Gravacao {
        val serveDeConta = { id: String -> id == contaOriginal || contas.any { it.id == id && it.fluxoDeCaixa } }
        return if (serveDeConta(de) || !serveDeConta(para)) {
            Gravacao(de, para, -valorCentavos)
        } else {
            Gravacao(para, de, valorCentavos)
        }
    }

    /**
     * Como gravar a transferência que se repete, de [de] para [para]. A conta que saiu do fluxo de
     * caixa dá lugar à outra ponta, se ela está nele, e o previsto volta a nascer. Com as duas fora, a
     * [contaOriginal] fica, e a transferência não vira de lado.
     *
     * @param valorCentavos o valor transferido, positivo.
     * @param contaOriginal a conta como está gravada, ou `null` numa recorrência nova.
     */
    fun gravacaoDaRecorrencia(
        de: String,
        para: String,
        valorCentavos: Long,
        contas: List<Conta>,
        contaOriginal: String?,
    ): Gravacao {
        val algumaNoFluxo = contas.any { it.fluxoDeCaixa && (it.id == de || it.id == para) }
        return gravacao(de, para, valorCentavos, contas, contaOriginal.takeUnless { algumaNoFluxo })
    }

    /**
     * De onde e para onde o dinheiro vai em [l]: o valor negativo sai da conta para a contraConta, e
     * o positivo entra na conta, vindo da contraConta. A conta `null` é o caixa todo, como na
     * transferência importada.
     */
    fun deEPara(l: Lancamento): Pair<String?, String?> = deEPara(l.conta, l.contraConta, l.valorCentavos)

    /** De onde e para onde o dinheiro vai, como em [deEPara], na transferência que ainda não é um lançamento. */
    fun deEPara(conta: String?, contraConta: String?, valorCentavos: Long): Pair<String?, String?> =
        if (valorCentavos < 0) conta to contraConta else contraConta to conta
}
