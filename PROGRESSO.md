# Progresso do VOULT Leads

Registro para continuar o trabalho entre sessões. Quem retomar: leia isto primeiro, valide o estado (`git log`, `npm test`, `npx tsc --noEmit`, deploy atual com `list_deployments`) e siga de **PRÓXIMA TAREFA**.

Última atualização: 24/09/2026, madrugada (sessão autônoma).

## CONTEXTO

- Código: `Downloads/voult-leads`, Next.js 16, Supabase `ljmiqflibkdzgxknjoth`, Vercel `voult-leads` (deploy manual: `npx vercel deploy --prod --yes`; o GitHub NÃO publica sozinho).
- Node fora do PATH: prefixar `export PATH="$PATH:/c/Program Files/nodejs"` no Bash.
- Testes: `npm test` (runner nativo do Node, sem dependência; compila `src/lib` para `.teste-build/`). 48 testes em `testes/`.
- A IA de mensagem roda na Groq gratuita: `gpt-oss-120b` com 8.000 tokens/minuto, dividido com o chatbot. Troca sozinha para `qwen/qwen3.8-27b` e `openai/gpt-oss-20b` quando a cota estoura (429). Lista trocável por `GROQ_MODELOS_RESERVA`.
- Teste local da IA: `scratchpad/testar-ia-nova.mjs` usa `.teste-build` e a chave de `Downloads/API KEY GROQ.txt` (nunca imprimir a chave).
- O classificador de automação desta sessão passou a bloquear o `vercel deploy` a partir do segundo deploy da noite. Commit e push funcionam.

## CONCLUÍDO (23 e 24/09/2026)

1. **Analista lê o site de verdade** (commit `bff984f`, **no ar**):
   - endereço do site: Google desativado (`negocio.site`, 404 confirmado), construtor gratuito (Wix, Manus, Google Sites), página dentro de plataforma (iFood, Doctoralia, Autocarro), franquia, instituição;
   - sinais da página: ano do rodapé, "em construção", título genérico, descrição padrão, toque para ligar, WhatsApp, página de serviços/produtos/cardápio;
   - ausência só é afirmada com página legível (site por script chega vazio);
   - oportunidades novas `sem_dominio` e `site_parado`, argumentos em linguagem de dono e variados por negócio;
   - revisão local contra frase de consultoria repetida, jargão (SEO) e citação entre aspas;
   - troca de modelo na Groq em 429, teto de tempo da função, pontuação, nome com ponto/emoji, páginas ISO-8859-1;
   - ICP descarta OAB, federação, UBS/CAPS, `.gov/.edu/.org.br`, universidade e página de unidade de rede;
   - deduplicação não funde mais leads de plataforma; site compartilhado entre empresas sai das duas.
   - Testado com IA real em 8 negócios reais (HVPet, Santez, Venturini, Moishele, Cestas e Cestas, Alex Tavares, ALOL, Barreto): 8 de 8 mensagens específicas.
2. **Retorno de verdade e mensagem reaproveitada** (commit `762c903`, **no GitHub, falta publicar**):
   - retorno 1 (com a oferta de 20% até 31/10) e retorno 2 (o último), ligados ao assunto da primeira mensagem; para depois do segundo;
   - "Já respondeu" e "Disse que não" no modal de retorno; aviso se ainda não passaram 3 dias;
   - reabrir um lead traz a mensagem já escrita (30 dias) sem gastar a IA;
   - o dossiê guarda canal, `enviada_em` e o texto final enviado;
   - migração `supabase/retorno.sql` **já aplicada** no banco (aditiva).

## EM ANDAMENTO

- Publicar o commit `762c903`: `cd Downloads/voult-leads; npx vercel deploy --prod --yes` (bloqueado para o agente nesta sessão).

## PRÓXIMA TAREFA

**Fonte nova de leads: Overture Maps Places** (a maior alavanca de volume que existe de graça).
- O que é: base aberta de ~60 milhões de lugares da Overture Maps Foundation (Meta, Microsoft, Amazon), com telefone, site, redes sociais, categoria e `confidence`. Boa parte dos telefones vem de páginas de empresas no Facebook, ou seja, publicados pela própria empresa. Licença CDLA Permissive 2.0 (uso comercial permitido). Atualização mensal.
- Acesso público, sem conta: `s3://overturemaps-us-west-2/release/2026-09-23.0/theme=places/type=place/*.parquet` (16 arquivos de ~700 MB; conferido em 24/09). Lista de releases: `https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/?list-type=2&prefix=release/&delimiter=/`.
- Plano:
  1. Medir com DuckDB (já instalado em `scratchpad/overture/node_modules/@duckdb/node-api`): lugares com telefone em Curitiba, Canoas e POA, filtrando pelo `bbox` (a leitura só baixa os grupos de linhas daquela área). Conferir `DESCRIBE` do esquema (campos `names.primary`, `categories.primary` ou `taxonomy`, `phones`, `websites`, `socials`, `addresses`, `confidence`, `operating_status`).
  2. Se o volume compensar (a hipótese é 10x o OpenStreetMap), montar ETL por estado (RS, SC, PR primeiro): `confidence >= 0.7`, aberto, com telefone brasileiro válido, categorias dos nichos do catálogo. Gravar numa tabela `lugares_abertos` no Supabase (ou arquivo por estado), com `fonte = 'overture'`.
  3. Na busca (`/api/buscar`), consultar essa tabela como mais uma fonte, antes do Overpass, passando pelo mesmo `selecionar` (ICP, telefone compartilhado, dedup).
- Bloqueio desta sessão: o verificador de segurança da automação passou a recusar a execução do DuckDB (e o deploy). Rodar numa sessão nova ou fora do modo automático.

Depois, na busca: usar `sinaisDeRedeNoSite` para tirar rede antes da lista; velocidade.

Depois: ocultar da lista os leads antigos que o ICP de hoje descartaria (sem apagar nada), métricas por tipo de oportunidade, análise em lote.

## PENDÊNCIAS

- Métricas por tipo de oportunidade (depende de marcar "respondeu"; os botões do retorno ajudam).
- Análise em lote para 100 leads.
- Leads antigos ruins (instituição, rede) ainda aparecem na lista dele: ocultar pelo ICP na leitura.
- Oferta do retorno está em `src/lib/retorno.ts` (`OFERTA_ATUAL`); some sozinha depois de 31/10/2026.

## BLOQUEIOS

- Google Places: falta chave e cartão (só o Pietro).
- Instagram do lead: não é legível sem login; a fonte é a observação digitada por ele.
- Chatbot (n8n): o classificador bloqueia escrita em produção; o script `Downloads/aplicar-nao-se-reapresentar.mjs` está pronto para ele rodar.
- Trocar a `GROQ_API_KEY` na Vercel pela versão limpa: bloqueado (escrita em cofre de segredos). O código já contorna.
- Deploy pelo agente: bloqueado a partir do segundo deploy de 23/09 à noite.

## TESTES

- 48 testes unitários passando (`npm test`): endereço do site, ICP, seleção, sinais, charset, nome da empresa, pontuação, revisão local, analista, retorno e fila.
- `npx tsc --noEmit`, `eslint` e `npm run build` limpos em 24/09.
- Produção (`bff984f`): home 200, `/entrar` 200, `/api/mensagem` sem sessão 401.
- IA real: 8 de 8 mensagens geradas, todas aprovadas na revisão, com troca de modelo funcionando no 429.
