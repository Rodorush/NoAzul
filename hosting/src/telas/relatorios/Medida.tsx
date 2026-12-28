/**
 * Uma barra com o tamanho do valor diante do [maximo] da lista, e um risco na média. O valor e a média estão escritos ao
 * lado, e quem ouve a página não precisa dela.
 */
export function Medida({ valor, media, maximo }: { valor: number; media: number | null; maximo: number }) {
  const parte = (centavos: number) => `${maximo <= 0 ? 0 : (Math.max(centavos, 0) / maximo) * 100}%`;
  return (
    <span className="medida" aria-hidden="true">
      <span style={{ width: parte(valor) }} />
      {media !== null && media > 0 && <i style={{ left: parte(media) }} />}
    </span>
  );
}
