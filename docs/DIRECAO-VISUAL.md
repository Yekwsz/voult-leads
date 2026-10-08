# Direção visual do VOULT Leads (08/10/2026)

Pedido do Pietro: o site da VOULT está profissional, o VOULT Leads está "cinza com laranja, morto". Mesmo sendo de uso próprio, tem que dar vontade de usar. Referências dele: (1) painel de cripto escuro com brilho laranja, (2) painel de faturas com pílulas, números grandes e um cartão claro de contraste, (3) dashboard escuro com barra lateral, KPIs em faixa, gráfico de linha e anel. Ele quer mais da 2 e da 3, na identidade da VOULT.

## Leitura
- **Quem usa:** só ele, todo dia, para decidir quem contatar hoje e ver se a constância está vindo. Usa no PC e às vezes no celular.
- **Design Read:** mesa de operação de vendas com cara de app financeiro; densidade média, contraste alto, movimento contido.
- **Dials:** sobriedade 7/10, energia 6/10, densidade 6/10.

## Direção: "Mesa de operação"
- **60% referência 3:** estrutura de app (barra lateral fixa com ícone e nome, item ativo em pílula acesa com brilho, faixa de KPIs com divisórias, gráfico de linha com área em gradiente, anel de taxa).
- **25% referência 2:** números grandes e tabulares, pílulas segmentadas, barras em segmentos, um único painel claro de contraste para "o que fazer hoje".
- **15% VOULT e referência 1:** grafite, laranja, vidro fosco com fio de luz no topo, brilho laranja radial atrás do conteúdo, a marca V.
- **Conceito próprio:** o app mede **constância de prospecção**. O laranja acende só no que é ação ou progresso (item ativo, contato feito, taxa); o resto é grafite. Nada de laranja decorativo.

## Tokens (origem)
| token | valor | de onde vem |
|---|---|---|
| fundo | #0A0B0D | grafite da VOULT escurecido, para os painéis ganharem relevo (ref 3) |
| painel | gradiente 160° de branco 5,5% a 1,5% + borda 8% + fio de luz no topo | vidro escuro do site da VOULT (`--glass-d-*`) |
| laranja ação | #E8763F (`--accent-lit`) | site da VOULT |
| laranja profundo | #C15F3C (`--accent`) | site da VOULT |
| verde de sucesso | #3DBE7A | sistema "vidro" dos posts da VOULT (respondeu, fechou) |
| texto | #F4F3EF / 62% / 40% | `--off` da VOULT e as duas opacidades do sistema vidro |
| claro de contraste | #F4F3EF com texto #14151A | `--off` e `--ink` da VOULT (ref 2, painel branco) |
| fonte | Inter Tight 300 a 600, números tabulares | mesma do site da VOULT |
| raio | 14 (controle), 20 (painel), 999 (pílula) | ref 2 e 3 |

## Motion (cada um com função)
1. **Marca viva:** o V da barra lateral entra desenhando e respira um brilho lento. Função: o app parecer ligado, não estático (pedido direto dele).
2. **Pílula ativa desliza** entre os itens da barra (layoutId). Função: o olho acompanha a troca de tela.
3. **Números contam** de 0 até o valor ao abrir o dashboard (0,8 s). Função: chamar atenção para o que mudou desde ontem.
4. **Linha do gráfico se desenha** da esquerda para a direita e o anel enche até a taxa. Função: ler o ritmo como movimento no tempo.
5. **Hover nos painéis** sobe 2 px e acende o fio de luz. Função: mostrar o que é clicável.
Tudo em transform e opacity; `reduzirMovimento` da configuração desliga todos.

## Estrutura da experiência
- Por que não "hero com título grande + logo" (o que existia)? Porque é app de uso diário, não página de venda: o primeiro olhar tem de responder "como estou e quem contato hoje".
- **Dashboard:** saudação com data e o botão Gerar lista; faixa de 4 KPIs (na lista, contatados, responderam, taxa de resposta); gráfico de contatos por dia (14 dias) + anel da taxa; painel claro "Para hoje" (retornos pendentes); cobertura de canais em barras segmentadas; tabela de desempenho por abordagem.
- **Demais abas** herdam o sistema: painel, campo, pílula e botões novos.

## Celular
Barra lateral vira barra superior com a marca e uma fileira de pílulas roláveis com as abas; KPIs em 2 colunas; gráfico e anel empilhados; "Para hoje" logo depois dos KPIs.

## Auditoria anti-genérico (registro das trocas)
- Hero com título de landing page dentro de um app: removido.
- Logo em cartão estático ocupando meia tela: virou marca animada pequena na barra lateral.
- Quatro cartões iguais com ícone no canto (padrão de template): virou faixa única com divisórias e números grandes.
- Barras de altura cheia sem leitura: virou linha com área, eixo e pontos com valor.
