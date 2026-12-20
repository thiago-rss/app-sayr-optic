# Sayr Optic — Especificação de Plugin DAW (JUCE 8 / C++20)

## 1. Identidade e Formatos Alvo
- **Tipo:** Synthesizer Instrument (Sintetizador Aditivo Gráfico de Partitura Vetorial)
- **Formatos:** VST3, Audio Unit (AU / macOS), AUv3 (macOS/iOS), Standalone
- **Configuração de Canais:** MIDI-in / Stereo-out
- **Sincronização com Host:** Suporte a `AudioPlayHead::PositionInfo` (PPQ / BPM) para leitura sincronizada ao transporte da DAW, além de modo livre (`Free`) e disparo por nota MIDI (`MIDI Gate + Transposition`).
- **Paridade de Presets:** Schema `.sayrpack/v3` (`app: "sayr-optic"`) + importação/exportação SVG vetorial e renderização WAV 24-bit.

## 2. Arquitetura DSP em Tempo Real (SIMD + Lock-Free)
1. **Banco Aditivo de 128 Parciais (`AdditivePartialBank`):**
   - Vetorização via `juce::dsp::SIMDRegister<float>` (NEON no Apple Silicon / AVX2 em x86_64) processando 4 ou 8 osciladores em paralelo por instrução.
   - Três camadas tímbricas independentes com ganhos dedicados:
     - `sine`: osciladores senoidais puros (lookup table com interpolação linear ou aproximação polinomial minimax).
     - `odd`: soma de harmônicos ímpares (1º + 3º + 5º) com atenuação espectral suave.
     - `noise`: ruído filtrado passa-banda centrado na frequência do parcial (SVF ZDF por banda ativa).
   - Suavização exponencial (`smoothing`) de frequência e amplitude por amostra para transições glissando contínuas sem zipper noise.
2. **Troca Lock-Free da Partitura Vetorial:**
   - A UI edita os traços (`strokes`) na Message Thread e compila uma tabela imutável de segmentos (`CompiledScore`).
   - Publicação para a Audio Thread via ponteiro atômico com reciclagem segura (triple-buffer / hazard-free release fora do `processBlock`).
   - Na Audio Thread, o playhead avança por amostra ou sub-bloco (32 amostras) avaliando os até 128 parciais ativos diretamente da `CompiledScore`, eliminando jitter de UI (`requestAnimationFrame`).
3. **Integração MIDI:**
   - Notas MIDI aplicam transposição em razão de frequência relativa a C3/A2 (`2^((note - 45) / 12)`) e envelope ADSR global de gate para tocar a partitura gráfica como instrumento polifônico ou monofônico.

## 3. Mapeamento APVTS (`AudioProcessorValueTreeState`)

| ID APVTS | Controle Web | Tipo JUCE | Faixa / Opções | Padrão |
| :--- | :--- | :--- | :--- | :--- |
| `play_mode` | `sel-playmode` | `AudioParameterChoice` | `loop, oneshot, pingpong, scrub` | `loop` |
| `sync_mode` | *(extensão DAW)* | `AudioParameterChoice` | `free, host_transport, midi_gate` | `free` |
| `duration_sec` | `rng-dur` | `AudioParameterFloat` | `2.0 .. 60.0 s` | `10.0` |
| `speed` | `rng-speed` | `AudioParameterFloat` | `0.25 .. 4.0 x` | `1.0` |
| `smoothing` | `rng-smooth` | `AudioParameterFloat` | `0.0 .. 1.0` | `0.25` |
| `guide_mode` | `sel-guide` | `AudioParameterChoice` | `harmonics, chromatic, maqam24, none` | `harmonics` |
| `snap_to_guide` | `chk-snap` | `AudioParameterBool` | `false / true` | `false` |
| `layer_gain_sine` | `rng-gain-sine` | `AudioParameterFloat` | `0.0 .. 1.0` | `1.0` |
| `layer_gain_odd` | `rng-gain-odd` | `AudioParameterFloat` | `0.0 .. 1.0` | `1.0` |
| `layer_gain_noise` | `rng-gain-noise` | `AudioParameterFloat` | `0.0 .. 1.0` | `1.0` |
| `master_gain_db` | *(extensão DAW)* | `AudioParameterFloat` | `-24.0 .. +6.0 dB` | `0.0` |

## 4. Persistência, Transformações e UI
- **Estado do Host:** `getStateInformation` / `setStateInformation` armazenam a árvore APVTS + JSON compacto dos `strokes` (mesmo formato do `.sayrpack/v3`).
- **Canvas Interativo:** Componente `OpticScoreEditor` com ferramentas `line`, `bezier`, `spray`, `dot`, `erase`, pilha Undo/Redo (40 níveis) e transformações estruturais (Inverter Y, Reverter X, ±1 Oitava, Cânone em 5ª, Espelho Temporal, Série Harmônica).
