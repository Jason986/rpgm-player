# RPGM Player

A Home Screen app for iPhone that plays RPG Maker games you download, with touch controls, cheats, and a save and data editor. Games, saves and edits stay on the phone. Nothing is uploaded.

| RPG Maker | Runs through | Needs |
| --- | --- | --- |
| MV, MZ | The game's own engine, in the browser | iOS 16.4 or newer |
| 2000, 2003 | EasyRPG Player | iOS 16.4 or newer |
| XP, VX, VX Ace | mkxp-z in RetroArch | iOS 17 or newer, 44 MB engine download on first start |

## Put it online

It is a folder of static files with no build step, and it needs an `https://` address. On GitHub: open the repository's Settings, then Pages, choose "Deploy from a branch", pick `main` and `/ (root)`, and save. The address appears on the same page after a minute or two.

## Put it on the phone

1. Open the address in Safari.
2. Tap Share, then Add to Home Screen.
3. Always open it from the Home Screen icon. The Safari tab keeps its own separate games and saves.

## Add games

Tap Add game and pick a `.zip`, `.7z` or `.rar`, or an unpacked folder. The type is detected for you.

- Some XP, VX and VX Ace games need RPG Maker's shared files (the "RTP"). Add them the same way you add a game. The app says when one is missing.
- A game that comes only as a single `.exe` has to be unpacked on a computer first.
- Unity, Ren'Py, Godot and RPG Maker Unite games do not work.

## Cheats and editing

- In a game, tap Cheats. In XP, VX and VX Ace choose Open cheat menu, or press L and R together.
- Gallery (in Cheats) finds the game's gallery and unlocks it. A gallery room only looks unlocked while you are in it, so the story is not changed. If a room isn't found (MV and MZ), stand in it and use Unlock this room. Galleries built in an unusual way may still not open. RPG Maker 2000/2003 games do not have this.
- Find values (in Cheats, MV and MZ) lists the numbers that just changed, the ones the game checks most, and the ones named after a character. It also searches by the number on screen. Values kept inside a game's own custom code may not show up.
- Chinese, Japanese and Korean names in the cheats menu (MV and MZ) are shown in English with the original underneath. This is a word-for-word gist made on your device, so nothing is sent anywhere. The word list (about 1 MB) is downloaded once, the first time a game needs it.
- Library asks before it leaves a game, because anything not saved is lost.
- In the library, Options has Saves (edit, back up, add) and Edit game data (items, enemies, characters, maps). Edits can be undone; the original files are kept.

## Changing the app

- Raise `VERSION` in `sw.js` with every change you publish, or phones keep the old files.
- Raise `ENGINES` there only when an engine file itself is replaced.

## Licences

The app bundles other people's work, listed with source links in [vendor/licenses/README.txt](vendor/licenses/README.txt). EasyRPG Player is GPL-3.0; mkxp-z and RetroArch are GPL, so keep those notices if you share a copy. No games or RTP files are included.
