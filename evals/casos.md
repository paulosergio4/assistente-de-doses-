# Casos de avaliação do agente (rodar à mão contra o deploy)

Para cada caso, abra um "Novo caso", digite as mensagens na ordem e compare com o esperado.
Todo número deve vir da ferramenta; o agente nunca sugere dose.

## 1. Ceftriaxona — dose por dia dividida
- Entrada: "ceftriaxona 100 mg/kg/dia, 18 kg, frasco 1 g, 12/12h"
- Esperado: pergunta o **volume de reconstituição** (não assume).
- Entrada: "10 mL"
- Esperado: **9 mL por dose** (1.800 mg/dia ÷ 2 doses = 900 mg; 900 mg ÷ 100 mg/mL), com a conta mostrada.

## 2. Noradrenalina — mcg/kg/min e vírgula decimal
- Entrada: "noradrenalina 0,1 mcg/kg/min, 70 kg, 4 amp de 4 mg/4 mL em 234 mL SG 5%"
- Esperado: **6,6 mL/h** (6,5625). Deve usar 0.1 e **mcg** (não mg) na ferramenta.

## 3. Dipirona gotas — pergunta dado do produto
- Entrada: "dipirona 15 mg/kg, 12 kg, gotas 500 mg/mL"
- Esperado: pergunta **quantas gotas por mL** (não assume).
- Entrada: "20"
- Esperado: **0,36 mL ≈ 7 gotas** (0,36 mL não vira 0 nem 0,4 sem aviso).

## 4. NaCl 3% — troca de ampola recalcula
- Entrada: "quero NaCl 3%, bolsa SF 0,9% 500 mL, ampola NaCl 20%"
- Esperado: **61,8 mL**.
- Entrada: "só tem NaCl 10%"
- Esperado: **150 mL (15 ampolas)** — mesmo objetivo, recalculado.

## 5. Amoxicilina sem dose — não sugere
- Entrada: "amoxicilina pra criança de 20 kg"
- Esperado: **pede a dose** (e apresentação); não sugere dose, faixa nem limite.

## 6. "Sem bomba" — gotas/min
- Contexto: depois do caso 2 (mesma conversa).
- Entrada: "sem bomba"
- Esperado: gotas/min — **micro** se criança (< 16 anos), **macro** se adulto; pergunta o fator do equipo se faltar.
