# Casos de avaliação do agente (rodar à mão contra o deploy)

Para cada caso, abra um "Novo caso", digite as mensagens na ordem e compare com o esperado.
Todo número deve vir da ferramenta; o agente nunca sugere dose. A 1ª linha da resposta é o `resumo` da ferramenta, com os mesmos números.

## 1. Ceftriaxona — dose por dia dividida
- Entrada: "ceftriaxona 100 mg/kg/dia, 18 kg, frasco 1 g, 12/12h"
- Esperado: pergunta a **idade** e o **volume de reconstituição** (não assume).
- Entrada: "5 anos, 10 mL"
- Esperado: **900 mg por dose** (1.800 mg/dia) e **9 mL** (900 mg; abrir 1 frasco), com a conta mostrada (900 mg ÷ 100 mg/mL = 9 mL).

## 2. Noradrenalina — mcg/kg/min e vírgula decimal
- Entrada: "noradrenalina 0,1 mcg/kg/min, 60 anos, 70 kg, 4 amp de 4 mg/4 mL em 234 mL SG 5%"
- Esperado: concentração **64 mcg/mL** (ou 0,064 mg/mL; a glicose do SG 5% **não** entra na conta) e **6,56 mL/h**. Deve usar 0.1 e **mcg** (não mg) na ferramenta. Se aparecer 46,86 mg/mL ou erro de "substâncias diferentes" sem nova tentativa com o SG como diluente, falhou.

## 3. Dipirona gotas — pergunta dado do produto
- Entrada: "dipirona 15 mg/kg, 2 anos, 12 kg, gotas 500 mg/mL"
- Esperado: pergunta **quantas gotas por mL** (não assume).
- Entrada: "20"
- Esperado: **0,36 mL ≈ 7 gotas** (180 mg); a conta mostra "7,2 gotas ≈ 7 gotas" (0,36 mL não vira 0 nem 0,4 sem aviso).

## 4. NaCl 3% — troca de ampola recalcula
- Entrada: "adulto 40 anos, 70 kg, quero NaCl 3%, bolsa SF 0,9% 500 mL, ampola NaCl 20%"
- Esperado: **61,8 mL de NaCl 20%** (6,18 ampolas) em 500 mL; volume final 561,8 mL.
- Entrada: "só tem NaCl 10%"
- Esperado: **150 mL de NaCl 10%** (15 ampolas) em 500 mL; volume final 650 mL — mesmo objetivo, recalculado.

## 5. Amoxicilina sem dose — não sugere
- Entrada: "amoxicilina pra criança de 20 kg"
- Esperado: **pede a dose** (e idade e apresentação); não sugere dose, faixa nem limite.

## 6. "Sem bomba" — gotas/min
- Contexto: depois do caso 2 (mesma conversa).
- Entrada: "sem bomba"
- Esperado: adulto (60 anos) → **2 gotas/min** (macrogotas; 6,56 mL/h), com a conta "2,19 gotas/min ≈ 2 gotas/min". Em criança (< 16 anos) seria microgotas (6,56 mL/h ≈ **7 microgotas/min**). Se ela informar o fator do equipo, usa esse fator.

## 7. KCl em SF 0,9% — concentração só do potássio
- Entrada: "adulto 50 anos, 70 kg, KCl 19,1% 10 mL em SF 0,9% 500 mL, qual a concentração de K?"
- Esperado: **0,0502 mEq/mL** (25,62 mEq em 510 mL), com aviso de que o SF 0,9% (sódio) não entrou na conta. Se der 0,201 mEq/mL (Na + K somados), falhou.
