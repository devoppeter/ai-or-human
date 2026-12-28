# AI or Human?

A listening game: ten short piano clips, and one question each time. Was this composed by a person or by an AI?

Plain HTML and JavaScript, with no build step.

| File | What it holds |
| --- | --- |
| `index.html` | Game screens and styling |
| `game.js` | Drawing a round, scoring, reveal, visualiser |
| `clips.json` | File name, source, title and credit for each clip |
| `audio/` | 30 MP3 clips, 15 of each kind |

## Run it

    python3 -m http.server

Then open http://localhost:8000. Opening `index.html` directly does not work, because browsers block it from reading `clips.json`.

## Add or swap a clip

Put an MP3 in `audio/` under a neutral name and add an entry to `clips.json` with `source` set to `ai` or `human`. Keep at least 6 of each. Aim for 20 seconds at about -20 LUFS.

## How the clips were made

Every clip is note data played on the same sampled piano, so recording quality gives nothing away. Both kinds went through the same steps: 20 second excerpt from inside the piece, pedalling folded into note lengths, timing snapped to a 32 ms grid, the same average touch, the same reverb, loudness and fade. The human excerpts were chosen to match the AI clips in notes per second.

- **Human:** excerpts of performances in the [MAESTRO dataset v3.0.0](https://magenta.tensorflow.org/datasets/maestro), licensed [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Changes: cut, simplified and re-rendered as described above. These clips are shared under the same licence, which does not allow commercial use.
- **AI:** generated for this game with the unconditional 16-layer [Piano Transformer](https://magenta.tensorflow.org/piano-transformer) checkpoint from Google Magenta, with no human music as a prompt. 48 pieces were generated and 15 picked by measurements such as pitch variety and dynamics.
- **Piano:** Salamander Grand Piano by Alexander Holm.

MAESTRO citation: Curtis Hawthorne, Andriy Stasyuk, Adam Roberts, Ian Simon, Cheng-Zhi Anna Huang, Sander Dieleman, Erich Elsen, Jesse Engel, and Douglas Eck. "Enabling Factorized Piano Music Modeling and Generation with the MAESTRO Dataset." ICLR 2019.
