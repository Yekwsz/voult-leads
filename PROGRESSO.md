# Progresso do VOULT Leads

Registro para continuar o trabalho entre sessões. Quem retomar: leia isto primeiro, valide o estado (git log, `npx tsc --noEmit`, deploy atual) e siga de **PRÓXIMA TAREFA**.

Última atualização: 23/09/2026, noite (sessão autônoma).

## CONTEXTO

- Código: `Downloads/voult-leads`, Next.js 16, Supabase `ljmiqflibkdzgxknjoth`, Vercel `voult-leads` (deploy manual: `npx vercel deploy --prod --yes`, não é automático pelo GitHub).
- Node fora do PATH: prefixar `export PATH="$PATH:/c/Program Files/nodejs"` no Bash.
- Produção em 23/09 estava no commit `f6baa86`; o `b59d889` (correção do nome VOULT escrito errado pela IA) **não tinha sido publicado**, e por isso saíram mensagens com "VOULL" e "VOUT".
- A IA de mensagem roda em produção desde 21/09 (a chave tinha um BOM; `chaveDaGroq()` limpa). 32 dossiês gravados até 23/09.
- Teste local da IA: `scratchpad/testar-real.mjs` compila `src/lib` com o TypeScript do projeto e usa a chave de `Downloads/API KEY GROQ.txt` (nunca imprimir a chave).

## CONCLUÍDO

- Analista comercial: dossiê por lead, uma oportunidade por mensagem, revisão automática (regras + modelo), tabela `dossies`, painel "por que esta mensagem".
- Correção da chave da Groq (BOM) e do nome da empresa escrito errado.
- Busca: catálogo por raiz, estado inteiro e nacional, ICP (rede, instituição, grupo), telefone fixo aceito, teto duro de tempo.

## EM ANDAMENTO

Bloco 1, qualidade da mensagem (a partir dos 32 dossiês reais):
- [ ] Ler mais sinais concretos do site: rodapé com ano antigo, página "em construção", endereço sem domínio próprio (wixsite, linktree, google sites), título genérico ("Home"), telefone sem toque para ligar, página de serviços/produtos/cardápio.
- [ ] Oportunidades novas no analista a partir desses sinais, em linguagem de dono de negócio (sem "SEO local básico").
- [ ] Revisão local contra frases gastas ("reforçar a credibilidade e facilitar a decisão", "alinhada à identidade") e contra citação longa do site entre aspas.
- [ ] Pontuação: cumprimento e fim de parágrafo.
- [ ] Publicar (inclui a correção do nome que estava parada).

## PRÓXIMA TAREFA

Bloco 1 acima, depois:
- Bloco 2: reaproveitar o dossiê já escrito ao reabrir um lead (hoje cada abertura gasta uma chamada da IA e troca o texto), com canal gravado no dossiê.
- Bloco 3: retorno (follow-up) com contexto do dossiê para quem não respondeu.
- Bloco 4: busca (rede pelo site dentro da busca, fonte gratuita nova, velocidade).

## PENDÊNCIAS

- Métricas por tipo de oportunidade (depende de marcar "respondeu").
- Análise em lote para 100 leads.
- Mostrar e ocultar leads que o ICP descartaria entre os já salvos.
- Leads de instituição pública (UBS, CAPS, "Centro de Atenção à Saúde") ainda passam no ICP.

## BLOQUEIOS

- Google Places: falta chave e cartão (só o Pietro).
- Instagram do lead: não é legível sem login; a fonte é a observação digitada por ele.
- Chatbot (n8n): o classificador de automação bloqueia escrita em produção; o script `Downloads/aplicar-nao-se-reapresentar.mjs` está pronto para ele rodar.
- Trocar a `GROQ_API_KEY` na Vercel pela versão limpa: bloqueado pelo classificador (escrita em cofre de segredos). O código já contorna.

## TESTES

- 21 e 22/09: IA testada com chave real (Banana Verde e consultório de Curitiba), revisão aprovada.
