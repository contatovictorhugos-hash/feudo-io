# Feudo.io — Senhores Neurais

Jogo `.io` de **city-builder medieval e estratégia em tempo real** inspirado em *Manor Lords* e *Age of Empires*, onde os reinos rivais são controlados por **redes neurais feedforward reais com neuroevolução** (renovação e aprimoramento contínuo) e um **Observatório Neural ao vivo** acessível pela tecla `N`.

## Recursos principais

- **City-builder, extração e território orgânico**: mapa amplo **`5200 × 5200`** (`80×80` células) com florestas regeneráveis, frutas, pedreiras, veios de ouro concentrados no centro disputado, solo fértil (`+40%` na Fazenda), **Escudo de Fundação** (`60s` jogador / `45s` IAs renovadas) e placas de nome permanentes sobre os Castelos.
- **Início soberano do jogador**: o jogador começa com recursos reforçados (`280🪵 / 170🪨 / 240🌾 / 130🪙`), **1 Casa grátis**, **5 Aldeões + 2 Espadachins + 1 Arqueiro** e `60s` de proteção inicial.
- **Diplomacia, Relíquias e Estações**:
  - **Alianças temporárias** (`🤝` no Observatório Neural, `60🪙`, `90s`): evitam fogo amigo, traçam rotas comerciais douradas e geram `+1,2 ouro/s` para ambos. IAs mais fracas também formam alianças dinâmicas anti-snowball.
  - **3 Santuários de Relíquia** neutros disputáveis no mapa: `+2,5 ouro/s`, `+10%` ataque militar e `+450` aptidão por relíquia controlada.
  - **Estações do Vale**: ciclo entre *Primavera*, *Colheita Farta*, *Febre do Ouro* e *Inverno Rigoroso*.
- **Reparo de estruturas (`K`) e Observatório Neural (`N`) em 3 abas**:
  - **Cérebro**: rede `14 → 12 → 9` ao vivo, nome completo da IA, botão de aliança, tendências e decisões.
  - **Evolução**: gráfico de aptidão, Meta dos Arquétipos, Hall da Fama, mutação, renovação forçada e exportação `.json`.
  - **Diagnóstico**: **Comparador Genético de Cérebros** (`Divergência Genética %` entre duas IAs) e **Saúde da Partida** em tempo real.
- **Eras medievais (I → III)**:
  - **Era I (Aldeia Feudal)**: base econômica, Casas, Serraria, Fazenda, Pedreira, Mina, Quartel, Torre e Ferreiro.
  - **Era II (Vila Fortificada)**: libera **Mercado** (`9`), bônus global de `+15%` na coleta e fortalece o Castelo.
  - **Era III (Reino Imperial)**: libera **Catapulta** (`B`, dano em área e `×2,8` contra estruturas) e amplia as fronteiras do Castelo.
- **Combate tático e moral territorial**:
  - Espadachim `×1,35` vs Cavaleiros e `×1,2` vs edifícios.
  - Arqueiro `×1,3` vs Espadachins.
  - Cavaleiro `×1,45` vs Arqueiros e Catapultas.
  - Catapulta `×2,8` vs estruturas com splash de `42px`.
  - Unidades defendendo o próprio território recebem `12%` menos dano.
- **IAs com Redes Neurais (`14 → 12 → 9`) e contra-tática**:
  - Entradas: recursos, população, poder militar, ameaça próxima, distância/força do inimigo, território, vida do castelo, progresso do feudo, **Era** e **fortificação inimiga**.
  - Saídas: economia, expansão, habitação, quartel, recrutamento com **counter-drafting**, ataque, defesa, aprimoramentos e **Avançar Era / Cerco**.
  - Neuroevolução com *crossover*, mutação, clones de elite, proteção de diversidade entre arquétipos e aprendizado online por reforço.
- **Observatório Neural (`N`)**:
  - Diagrama ao vivo da rede neural com ativação e peso de cada conexão.
  - Tendências, arquétipo, linhagem, histórico de decisões, overlay no mapa e gráfico de aptidão por geração.
  - Tabela de **Meta dos Arquétipos**, **Hall da Fama**, controle de velocidade (`⏸`, `1x`, `2x`, `4x`), mutação ajustável e botão **Renovar Pior IA Agora**.
- **Telemetria em `.json` por partida**:
  - Salva automaticamente em `logs/<matchId>.json` via `POST /api/match-logs` (a cada 60s, fim de partida, reinício e `pagehide`), além de permitir download manual.
  - Registra configuração, timeline (a cada 15s), eventos (renovações, conquistas, avanços de era), estatísticas de cada reino/arquétipo, contagem de decisões da IA e diagnósticos automáticos (`stalledAIs`, alertas de balanceamento e melhor genoma).

## Controles

| Tecla / Ação | Função |
| --- | --- |
| `WASD` / Setas | Mover câmera (scroll para zoom) |
| `1–9` | Selecionar estrutura para construir |
| `Z / X / C / V / B` | Treinar Aldeão / Espadachim / Arqueiro / Cavaleiro / Catapulta |
| `T` | Avançar Era |
| `U` | Abrir aprimoramentos do Ferreiro |
| `F / G / H` | Selecionar Exército / Atacar mais próximo / Defender Castelo |
| `K` | Reparar todas as estruturas danificadas |
| `N` | Abrir/fechar **Observatório Neural** (Cérebro, Evolução, Diagnóstico) |
| `Espaço` | Centralizar no Castelo |

## Como executar

Requer Node.js (v18+; testado no Node v26). Sem dependências externas em runtime.

```bash
npm start   # inicia em http://localhost:5173
npm test    # executa os testes unitários e de integração
```
