# Assistente de doses e condutas — Design

Data: 2026-12-21
Autor do pedido: Paulo Sérgio (desenvolvedor)
Usuária: Stefania (médica, noiva do Paulo)

## 1. Intenção e porquê

A Stefania usa o WeMEDS no plantão. O app calcula certo, mas sempre em cima de **apresentações e condições padrão** (ex.: recomenda NaCl 20% quando o hospital só tem 10%; supõe bomba de infusão, certa bolsa, certo acesso). Aí ela refaz a conversão de cabeça, na pressa, e é aí que o erro de dose acontece.

O objetivo é um agente de chat no celular que faz os cálculos de **qualquer medicamento e conduta**, e que se adapta na hora ao que o hospital realmente tem.

## 2. Estrutura em duas camadas (decisão central)

1. **Motor de contas (genérico, vale para qualquer medicamento desde a v1)**
   Conversões e cálculos: mg, mcg, g, mEq, mmol, UI; dose por kg, por m², por minuto/hora; concentração (%, mg/mL, mEq/mL); diluição e concentração final; velocidade em mL/h e gotas/min (macro/micro); número de ampolas/frascos/comprimidos; troca de apresentação, bolsa, via e forma de infusão. Escrito e testado uma vez, em código.
2. **Conhecimento clínico (cresce protocolo por protocolo)**
   Dose usual/máxima, diluição padrão, limites por via, condutas. Cada protocolo vem de uma referência e só entra depois de revisado e aprovado pela Stefania. Ordem proposta: eletrólitos (sódio e potássio primeiro, depois Ca, Mg, PO4, HCO3) → drogas vasoativas e sedação → antibióticos → demais.

**Uso principal para medicamentos em geral (decidido pelo Paulo): cálculo rápido de dose.** A Stefania já sabe o que vai dar e informa **o medicamento e a dose** (ex.: "ceftriaxona 100 mg/kg/dia, 18 kg, frasco 1 g, 12/12h"). O agente devolve uma resposta curta: quanto dar por dose (mg e mL/gotas/comprimidos/mL/h), como reconstituir/diluir e a conta com os números aplicados. Sem blocos de diagnóstico/conduta (esses ficam só nos protocolos, como os de eletrólitos). Se faltar apresentação, concentração, volume de reconstituição, peso ou intervalo, o agente **pergunta**; nunca assume dado de produto.

**Regra para medicamento/conduta sem protocolo revisado (decidido pelo Paulo, opção "a"):** o agente **não sugere dose**. Só faz as contas com a dose/conduta que a Stefania informar e checa o que der checar de forma genérica (unidades coerentes, números absurdos). Com protocolo revisado, ele sugere a conduta completa.

## 3. Metas

- Toda conta numérica é feita por funções em código testadas, nunca pelo modelo de IA "de cabeça".
- A IA serve para: entender o caso, pedir dados que faltam, chamar as funções certas, montar a resposta e explicar.
- Toda resposta mostra a fórmula com os números aplicados.
- Troca de **qualquer item** da conduta pelo chat, recalculando na hora: ampola (concentração/volume), soro diluente (tipo e tamanho da bolsa), solução pronta, apresentação oral (comprimido/xarope, mg ou mEq por unidade), forma de infusão (bomba ou equipo macro/micro), via/acesso (periférico, central, VO/SNG). Vale só para aquela conversa; nada é cadastrado.
- Regra da troca (proposta, aguarda confirmação da Stefania): manter o **objetivo clínico** (mesma dose total, mesma solução final quando possível, mesma velocidade). Remontar só com o que ela informou e checar de novo os limites. Se não der para manter o objetivo, mostrar a alternativa mais próxima dizendo o que mudou. Se nada servir com segurança, avisar e não inventar.
- Valores críticos e limites em destaque. Cada conduta sugerida cita a referência.

## 4. Não-metas

