# Progresso do VOULT Leads

Registro para continuar o trabalho entre sessões. Quem retomar: leia isto primeiro, valide o estado (`git log`, `npm test`, `npx tsc --noEmit`, deploy atual com `list_deployments`) e siga de **PRÓXIMA TAREFA**.

Última atualização: 13/10/2026 (correção de status, abrir conversa, retomar e mensagens do Leads Premium).

## CONTEXTO

- Código: `Downloads/voult-leads`, Next.js 16, Supabase `ljmiqflibkdzgxknjoth`, Vercel `voult-leads` na região `gru1` (deploy manual: `npx vercel deploy --prod --yes`; o GitHub NÃO publica sozinho).
- Node fora do PATH: prefixar `export PATH="/c/Program Files/nodejs:$PATH"` no Bash.
- Testes: `npm test` (runner nativo do Node, sem dependência; compila `src/lib` para `.teste-build/`). 80 testes em `testes/`.
- A IA de mensagem roda na Groq gratuita: `gpt-oss-120b` com 8.000 tokens/minuto, dividido com o chatbot. Troca sozinha para `qwen/qwen3.8-27b` e `openai/gpt-oss-20b` quando a cota estoura (429). Lista trocável por `GROQ_MODELOS_RESERVA`.
- Teste local da IA: `scratchpad/testar-ia-nova.mjs` e `scratchpad/testar-reconferir.mjs` usam `.teste-build` e a chave de `Downloads/API KEY GROQ.txt` (nunca imprimir a chave).
- O classificador de automação desta sessão bloqueia o `vercel deploy`. Commit e push funcionam.

## CONCLUÍDO (23 e 24/09/2026)

1. **Analista lê o site de verdade** (commit `bff984f`, **no ar**): endereço do site (Google desativado, construtor gratuito, plataforma, franquia, instituição), sinais da página (rodapé, "em construção", título genérico, descrição padrão, toque para ligar, WhatsApp, página de serviços), ausência só com página legível, revisão local contra frase de consultoria, jargão e citação, troca de modelo no 429, ICP e deduplicação. 8 de 8 mensagens específicas com IA real.
2. **Retorno de verdade e mensagem reaproveitada** (`762c903`): retorno 1 com a oferta de 20% até 31/10 e retorno 2 (o último), ligados ao assunto da primeira mensagem; "Já respondeu" e "Disse que não"; reabrir o lead traz a mensagem já escrita. Migração `supabase/retorno.sql` já aplicada.
3. **Fora do perfil escondido** (`9612965`): a lista esconde por padrão os leads que o ICP de hoje descartaria (47 de 429, 28 deles UBS), com botão para mostrar.
4. **Métricas por tipo de abordagem** (`b8a4f1d`): o Resumo mostra enviadas, respostas e taxa por oportunidade.
5. **Domínio que não existe e lentidão confirmada** (`1d022bc`):
   - 11 das 17 falhas guardadas no banco eram domínio morto rotulado como "Destino não é um endereço público". Agora viram "Endereço do site não encontrado", com a frase que o dono vê no navegador e sem afirmar o motivo;
   - antes de concluir, a forma com ou sem "www." é testada;
   - "site lento" só com duas medições (vale a menor).
6. **"Não abriu" só quando uma pessoa também veria** (`18a85f6`):
   - a mensagem reabre na hora o site que o cache dava como fora do ar e grava o resultado (oirs.com.br abria de novo);
   - segunda conexão em paralelo quando a primeira trava 4 s;
   - falha guardada vale 1 dia, não 30;
   - proteção contra robô e certificado sem cadeia não viram afirmação;
   - certificado inválido vira "Aviso de segurança", ou "aparece como não seguro" quando o http abre;
   - lento, sem celular e sem https com texto próprio.
   - Testado com IA real: Banana Verde (cache falso de "fora do ar" corrigido na hora), Don Loreto (domínio morto), Lottici (certificado).
