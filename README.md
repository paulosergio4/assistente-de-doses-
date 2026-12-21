# Assistente de Doses

Chat no celular em que a Stefania informa medicamento, dose e apresentação e recebe a conta exata (mg, mL, ampolas, gotas, mL/h). Todo número sai de funções testadas em `supabase/functions/_shared/core`; o modelo nunca calcula nem sugere dose.

> **Regra de segurança:** só usar com paciente **depois que a Stefania conferir os casos** (veja "Conferência da Stefania"). Até lá, é protótipo.

> Os comandos abaixo são de bash. No Windows, use Git Bash ou WSL.

## Publicação atual

- **Servidor:** Edge Function `assistente-doses` no projeto Supabase `locus-contabilidade` (ref `cksyhdpqxxrxyjwsprgj`). Para publicar de novo: `npx supabase functions deploy assistente-doses --project-ref cksyhdpqxxrxyjwsprgj` (a pasta da função no repositório continua `supabase/functions/chat`; renomeie a pasta ou use o deploy pelo painel/MCP).
- **Site:** `https://paulosergio4.github.io/assistente-de-doses-/`, publicado pelo GitHub Actions (`.github/workflows/pages.yml`) a cada push no `main`. Exige o repositório público (ou GitHub pago) e Settings → Pages → Source: **GitHub Actions**.
- **Segredos da função:** `ANTHROPIC_API_KEY` e `ALLOWED_EMAILS` (Supabase → Edge Functions → Secrets). `CLAUDE_MODEL` é opcional (padrão `claude-sonnet-5-5`).

## Rodar local

```bash
npm ci
npm test
npm run typecheck
npm run build
```

Para o front em modo dev, crie `web/.env.local` (a chave anon é pública; veja `web/.env.example`):

```bash
cat > web/.env.local <<'ENV'
VITE_SUPABASE_URL=https://<PROJECT_REF>.supabase.co
VITE_SUPABASE_ANON_KEY=<ANON_KEY>
ENV
npm run dev
```

## Supabase

```bash
npx supabase login
npx supabase link --project-ref <PROJECT_REF>
```

**Crie os dois usuários antes** (Stefania e Paulo): o login usa `shouldCreateUser: false`, então e-mail não cadastrado não consegue entrar. Pelo painel: Authentication → Users → Add user.

Segredos. A chave da Anthropic é digitada só no terminal, sem aparecer na tela nem ficar no histórico (`read -rs` não ecoa o que você digita). Nunca coloque a chave em arquivo nem faça commit. `ALLOWED_EMAILS` é separado por vírgula, sem espaços.

```bash
read -rs ANTHROPIC_KEY
npx supabase secrets set ANTHROPIC_API_KEY="$ANTHROPIC_KEY" ALLOWED_EMAILS=email1@x.com,email2@x.com CLAUDE_MODEL=claude-sonnet-5-5
unset ANTHROPIC_KEY
```

Se a chave já foi colada alguma vez em arquivo ou chat, revogue e gere outra no console da Anthropic.

`SUPABASE_URL` e `SUPABASE_ANON_KEY` já são fornecidos automaticamente às funções publicadas: não defina como segredo. A URL e a chave anon/publishable para o build do front ficam em Project Settings → API.

Deploy da função:

```bash
npx supabase functions deploy chat
```

Depois, no painel, em Authentication → URL Configuration:

- **Site URL**: a URL do Pages (ex.: `https://<USUARIO>.github.io/meus-projetos/assistente-doses/`).
- **Redirect URLs**: adicione a URL do Pages e também `http://localhost:5173`.

O envio de e-mail padrão do Supabase tem limite baixo por hora: se você testar o login muitas vezes, os e-mails podem parar de chegar por um tempo.

## Frontend no GitHub Pages

Repo `meus-projetos`, pasta `assistente-doses`.

```bash
VITE_BASE=/meus-projetos/assistente-doses/ \
VITE_SUPABASE_URL=https://<PROJECT_REF>.supabase.co \
VITE_SUPABASE_ANON_KEY=<ANON_KEY> \
npm run build

PAGES="<CAMINHO_DO_REPO_meus-projetos>"   # caminho absoluto, ex.: /home/voce/meus-projetos
SRC="<CAMINHO_DESTE_REPO>"                # caminho absoluto deste repositório
if SRC=$(realpath "$SRC") && [ -n "$PAGES" ] && [ -d "$PAGES" ] && [ -d "$SRC/dist" ]; then
  cd "$PAGES" && mkdir -p assistente-doses && rm -rf ./assistente-doses/* && cp -r "$SRC/dist/." ./assistente-doses/ \
    && git add assistente-doses \
    && git commit -m "assistente-doses: deploy" \
    && git push
else
  echo "Caminho inválido: confira PAGES e SRC"
fi
```

## Teste no celular

Abra o site, entre com o e-mail cadastrado e rode cada caso de `evals/casos.md`. Comece um "Novo caso" antes de cada caso, exceto o caso 6, que continua a conversa do caso 2. Compare com o "Esperado" de cada um; todos devem bater.

## Conferência da Stefania

Os casos ficam em `tests/golden/casos.json`. Cada um tem `"conferidoPor": null`. Depois que ela conferir o cálculo e o resultado esperado de um caso, troque por `"conferidoPor": "Stefania"` (e a data, se quiser, ex.: `"Stefania 2026-12-22"`). Então rode:

```bash
npm test
```

O teste golden (`tests/golden.test.ts`) só executa os casos com `conferidoPor` preenchido. Caso reprovado: corrigir o código ou o esperado, e só então marcar.

## Onde fica o quê

- `supabase/functions/_shared/core/` — contas (unidades, dose, administração, infusão, diluição, ferramentas)
- `supabase/functions/chat/` — Edge Function (auth, loop de tool use, prompt, cliente do Claude)
- `web/` — PWA (Vite, TypeScript puro)
- `tests/` — testes Vitest; `tests/golden/casos.json` — casos para a Stefania
- `evals/casos.md` — roteiro de teste manual no celular
- `docs/` — spec e plano
