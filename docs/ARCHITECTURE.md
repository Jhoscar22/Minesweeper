# Architecture

## Two layers, one rule

```
core/  the rules      data in → data out. No DOM, no clock, no Math.random unless injected.
ui/    the screen     turns events into core calls, and core state into pixels.
```

**The UI never decides rules.** It asks the core ("reveal this cell") and draws whatever comes back. The rules can then be tested without a browser, and reused by any other UI (a React version, a terminal version).

## The data model (`core/types.ts`)

A `Game` is a plain object: size, mine count, a 2D array of cells (`cells[y][x]`), and a status.

```
status:  ready ──first reveal──▶ playing ──▶ won
                                    └──────▶ lost
```

- **`ready`** means no mines yet. They're placed on the first reveal, so the first click is always safe.
- Everything is `readonly`. Functions never change a `Game`; they return a new one.

## Immutability and structural sharing

Changing one cell creates a new outer array and a new row, but **reuses every other row and cell** as-is. Two consequences that the rest of the code depends on:

1. **"Nothing changed" is one comparison.** Moves return the *same object* when they do nothing (revealing a revealed cell, chording without enough flags), so the UI checks `next === game` and skips all work.
2. **"Which rows changed" is one comparison per row.** An unchanged row is literally the same object as before.

Bulk changes (flood fill, placing mines) go through `updatePositions`, which groups positions by row and copies each changed row once instead of copying the board once per cell.

## What happens on a click

```mermaid
sequenceDiagram
    participant P as Player
    participant I as input.ts
    participant M as mount.ts
    participant C as core/game.ts
    participant V as view.ts
    P->>I: click on a cell button
    I->>M: onPrimary(x, y)
    M->>C: reveal(game, x, y) or chord(game, x, y)
    C-->>M: next Game (or the same one)
    M->>M: update(next): timer start/stop, then render()
    M->>V: cellView(game, x, y), only for changed cells
    V-->>M: { text, className, label }
    M->>P: button.textContent / className updated
```

## Rendering: a cache with the right dependencies

`render()` remembers what's on screen (`renderedCells`, `renderedStatus`) and skips rows and cells whose objects didn't change. This is the same idea as `useMemo` in React.

**The trap:** after losing, every mine must appear, but the mine cells don't change. Only `status` does. So the cache depends on **cells and status**: if the status changed, the whole board is redrawn. A cache is only correct if it knows everything its result depends on.

## What a cell shows (`ui/view.ts`)

The core stores the truth; the view derives the display from it. The core never marks every mine as "revealed" on a loss: that would make `revealedCount` wrong and lose which mine exploded.

| Lost? | State | Mine? | Shows |
|---|---|---|---|
| no | hidden | — | `""` |
| no | flagged | — | 🚩 |
| no | revealed | no | number, or `""` |
| yes | hidden | yes | 💣 |
| yes | hidden | no | `""` |
| yes | flagged | yes | 🚩 |
| yes | flagged | no | ❌ |
| yes | revealed | yes | 💣 on red (the one that exploded) |
| yes | revealed | no | number, or `""` |
| won | hidden | yes | 🚩 (remaining mines get flagged) |

**During play, "mine?" must not matter.** If the display depended on it, inspecting the page would reveal the mines. `view.test.ts` checks this explicitly, and covers every row as a table-driven test (`it.each`).

## The UI pieces

| File | Responsibility |
|---|---|
| `mount.ts` | State, page structure, game flow (`startNewGame`, `update`), rendering, wiring |
| `input.ts` | Raw mouse/touch events → `onPrimary(x, y)` / `onFlag(x, y)`, using one listener per event type on the board (event delegation) |
| `stopwatch.ts` | Timer. Computes time from `Date.now()` instead of counting ticks, because browsers throttle intervals in background tabs |
| `view.ts` | Cell display (pure) |
| `difficulty.ts`, `format.ts` | Data and pure text helpers |

**Responsive by container.** `mount()` puts the game inside a `.ms-root` element that fills whatever width the host gives it and is a size container (`container-type: inline-size`). The card (`.minesweeper`) keeps its content-sized width, and `@container` rules in `style.css` pick the cell size and padding from the available width. The board is centered in the card, and its wrapper scrolls horizontally when even the smallest cells don't fit (expert on a phone).

`mount()` and `attachCellInput()` follow the same contract: **set something up, and return a function that undoes it.** That's what lets a host page remove the game without leaving listeners or timers behind.

## Testing

- **Core:** every rule, including properties checked over many random games (the first click is never a mine; mines are uniform).
- **Randomness is injected** (`reveal(game, x, y, random)`), so tests pass a predictable sequence and get the same board every time.
- **View:** the decision table above, row by row. Test games are built by hand as plain objects; no need to play to reach a state.
- **End to end:** Playwright plays the built app in Chromium (`e2e/`), on every pull request in CI.

## Two build outputs

| Output | Config | Folder | Used by |
|---|---|---|---|
| **App** | `vite.config.ts` | `dist/` | GitHub Pages (the playable page) |
| **Library** | `vite.lib.config.ts` + `tsconfig.lib.json` | `dist-lib/` | Other projects that install the game |

- **`src/index.ts` is the public API.** It re-exports `mount` and nothing else. `package.json` `exports` only exposes `.` (the JS and its types) and `./style.css`, so a host project cannot import internal files: they can change freely without breaking anyone.
- **Vite builds the JavaScript** (ES module only) and pulls the CSS imported by `mount.ts` into a separate `minesweeper.css`, which the host imports explicitly.
- **TypeScript builds the type declarations** (`emitDeclarationOnly`) into `dist-lib/types/`, mirroring `src/` (`rootDir: "src"`). `tsconfig.lib.json` extends `tsconfig.json` and only overrides what differs.
- **`prepare` runs `build:lib`**, so the library is built whenever dependencies are installed: in this repo, in CI, and when another project installs the game from GitHub. `dist-lib/` is never committed; `files: ["dist-lib"]` limits the installed package to it.