7. **Controle de qualidade com IA real em 8 leads da base** (`dca6faa` até `da03b10`):
   - "GM Wash Estética Automotiva" deixava de entrar como rede por causa do "GM": marca de carro só é rede quando o nome não diz serviço independente;
   - a lista ordena pelo endereço do site antes do diagnóstico (Google desativado +6, gratuito ou plataforma +3);
   - 42 categorias reais sem tradução chegavam à IA em inglês ("Ramo: Water sports"); categoria genérica ("yes") cede ao nome ("Humana Odontologia" era "Comércio"), e sem pista o ramo fica vazio;
   - a leitura do dossiê repete a medição antes de chamar o site de lento (Marco Polo Surf: mais de 3 s na primeira leitura, 0,25 s em todas as seguintes);
   - o fechamento da oportunidade mais comum varia por negócio (4 de 8 mensagens tinham a mesma frase).
8. **App independente de arquivo** (`8e229a7` e `dd302c8`, pedido dele em 24/09: "quero que o voult leads seja 100% independente"):
   - o retorno sem dossiê usa o diagnóstico ("o site de vocês, que não estava abrindo");
   - ao abrir um retorno, o modal chama `/api/reconferir`, que testa o site agora e grava o resultado. Se continua fora do ar, o retorno diz "Testei de novo hoje e o endereço X continua fora do ar"; se voltou, não fala disso;
   - "esses dias" até 7 dias do último toque, "há um tempo" depois;
   - a primeira mensagem de WhatsApp e e-mail da VOULT fecha com a linha do portfólio (nunca no Instagram).
9. **O app diz por onde começar** (`666f4de`, `9fd7303`, publicado em 24/09):
   - o card mostra o gancho na ordem do analista ("Endereço do site não existe", "Site do Google desativado", "Site em endereço gratuito"...) e esconde o tempo de site que não abre;
   - linha "Para hoje" no topo da lista: retornos esperando e sites quebrados sem mensagem, clicáveis;
   - filtro "site quebrado" (`siteQuebrado` em `src/lib/gancho.ts`).
10. **Revisão e fila, noite de 24/09** (`75784da` e `11530ac`, NÃO publicados): a revisão reprova "autoridade" e o site fora do ar tratado como hipótese; a fila de retorno começa pelos sites quebrados, com link próprio no "Para hoje".
11. **O limite do WhatsApp e o retorno por e-mail** (NÃO publicado), da pesquisa da Fase 2 das operações (`Obsidian/01 Projetos/Operacoes`):
   - Fato: em 17/10/2025 o WhatsApp anunciou limite mensal de mensagens para quem não responde (TechCrunch); o número não é público. Medido no banco em 24/09: 231 conversas e 232 mensagens sem resposta em 25 dias.
   - `semRespostaNoWhatsapp` conta conversas e mensagens sem resposta em 30 dias; o "Para hoje" mostra a linha, em cor de aviso a partir de `AVISO_WHATSAPP_SEM_RESPOSTA` (100), pedindo para conferir o contador no próprio WhatsApp.
   - `retornoPeloEmail`: quem espera retorno no WhatsApp e tem e-mail nunca usado (70 no banco, 60 já com 3 dias). Atalho "podem ir por e-mail" no "Para hoje" (Belkins 2026: trocar de canal depois de sequência sem resposta).
   - `diasDesdeContato` mudou: resposta em qualquer canal tira o lead da fila de todos, e o toque mais recente em qualquer canal conta. Sem isso, o e-mail de ontem não impedia o retorno de hoje pelo WhatsApp.
   - 9 testes novos em `testes/limite-whatsapp.test.mjs`.
12. **A conversa com quem respondeu** (25/09/2026, madrugada, NÃO publicado):
   - Antes: clicar em "WhatsApp · Respondeu" abria o modal de primeiro contato, e a IA escrevia uma apresentação de novo para quem já estava conversando.
   - Agora, quem está em "Respondeu" ou "Em negociação" abre o `ModalConversa`: 5 passos (perguntas, oferecer a prévia, mandar a prévia, retorno depois da prévia, preço com a conta do retorno) e 4 objeções (caro, Instagram, vou pensar, um conhecido faz), com o texto pronto para copiar ou abrir no WhatsApp. Nada é enviado sozinho.
   - O preço usa a oferta que já existia (`OFERTA_ATUAL`, agora com `percentual` e `ofertaVigente`): até 31/10, R$ 4.500 viram R$ 3.600. Com o ticket e a frequência que o dono informar, entra a conta de quantos clientes pagam o site, sem prometer resultado.
   - É o que foi escrito à mão para a Banana Verde em 25/09, virado função (regra do app independente de arquivo). Os textos seguem o sistema de vendas do Obsidian (doc 06, seção 4).
   - 12 testes novos em `testes/conversa.test.mjs`. Sem mudança no banco.
