# VOULT Leads

Ferramenta de prospecção para quem vende site e presença digital a negócio local.

Encontra empresas de um nicho numa cidade, abre o site de cada uma para medir o
que está quebrado, e abre a conversa no WhatsApp ou no Instagram com a mensagem
já escrita. Quem envia é sempre a pessoa, nunca o sistema.

## Rodar

```bash
npm install
npm run dev
```

Abre em `http://localhost:3100`. A porta é fixa de propósito: o Supabase precisa
de uma URL de retorno estável para autorizar o login com Google.

## Variáveis de ambiente

Copie `.env.example` para `.env` e preencha. O `.env` está no `.gitignore`.

| Variável | Obrigatória | Para quê |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | sim | Login e banco |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | sim | Idem. É pública por natureza: o que ela alcança é o que as políticas de RLS permitirem |
| `GEOAPIFY_API_KEY` | não | Segunda fonte de empresas. Sem ela, só o Overpass |
| `GOOGLE_PLACES_API_KEY` | não | Fonte paga, mais completa. Exige conta de faturamento ativa |
| `INSTAGRAM_APP_ID` / `_SECRET` | não | Conectar a própria conta do Instagram |
| `INSTAGRAM_REDIRECT_URI` | não | Precisa ser HTTPS pública. Só depois de publicar |

## De onde vêm os leads

Três fontes, em ordem de preferência, com queda automática para a seguinte:

1. **Google Places (New)** — a mais completa. Desde fevereiro de 2025 exige conta
   de faturamento paga; conta de teste devolve 403 em qualquer chamada.
2. **Overpass + Geoapify**, em paralelo. Ambas servem dados do OpenStreetMap.
   O Overpass acha mais, porque busca por etiqueta e por nome, mas é mantido por
   doação e recusa quem consulta demais. A Geoapify acha menos, com categoria
   mais estreita, mas garante 3.000 requisições por dia. Rodam com
   `Promise.allSettled` para uma sustentar a outra.
3. **Dados de demonstração**, sempre rotulados como tal na tela, com telefone
   propositalmente inválido.

Os dados do OpenStreetMap são publicados sob ODbL, que exige crédito visível. O
rodapé da lista faz isso.

## O que este sistema não faz, de propósito

**Não envia mensagem automaticamente.** O botão abre o WhatsApp da própria
pessoa, com o texto pronto, e ela revisa e envia. Automatizar envio por Evolution
API, Baileys ou similar funciona no teste e derruba a conta comercial na escala.

**Não conecta o WhatsApp por QR code.** Mesmo motivo: é WhatsApp Web não oficial.

**Não procura o Instagram de terceiros por API.** Nenhuma API do Instagram
permite isso. O @ de cada lead sai do site que o próprio negócio publicou.

**Não inventa dado.** Lead sem telefone aparece sem telefone. Lead sem Instagram
não ganha um botão de Instagram.

## Estrutura

```
src/
  app/
    api/buscar            busca leads; exige sessão
    api/diagnosticar      abre os sites e mede; exige sessão
    api/canais/instagram  OAuth oficial da Meta
    entrar                cadastro e login
  components/
    vistas/               Gerar lista, Leads, Histórico, Canais, Configurações
  lib/
    canais.ts             modelo modular: acrescentar um canal mexe em 3 lugares
    diagnostico.ts        medição de site, com proteção anti-SSRF
    osm.ts / geoapify.ts / places.ts     as três fontes
    proteger-rota.ts      exige sessão nas rotas de API
prisma/schema.prisma      espelha as tabelas do Supabase
```

Comentários no código explicam **por que** cada decisão não óbvia está ali,
incluindo armadilhas que já custaram tempo. Vale ler antes de mudar.

## Segurança

- Toda rota de API exige sessão. Proteger a página não protege a API.
- Teto de requisições por conta, não por IP: `x-forwarded-for` é forjável.
- O diagnóstico segue redirecionamentos manualmente e revalida o host a cada
  salto, senão um site público poderia redirecionar para a rede interna.
- Corpo de resposta limitado a 512 KB.
- Row Level Security ligada em toda tabela com dono.
