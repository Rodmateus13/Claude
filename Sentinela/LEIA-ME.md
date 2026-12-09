# Sentinela: supressor automático de microfonia

Plugin VST3 (e programa Standalone) para som ao vivo. Ele vigia o áudio o tempo todo e,
quando uma frequência começa a microfonar, coloca um filtro bem estreito só naquela
frequência. O resto do som continua igual.

- **Latência zero**: pode usar em monitor e no PA.
- **Filtros fixos**: para a sala, aprendidos antes do show.
- **Filtros ao vivo**: entram sozinhos durante o show e saem depois que o problema passa.
- Não confunde voz nem música com microfonia: ele checa se o som tem harmônicos, se está
  parado na mesma frequência e se o volume cresce como uma microfonia.

## Instalação (Windows)

1. Copie a pasta **`Sentinela.vst3`** para `C:\Program Files\Common Files\VST3\`.
2. Abra o seu programa (Reaper, Cubase, Studio One, Gig Performer, Cantabile, etc.) e mande
   procurar plugins novos.
3. Coloque o **Sentinela** como insert no canal do microfone ou no grupo de vozes.
   Use **antes** do equalizador gráfico e **depois** de gate e compressor.

Para testar sem programa nenhum, abra o **`Sentinela.exe`** (Standalone) e escolha a
interface de áudio em *Options → Audio Settings*.

## Como usar no dia a dia

### Antes do show (equalizar a sala)
1. Deixe o microfone na posição do show, aberto, sem ninguém falando.
2. Ligue o botão **Aprender (fixos)**.
3. Suba o volume do canal/monitor **devagar**. Cada vez que começar a microfonar, o plugin
   corta e aparece um ponto **azul** no gráfico.
4. Quando chegar no volume que você quer (com uns 3 dB de folga), desligue o **Aprender**.
5. Os filtros fixos ficam salvos junto com o projeto/sessão.

### Durante o show
Deixe **Aprender** desligado. Os pontos **laranja** são filtros ao vivo: entram quando algo
microfona (cantor andando na frente do retorno, por exemplo) e saem sozinhos depois do tempo
de **Soltar após**.

### Microfone de ambiência e de coro
Microfone de coro fica longe das vozes, então precisa de muito ganho e pega muito do PA e
dos retornos. Para ele:

1. Coloque o **Modo** em **Coral / Ambiência**. Nesse modo o plugin espera mais antes de
   agir, entende que notas longas com vibrato são do coro, e o primeiro corte ao vivo é
   suave (-3 dB). Se for microfonia de verdade, ele aprofunda em fração de segundo.
2. Faça o **Aprender** com o PA e os retornos no volume do culto/show (é aqui que se ganha mais).
3. Durante o culto/show, se o coro tiver muitas notas longas e você já estiver feliz com os
   filtros fixos, ligue **Travar filtros**.
4. Use **Largura: Estreito** e **Sensibilidade** entre 40 e 55 %.
5. Corte os graves do microfone de coro (filtro passa-alta em 120–150 Hz) no console.

## Controles

| Controle | O que faz | Sugestão |
|---|---|---|
| Sensibilidade | Quanto mais alto, mais rápido ele corta (e mais chance de cortar nota musical) | Fala 60–75 %, música 40–55 % |
| Corte máximo | O máximo que cada filtro pode cortar | 18 dB |
| Filtros fixos / ao vivo | Quantos filtros de cada tipo podem existir | 12–16 / 12–16 |
| Soltar após | Tempo sem microfonia para um filtro ao vivo começar a sair (0 = nunca) | 30 s |
| Deslocador | Desloca o som alguns Hz. Dá mais ganho antes da microfonia em fala. **Não use em música afinada** | Fala: 3–5 Hz |
| Freq. mínima | Abaixo disso ele não procura microfonia | 80 Hz |
| Saída | Ganho de saída | 0 dB |
| Largura do filtro | Estreito mexe menos no timbre; Médio pega microfonias que "andam" | Estreito |
| Modo | **Fala** é mais rápido; **Música** espera mais para não cortar nota sustentada; **Coral / Ambiência** é para microfones de coro e ambiência | |
| Travar filtros | Congela tudo: nada entra e nada sai | |
| Limpar ao vivo / Limpar tudo | Apaga os filtros | |

No gráfico, clique em um ponto para apagar aquele filtro.

## Resultados dos testes (simulação de caixa + microfone em loop)

| Situação | Ganho extra antes da microfonia |
|---|---|
| Voz | +6 dB |
| Voz com deslocador 4 Hz | +7,5 dB |
| Música (modo Música) | +6 dB |
| Microfone de coro/ambiência (12 vozes, modo Coral) | +6 dB |
| Voz e música sem microfonia (60 s cada) | 0 filtros criados por engano |
| Coro sem microfonia (120 s, modo Coral) | 6 cortes leves de -3 dB que saem sozinhos |

Em sala de verdade o resultado depende do sistema. Nenhum supressor substitui um bom
posicionamento de microfone e caixas.

## Compilar

```
cmake -S Sentinela -B build
cmake --build build --config Release
```

O CMake baixa o JUCE 8 sozinho. O GitHub Actions (`.github/workflows/sentinela.yml`) compila
a versão Windows, roda os testes e valida com o pluginval a cada envio.

## Como funciona (técnico)

- FFT de 4096 pontos (48 kHz) a cada ~10,7 ms, janela Hann.
- Critérios de detecção da literatura (van Waterschoot & Moonen, *Fifty years of acoustic
  feedback control*, 2011): PAPR, PNPR, PHPR (série harmônica), IPMP (persistência) e IMSD
  (crescimento regular em dB), com caminho rápido para uivo crescendo rápido.
- Filtros bell em SVF TPT (sem estalos ao mudar), aprofundando de 3 em 3 dB a partir de −6 dB.
- Deslocador de frequência SSB com par de all-pass em quadratura (latência ~0).
- Código 100 % próprio. O JUCE é usado conforme a licença dele (AGPLv3 ou licença comercial).
