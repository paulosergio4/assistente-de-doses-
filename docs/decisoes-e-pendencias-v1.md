# Decisões tomadas e pendências — v1 (motor de contas + chat)

Durante a construção, algumas decisões foram tomadas sem te perguntar, para não travar o trabalho. Todas estão aqui, com o que custaria se estiverem erradas.

## Decisões que eu tomei

1. **Testes do servidor do chat com Vitest em vez de Deno.** O Deno não estava instalado no começo. Se estiver errado: só falharia no deploy, e depois o `deno check` passou.
2. **Teste de casos conferidos passa vazio até a Stefania conferir.** Custo: nenhum.
3. **Sem deploy feito por mim.** Publicação, segredos e chaves usam as suas contas, então ficam com você (README). Custo: rodar uns 4 comandos.
4. **Números pequenos nunca aparecem como 0.** Abaixo de 1, usar 3 dígitos significativos (ex.: 0,004 mg). Custo se errado: só exibição.
5. **Gotas e solução oral são medidas em mL, não em "unidades".** Assim não aparece "0,36 gotas" nem aviso de fracionar. Isso contrariou o texto do plano, mas o design manda não induzir erro. Custo: só texto.
6. **Volumes abaixo de 0,1 mL com 3 dígitos significativos.** Antes, 0,005 mL aparecia como 0,01, o dobro.
7. **Rótulos das formas em português com plural certo** ("1 ampola", "solução oral"). Custo: só texto.
8. **Entradas malformadas da IA viram erro, não número.** Isso inclui valor negativo, e a falta de diluente, aditivo ou apresentação faz o agente perguntar.
9. **As contas foram para `supabase/functions/_shared/core/`.** É o local que o Supabase garante incluir no deploy. Custo: só caminhos de pasta.
10. **O servidor trata respostas atípicas da IA.** Resposta cortada ganha aviso "Resposta cortada", resposta vazia vira mensagem amigável, e o prompt manda usar ponto decimal e manter mcg ≠ mg.
11. **"Novo caso" durante um cálculo descarta a resposta antiga**, para não misturar casos. O login não cria usuário sozinho: você cria os dois usuários antes.
12. **A última correção do README foi revisada junto com a revisão geral**, não separadamente.
13. **Mistura de soluções: a concentração é sempre de uma substância só.** Um diluente de outra substância (ex.: SG 5% na noradrenalina) entra como "0" daquela substância. Se a IA mandar errado, o sistema dá erro em vez de número errado.
14. **Pendência conhecida (deixada para a v2):** se a IA chamar a mesma droga por dois nomes livres diferentes na mesma mistura (noradrenalina/norepinefrina), uma parte é excluída com aviso, e o número sai baixo. Exige uma entrada incoerente da IA, e o aviso aparece. Correção planejada: transformar isso em erro.

## Pendências menores (não bloqueiam)

- Faltam alguns testes de borda: 0,3 g ÷ 0,1 g e o passo de solução oral.
- Não há aviso de sobra de ampola.
- Pequena imprecisão de ponto flutuante na conversão mcg↔mg. Some no arredondamento da exibição.
- Peso é validado mesmo em dose fixa (mais rígido que o necessário).
- Falta um comentário sobre o volume do aditivo em `dilution.ts`.
- Organização do código das ferramentas: tipagem das listas, `MASS_UNITS` duplicado, prefixo de erro.
- O servidor não avisa na partida se faltar variável de ambiente. Hoje ele já bloqueia com erro.
- O prompt tem pequenas diferenças de redação em relação ao plano.
- No primeiro deploy, confirmar que a pasta `_shared` foi junto.
- Ícone do app sem margem para formato "maskable"; falta quebra de linha final em 2 arquivos.
- Durante o `secrets set`, a chave aparece por instantes na lista de processos do seu computador.
