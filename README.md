[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/1412js/best-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/1412js/best-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

# Comets vs Rockets

A 5v5 browser soccer game. One canvas, one self-contained page, no libraries and no network: the
whole game lives in `game/index.html`. You play the Comets (orange) against the Rockets (blue), with
a goalkeeper and four outfielders a side, for three minutes of arcade football.

## How to play

You always control the Comets. The highlighted player is the Comets outfielder nearest the ball,
marked by a pulsing yellow ring; control switches to whoever is closest as play moves.

| Action | Keys |
| --- | --- |
| Move the highlighted player | Arrow keys or WASD |
| Shoot | Space |
| Pass | X or Z |
| Restart after full time | R |
| Mute / unmute | M |

Shooting and passing work when the ball is within reach. A shot is aimed at the far post; a pass
goes to the nearest teammate, led slightly ahead of their run. `M` toggles the sound the game makes
for kicks, passes, goals and the whistle.

## The match

- **Three minutes.** The clock in the HUD runs from 00:00 to 03:00. At full time the whistle blows
  and the FULL TIME card shows the final score and the winner (or DRAW); press `R` to play again.
- **Goals.** The ball has to cross the line between the posts. A goal freezes play under a GOAL!
  banner, updates the score, then restarts from the centre spot.
- **No stoppages.** There are no throw-ins, corners, fouls or offside. The ball bounces off the
  touchlines, the goal frames and the players, and play continues.

## The AI

- **Your teammates** hold formation, shift with the ball and close it down, but only you shoot and
  pass among the outfielders; your goalkeeper clears the ball himself.
- **The Rockets** are fully automatic: they press the ball, pass between themselves and shoot when
  they reach the final third.
- **Both goalkeepers** are automatic too. They track the ball along their line, react to shots,
  dive for the corners and clear the ball away when it reaches them.

## Run it

Open `game/index.html` in Chrome — double-click it, or drag it into a tab. The page is complete on
its own (inline script, no external assets), so it runs straight from `file://` and offline.

To serve it over HTTP instead, run a static server from this directory and open the `game/` path:

```sh
python3 -m http.server 8000
# then open http://localhost:8000/game/
```

Browsers start audio only after a user gesture, so the first key press or click enables sound.

## Hand-in

`main.ts` is the hand-in program. With Node 22 it runs as-is, no install and no build step:

```sh
node main.ts
```

It copies `game/` and `screenshots/` into the output directory — `$MAKEFUN_OUTPUT_DIR`, or `/output`
when the variable is unset — and writes `dossier.json` there with `buildDossier` from
`vendor/makefun-game.ts`, under the gate's caps: 160 KiB of source text, at most 4 screenshots of
256 KiB each, at most 993 game files and directories totalling 48 MiB, and paths of at most 1000
bytes. If `buildDossier` refuses the tree, the program prints a refusal report that walks the copied
`game/` and `screenshots/`, lists every cap violation it finds, and exits with status 1.

## Layout

```
game/index.html        the whole game: pitch, players, AI, HUD and audio
screenshots/           renders of the match handed in with it (the first by name is the cover)
main.ts                the hand-in program
vendor/makefun-game.ts the bounty's dossier library (copied, not written here)
```
