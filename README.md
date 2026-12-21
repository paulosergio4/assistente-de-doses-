# Assistente de Doses

Chat no celular em que a Stefania informa medicamento, dose e apresentação e recebe a conta exata (mg, mL, ampolas, gotas, mL/h). Todo número sai de funções testadas em `supabase/functions/_shared/core`; o modelo nunca calcula nem sugere dose.

> **Regra de segurança:** só usar com paciente **depois que a Stefania conferir os casos** (veja "Conferência da Stefania"). Até lá, é protótipo.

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

Segredos (digite a chave **só no terminal**; nunca coloque em arquivo nem faça commit):

```bash
npx supabase secrets set ANTHROPIC_API_KEY=<SUA_CHAVE> ALLOWED_EMAILS=email1@exemplo.com,email2@exemplo.com CLAUDE_MODEL=claude-sonnet-5-5
```

Deploy da função:

```bash
npx supabase functions deploy chat
```

Depois, no painel: Authentication → URL Configuration → Redirect URLs, adicione a URL do site (ex.: `https://<USUARIO>.github.io/meus-projetos/assistente-doses/`).

## Frontend no GitHub Pages

Repo `meus-projetos`, pasta `assistente-doses`.

```bash
VITE_BASE=/meus-projetos/assistente-doses/ \
VITE_SUPABASE_URL=https://<PROJECT_REF>.supabase.co \
VITE_SUPABASE_ANON_KEY=<ANON_KEY> \
npm run build

mkdir -p <CAMINHO_DO_REPO>/meus-projetos/assistente-doses
rm -rf <CAMINHO_DO_REPO>/meus-projetos/assistente-doses/*
cp -r dist/* <CAMINHO_DO_REPO>/meus-projetos/assistente-doses/
cd <CAMINHO_DO_REPO>/meus-projetos
git add assistente-doses
git commit -m "assistente-doses: deploy"
git push
```

## Teste no celular

Abra o site, entre com o e-mail cadastrado e rode cada caso de `evals/casos.md` ("Novo caso" entre eles). Compare com o "Esperado" de cada um; todos devem bater.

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