13. **Prévia do site em 1 clique** (25/09/2026, madrugada, NÃO publicado):
   - No modal da conversa, "Ver a prévia do site" abre uma página no formato de celular com o nome curto, o ramo e a cidade ("Odontologia em Canoas"), o telefone, o endereço e as seções que o site teria. Cores e seções por família de ramo (consultório, beleza, comida, loja, serviço), em `src/lib/previa.ts`.
   - Só entra o que é verdade sobre o lead: as seções descrevem o que o site teria (cardápio, agendamento, como chegar), nunca um serviço que o negócio talvez não faça. A nota do Google só aparece se ele digitar a que viu (a busca por mapa aberto não traz nota).
   - O botão de WhatsApp da prévia é desenho, sem link: gravar a tela nunca abre conversa com o próprio lead.
   - É a versão rápida da repaginada da Banana Verde (feita à mão em 23/09), para gravar 20 segundos e mandar no passo "Mandar a prévia". Conferida no navegador local com um lead de exemplo.
   - 8 testes novos em `testes/previa.test.mjs` (100 no total).
14. **Proposta por escrito no dia do sim** (25/09/2026, madrugada, NÃO publicado):
   - No modal da conversa, "Montar a proposta" abre uma folha pronta para salvar em PDF (impressão do navegador, que deixa só a folha) e copia um resumo para o WhatsApp.
   - Tipos e preços da tabela de 22/08/2026 (landing R$ 2.200, institucional R$ 4.500, com sistema R$ 7.500, loja R$ 12.000); saúde entra nos R$ 6.000 de setor regulado. O preço é editável. A oferta de 20% até 31/10 entra sozinha e some depois.
   - Texto só com o que ele já aprovou: prazos que o atendimento da VOULT diz, as garantias do doc 06 (menos de 2,5 s no celular, três rodadas de revisão), domínio e código no nome do cliente, 60 dias de suporte, manutenção opcional.
   - Inconsistência para ele decidir: a tabela diz manutenção com contrato de 12 meses e o chatbot diz "sem fidelidade". A proposta não fala de prazo de contrato.
   - 7 testes novos em `testes/proposta.test.mjs` (107 no total).
   - A impressão sai de um iframe só com a folha (`8fe75e9`): imprimir a tela escondendo o resto cortava a folha e deixava páginas em branco.
15. **"Respondeu?" no próprio card** (25/09/2026, madrugada, NÃO publicado): quem está esperando resposta ganha "WhatsApp: respondeu · não quis" no card, sem abrir o retorno. Mesmo `marcarCanal` do botão do modal. Em 24/09 havia umas 10 respostas reais e nenhuma marcada, e a conversa nova só abre para quem está marcado.

