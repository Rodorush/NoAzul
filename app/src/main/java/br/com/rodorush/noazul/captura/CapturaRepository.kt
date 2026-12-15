package br.com.rodorush.noazul.captura

/** Onde as capturas ficam guardadas. */
interface CapturaRepository {

    /**
     * Grava a captura na casa [hid] sem esperar o servidor. Sem rede, a escrita fica no cache
     * local e sobe quando a conexão volta.
     */
    fun gravar(hid: String, captura: Captura)
}
