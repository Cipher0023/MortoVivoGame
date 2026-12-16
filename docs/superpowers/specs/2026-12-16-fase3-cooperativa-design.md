# Fase 3 — cooperativa (menino + menina)

## Intenção
Fase no estilo Lost Vikings: uma criança só, trocando entre o menino e a menina
(TROCAR / ESPERAR, que já existem). Cada trecho só passa com a ajuda do outro, e
a fase **só termina com os dois na saída**. A página da fase 3 no livro é "as
mãos": a ajuda nova do menino é dar pezinho, com as mãos.

## Metas
- Os dois personagens são indispensáveis. O menino ganha uma ajuda que só ele faz.
- **Toda interação é clara pra criança**, sem ler manual (ver "Clareza").
- Montada no editor de fases (`fase3.json`), com música própria depois.

## Fora do escopo
- Duas pessoas jogando ao mesmo tempo.
- Arte final da fase. Enquanto não chega, usa o cenário atual com um filtro (`look`).

## Anti-metas
- Ficar preso sem saber o que fazer. Um deles nunca pode ficar travado sem volta
  (se ficar, a fase precisa poder recomeçar, como já acontece ao morrer).

## Abordagens
- A: usar só as ajudas que já existem. Rápido, mas o menino continua sendo um coadjuvante.
- **B (escolhida):** A + a ajuda nova "dar pezinho", só do menino.

## Regras novas
1. **Saída para dois.** Quem chega primeiro fica na saída e mostra o contador
   "1/2" em cima dela, com o rosto de quem falta. A fase só termina quando os
   dois estão na área da saída. Isso vale para toda fase com os dois personagens
   (fase com um só continua como hoje).
2. **Dar pezinho.** Com o menino parado no chão, a menina encosta nele e pula: ela
   sobe num pulo bem mais alto, cerca de 3 blocos (o normal é ~1,5). O menino faz a
   animação de mãos juntas para cima. Só funciona nesse sentido: o menino não
   recebe pezinho.

## As ajudas da fase (ordem de aprendizado, uma por trecho)
1. **Pezinho.** Tem uma beirada alta que só a menina alcança com pezinho. Lá em
   cima ela puxa uma alavanca que baixa uma escada para o menino.
2. **Segurar o botão.** O menino fica sobre o botão de segurar e a porta abre. A
   menina passa e, do outro lado, acerta um botão de parede com o braço. Isso fixa
   uma ponte para o menino passar.
3. **Trampolim de ossos.** A menina desmonta, o menino quica nela até uma
   plataforma e ali puxa a menina (puxar 1 bloco, que já existe) ou aciona algo
   para ela subir.
4. **Água.** O menino atravessa a água e a menina puxa ele para fora. Ou o
   contrário, aproveitando que os dois se afogam.
5. **Saída.** Os dois juntos.

O builder pode ajustar o layout e a ordem no editor, desde que cada trecho
ensine uma ajuda de cada vez.

## Clareza das interações
- **Ícone de ajuda sobre o parceiro.** Quando a ajuda está disponível agora, aparece
  um balão em cima do parceiro: mãos (pezinho), mão estendida (puxar), ossos
  (trampolim). Ele some quando a ajuda deixa de estar disponível. O mesmo ícone
  aparece no botão de toque, se houver.
- **Placas.** Uma placa no começo de cada trecho, com desenho e frase curta, por
  exemplo "Junte os dois: o menino dá pezinho!". As placas (Sign) já existem.
- **Fio de conexão.** O fio de cor que já liga os botões ao que eles abrem
  continua.
- **Saída.** O contador "1/2" e o rosto de quem falta, como na regra 1.
- **Troca.** Se o personagem ativo ficar parado ~8 s sem conseguir avançar, o botão
  TROCAR pisca uma vez como dica.

## Restrições
- Não mexer em `code` nem em `symbols` da fase 3 (o livro já foi impresso).
- Ligar `headPower` na fase 3 é decisão do builder. Sugestão: ligar só se algum
  trecho usar a cabeça.
- Nada pode quebrar as fases 1 e 2. Elas têm um personagem só e não são afetadas
  pela saída para dois.

## Fica com o builder
- Os números do pezinho (força do pulo, distância para encostar) e o tamanho dos ícones.
- Se o ícone usa arte provisória (formas simples) até chegar arte do ilustrador.