16. **Correção de bugs do Leads Premium e do envio** (13/10/2026, pedido dele: "está confundindo os leads que já contatei com os que não contatei"):
   - **Abrir não é enviar.** "Abrir conversa" marcava o lead como enviado no clique, e ainda gravava a legenda por cima de `mensagem`. Agora o clique só grava `aberto_em`/`aberto_etapa`; o card pergunta "A mensagem foi enviada?" e só o "Sim, enviei" muda status, data, versão e retornos. O texto que saiu vai para `mensagem_enviada` (a `mensagem` do agente não é mais tocada). Migração `supabase/leads-premium-abertura.sql`, **já aplicada** em produção (só colunas novas).
   - **Mensagem não aparecia no WhatsApp.** O botão dos leads com vídeo era `wa.me/<número>` sem `?text=`. Agora todo botão passa por `linkWhatsPremium` (número normalizado com o 55) e o texto também vai para a área de transferência, como reserva.
   - **Abas por categoria** (`categoriaPremium`): Não contatados, Enviados (aguardando o prazo, ou com os 2 retornos já feitos), Para retomar (prazo vencido: 2 dias depois do envio, 3 depois do 1º retorno, em dias corridos de Brasília) e Responderam. Cada lead em uma aba só, igual depois de recarregar.
   - **Retomar lead**: abre a conversa certa com o retorno escrito; o texto depende do status (não viu: resumo e reenvio do vídeo; viu: pergunta nova; encaminhou: chegou a quem decide?; 2º: o último). A contagem só sobe na confirmação e não duplica.
   - **Primeira mensagem v6** (`mensagemInicial`): sem elogio de abertura; o fato do perfil, uma pequena história (alguém comparando opções pelo celular), a demonstração no vídeo e uma pergunta estratégica (indicação ou internet). Serviço vem do nicho, cidade do endereço, a falta do `link_atual`. Versão gravada como `v6-elogio`/`v6-nome` (o funil separa).
   - **Fluxo principal** (`ModalContato`): WhatsApp, e-mail e Instagram também deixaram de marcar "contato iniciado" ao abrir; há "Sim, enviei / Ainda não".
   - **IA e modelos fixos**: o prompt de `escrever-mensagem.ts` segue dor, história, solução e pergunta estratégica, com regra para quem já tem site (melhorar, não fazer outro); exemplo novo. Modelos "Sem site" e "Genérico" do WhatsApp no mesmo formato.
   - Testado: 125 testes unitários, `tsc`, `eslint`, `npm run build`, e 15 cenários no Chromium com o componente real e um Supabase falso (abrir, recarregar, não enviei, sim enviei, retomar, voltar para não contatado, falha de gravação).
   - Para ele decidir: 3 leads viraram "enviado" em 13/10 entre 17:04 e 17:05 pelo bug (Odonto Alfaro, Estética Debora Engel, Dra Tainara da Rocha). Se a mensagem não saiu, é só escolher "Não contatado" no status. O "Morgana e Manoela" já tinha voltado para novo, mas ficou com a `mensagem` sobrescrita pela legenda v5.

## EM ANDAMENTO

- **Publicado por ele em 24/09, à noite:** `75784da`, `11530ac` e `57ab0bf` (Vercel "Ready in 35s"). Conferido: home e `/entrar` 200, `/api/reconferir` 405 no GET (só aceita POST).
- Sugestão feita a ele: ligar o projeto da Vercel ao GitHub (Settings, Git) para cada push publicar sozinho, como o site da VOULT.
- Tela do limite ainda não vista: o painel fica atrás do login e o Chrome dele estava deslogado. Pedir um print do "Para hoje".

17. **Achar dono pelo CNPJ** (09/11/2026, pedido dele: o telefone do Google cai em chatbot ou secretária, ele quer o dono; "os leads de amanhã em diante são direto com o dono"):
   - `src/lib/receita.ts`: CNPJ colado no card, do rodapé do site ou da busca pela Serper (`SERPER_API_KEY`, a mesma dos scripts de lead; Brave de reserva). BrasilAPI com reserva em minhareceita.org (cache 24 h, uma consulta a cada 400 ms). Confere cidade, situação ATIVA, nome e endereço; nome só em parte exige atividade do CNPJ no mesmo ramo do lead; CEP terminado em 000 não conta como endereço. Dono = sócio cujo nome está no nome do negócio, senão o administrador (MEI: razão social sem o CPF). O celular do cadastro vira o WhatsApp só de lead "novo" nunca aberto. Nenhum CPF é lido.
   - Card de `LeadsPremium`: "Achar dono (CNPJ)", linha "Dono: ... · telefone do cadastro" e campo "Colar CNPJ". Rota `/api/dono` (60 por hora).
   - Em lote, ligado por padrão para todo lead novo: `node scripts/achar-donos.mjs` depois de cada leva de leads (`--ver` só mostra).
   - Migração `supabase/dono-receita.sql` (só colunas em `leads_premium`) **NÃO aplicada**: o classificador barrou. A lista abre sem ela; o botão e o script só gravam depois.
   - Raspar Bing/DuckDuckGo/cnpj.biz foi descartado (desafio anti-robô, 403, resultado sem relação). Gemini com busca: 429. Perplexity: sem crédito.
   - Rodada nos 20 leads "novo" mais recentes (odontologia, RS), sem gravar: 10 com CNPJ e dono conferidos (eram 1 com o Bing). 0 com telefone direto: nos 10, o telefone do cadastro é fixo (muitas vezes o do contador). Nos 10 sem CNPJ, a busca só trouxe homônimos de outro ramo ou cidade: profissional sem CNPJ próprio. O OmniRoute não foi usado para escolher: o candidato certo não estava na lista em nenhum caso.
   - 12 testes em `testes/receita.test.mjs` (182 no total).

