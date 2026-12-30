Bundled software and its licences

Engines
EasyRPG Player 0.8.x (web build)        GPL-3.0      easyrpg-player-GPL-3.0.txt
  engine/easyrpg/index.js, index.wasm
  Source: https://github.com/EasyRPG/Player and https://github.com/EasyRPG/liblcf
mkxp-z libretro 2.4.2 (fb821ef)         GPL-2.0+     mkxp-z-GPL-2.0.txt
  engine/mkxp/mkxp-z_libretro.js, mkxp-z_libretro.wasm
  Source: https://github.com/white-axe/mkxp-z (branch libretro-syntax-transform)
RetroArch 1.22.2 (inside the same file) GPL-3.0      easyrpg-player-GPL-3.0.txt has the licence text
  Source: https://github.com/libretro/RetroArch
  engine/mkxp/boot.js changes one line of the engine's start-up code while loading it; the change is in that file.
Nostalgist 0.23.0                       MIT          nostalgist-MIT.txt
  Source: https://github.com/arianrhodsandlot/nostalgist

Libraries
lz-string 1.5.0                         MIT          lz-string.txt
pako 3.0.3                              MIT, Zlib    pako.txt
@hyrious/marshal 0.3.5                  MIT          _hyrious_marshal.txt
@wasm-audio-decoders/ogg-vorbis 0.1.20  MIT          (declared in its package.json)
libarchive-wasm 1.2.0                   MIT          (declared in its package.json; wraps libarchive, BSD-2-Clause)
rpgrt 0.3.1                             MIT          rpgrt.txt

Fonts
DotGothic16                             OFL-1.1      dotgothic16.txt
WenQuanYi Micro Hei                     Apache-2.0 or GPL-3.0 with font exception   wqy-microhei-Apache-2.0.txt
  engine/mkxp/wqymicrohei.ttf, copied from the mkxp-z source

Word lists (vendor/names, used to show Chinese, Japanese and Korean names in English)
zh.txt, ja.txt, ko.txt                  CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0/
  Shortened and merged for this app from:
  CC-CEDICT, https://cc-cedict.org (through the cedict-json package)
  JMdict, the property of the Electronic Dictionary Research and Development Group, used in conformance
    with the Group's licence, https://www.edrdg.org/edrdg/licence.html
  English Wiktionary contributors, https://en.wiktionary.org (through https://kaikki.org)
  The @langle dictionary packages, which combine the above with some machine-written meanings