- Sem cadastro de hospitais/estoque.
- Não é prontuário: não guarda dados de paciente.
- Não substitui a decisão médica.
- Sem lojas de app na v1.
- Sem modo offline na v1 (o motor de contas roda no navegador, então um formulário offline pode vir depois).

## 5. Anti-metas

- Um número que não saiu de função testada.
- Sugerir dose de medicamento sem protocolo revisado.
- Chutar dado faltante (peso, sexo, tempo de evolução, função renal quando importar).
- Trocar item e mudar o objetivo clínico sem avisar.
- Usar item que ela não informou depois que ela disse o que tem.
- Ficar lento ou prolixo para o plantão.

## 6. Restrições

- Uso no celular, no plantão, com pressa.
- Conteúdo clínico vem de referências fornecidas pelo Paulo (fontes primárias; não copiar conteúdo do WeMEDS por direitos autorais) e revisadas pela Stefania.
- Chave da API do Claude não pode ficar no navegador.
- Paulo já usa GitHub Pages (repositório meus-projetos) e Supabase.

## 7. Abordagens consideradas

| Abordagem | Prós | Contras |
|---|---|---|
| A) Projeto no app do Claude, só instruções e PDFs | Pronto hoje | Contas não travadas nem testadas |
| **B) App próprio: motor de contas em código + IA chamando as funções** | Contas determinísticas e testadas | Mais trabalho; custo pequeno de API |
| C) A agora, B depois | Validação rápida | Usa A com paciente no meio do caminho |

**Escolhida: B** ("o mais seguro").

## 8. Como vai ser (decisões do Claude, ajustáveis)

- **Frontend**: PWA estático no GitHub Pages, tela de chat.
- **Agente**: Supabase Edge Function chamando a API do Claude com *tool use*; as ferramentas são as funções do motor e a consulta aos protocolos revisados.
- **Motor**: biblioteca TypeScript pura com testes unitários; modelo genérico de "item disponível" (substância, concentração, unidade, quantidade por unidade, via).
- **Protocolos**: arquivos de dados legíveis (um por protocolo), com fonte, versão e marcação de aprovado pela Stefania. Só protocolos aprovados são usados para sugerir conduta.
- **Acesso**: login Supabase, só contas da Stefania e do Paulo.
- **Saída**: mL/h e gotas/min; ampolas arredondadas para algo prático, com limites rechecados após o arredondamento.
- **Formato da resposta (com protocolo)**: Diagnóstico → Conduta → Contas → Meta e limites → Alertas → Referência.
- **Liberação para uso real**: cada função e protocolo precisa bater com casos conferidos à mão pela Stefania; mudanças em protocolo passam por ela.

## 9. Público: adulto e pediatria (decidido pelo Paulo)

- Idade e peso são sempre obrigatórios; o agente pede se faltar. Faixa pediátrica definida no protocolo (ex.: < 16 anos, como no WeMEDS), revisada pela Stefania.
- O motor de contas cobre desde a v1 o que a pediatria exige: dose por kg e por m² (superfície corporal), dose máxima por kg e máxima absoluta (usa a menor), hidratação de manutenção por peso (Holliday-Segar ou a regra do protocolo), arredondamento compatível com volumes pequenos (precisão de mL/h e de gotas, microgotas por padrão em criança).
- Cada protocolo tem parte adulta e parte pediátrica, revisadas separadamente; se só a adulta estiver aprovada, em criança o agente volta à regra "a" (só contas com a dose que ela informar).
- Testes do motor incluem casos pediátricos (peso baixo, neonato quando aplicável).

## 10. Em aberto

- Referências: quais fontes (livro, diretriz, protocolo hospitalar). Não bloqueia a v1 (motor + chat); é necessária antes do primeiro protocolo.

## 11. Deixado para o construtor

Estrutura de pastas, framework do frontend, modelo do Claude, formato dos testes e dos arquivos de protocolo, visual do chat.