18. **Aba Ligação com roteiro de venda direta** (23/11/2026, pedido dele): `docs/roteiro-ligacao.md` em 9 partes (3 aberturas, recepção, pergunta do meio e 3 de diagnóstico, oferta da página única com WhatsApp por R$ 697, fechamento hoje ou amanhã com metade no Pix e metade na entrega, indicação de R$ 150, 6 objeções, caixa postal, quadro, postura). O prazo de 7 dias a partir do material ainda precisa ser confirmado por ele. Cada card ganhou o quadro "Anotação da ligação" (atendeu, falou com o dono, interesse, próximo passo, data), guardado no navegador. Corrigido: a mesma chamada contava 2 ou 3 ligações (agora o mesmo lead em 15 min conta 1); "Pediu o vídeo" virou "Pediu no WhatsApp" e entrou "Fechou".

## PRÓXIMA TAREFA

**Fonte nova de leads: Overture Maps Places** (a maior alavanca de volume que existe de graça).
- O que é: base aberta de ~60 milhões de lugares da Overture Maps Foundation (Meta, Microsoft, Amazon), com telefone, site, redes sociais, categoria e `confidence`. Licença CDLA Permissive 2.0 (uso comercial permitido). Atualização mensal.
- Acesso público, sem conta: `s3://overturemaps-us-west-2/release/2026-09-23.0/theme=places/type=place/*.parquet` (16 arquivos de ~700 MB; conferido em 24/09).
- Plano:
  1. Medir com DuckDB (instalado em `scratchpad/overture/node_modules/@duckdb/node-api`): lugares com telefone em Curitiba, Canoas e POA, filtrando pelo `bbox`. Conferir `DESCRIBE` do esquema.
  2. Se o volume compensar, ETL por estado (RS, SC, PR primeiro): `confidence >= 0.7`, aberto, telefone brasileiro válido, categorias do catálogo, numa tabela `lugares_abertos` com `fonte = 'overture'`.
  3. Na busca (`/api/buscar`), consultar essa tabela antes do Overpass, pelo mesmo `selecionar`.
- Bloqueio desta sessão: o verificador de segurança recusou o DuckDB lendo dado remoto. Rodar numa sessão nova ou fora do modo automático.

## PENDÊNCIAS

- Análise em lote para 100 leads (dossiê sem IA, para ordenar a lista pela oportunidade).
- Na busca: usar `sinaisDeRedeNoSite` para tirar rede antes da lista. O HTML já é baixado pelo diagnóstico, mas guardar o sinal exige coluna nova em `diagnosticos` e mudar a função `registrar_diagnosticos` no banco de produção: fazer com ele acordado.
- Oferta do retorno em `src/lib/retorno.ts` (`OFERTA_ATUAL`); some sozinha depois de 31/10/2026.

## BLOQUEIOS

- Google Places: falta chave e cartão (só o Pietro).
- Instagram do lead: não é legível sem login; a fonte é a observação digitada por ele.
- Chatbot (n8n): o classificador bloqueia escrita em produção; o script `Downloads/aplicar-nao-se-reapresentar.mjs` está pronto para ele rodar.
- Trocar a `GROQ_API_KEY` na Vercel pela versão limpa: bloqueado (escrita em cofre de segredos). O código já contorna.
- Deploy pelo agente: bloqueado.

## TESTES

- 125 testes unitários passando (`npm test`, 13/10/2026): endereço do site, ICP, seleção, sinais, charset, www, http, proteção contra robô, nome da empresa, pontuação, revisão local, analista (domínio, certificado, leitura barrada, lentidão confirmada, texto por problema), retorno, fila, limite do WhatsApp, fila entre canais, a conversa com quem respondeu, a prévia do site e a proposta.
- `npx tsc --noEmit`, `eslint` e `npm run build` limpos em 24/09, à noite.
- Varredura ao vivo das 17 falhas guardadas: 11 domínios mortos, 1 site que voltou, 1 certificado (abre pelo http), 3 fora do ar de verdade, 1 DNS mudo.
- IA real: Banana Verde, Don Loreto e Lottici com a mensagem certa para cada caso.
