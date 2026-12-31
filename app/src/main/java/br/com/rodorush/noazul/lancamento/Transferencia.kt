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
     * fluxo de caixa ou já era a conta do [original], e senão o [para]. Quando nenhum dos dois serve,
     * fica o [de], e a validação recusa.
     *
     * @param valorCentavos o valor transferido, positivo.
     * @param original o lançamento como está gravado, ou `null` numa transferência nova. A conta dele
     * continua valendo depois de sair do fluxo de caixa, e a transferência não vira de lado ao ser editada.
     */
    fun gravacao(de: String, para: String, valorCentavos: Long, contas: List<Conta>, original: Lancamento?): Gravacao {
        val serveDeConta = { id: String -> id == original?.conta || contas.any { it.id == id && it.fluxoDeCaixa } }
        return if (serveDeConta(de) || !serveDeConta(para)) {
            Gravacao(de, para, -valorCentavos)
        } else {
            Gravacao(para, de, valorCentavos)
        }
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
