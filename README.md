# Sayr Optic (MVP Standalone)

Partitura gráfica vetorial/espectral e sintetizador óptico aditivo offline-first, 100% autocontido e sem dependências externas.

## Recursos do MVP
- Sistema Tempo (eixo X) × Frequência logarítmica (eixo Y, 55 Hz a 7040 Hz) com guias opcionais (harmônicos naturais, microtonal 24-TET ou livre).
- Banco aditivo de 64 osciladores em `AudioWorklet` com fase contínua e rampa linear de amplitude/frequência por bloco de 128 amostras (zero cliques).
- Ferramentas de desenho (linha livre, curva Bézier, pincel espectral, ponto percussivo, borracha), 3 paletas de timbre (senoide pura, harmônicos ímpares, banda estreita) e modos loop/linear/scrub manual.
- Exportação vetorial `.svg` com metadados de tempo/frequência e renderização offline `.wav` 24-bit PCM.

## Execução e Validação Local
```bash
npm run verify
python3 -m http.server 8104
```
Abra `http://localhost:8104` no navegador.
