// Works out which RPG Maker made a game, where its real root folder is, and which files matter.
(function (g) {
  'use strict';
  const dir = p => p.slice(0, p.lastIndexOf('/') + 1);

  // Highest folder that contains the marker file.
  function rootOf(paths, re) {
    let best = null;
    for (const p of paths) {
      const m = re.exec(p);
      if (m && (best === null || m[1].length < best.length)) best = m[1];
    }
    return best;
  }

  function detect(paths) {
    let root = rootOf(paths, /^((?:.*\/)?)js\/rmmz_core\.js$/i);
    if (root !== null) return { engine: 'mz', root };
    root = rootOf(paths, /^((?:.*\/)?)js\/rpg_core\.js$/i);
    if (root !== null) return { engine: 'mv', root };
    for (const [engine, ext, scripts] of [['ace', 'rgss3a', 'rvdata2'], ['vx', 'rgss2a', 'rvdata'], ['xp', 'rgssad', 'rxdata']]) {
      root = rootOf(paths, new RegExp('^((?:.*/)?)[^/]+\\.' + ext + '$', 'i'));
      if (root === null) root = rootOf(paths, new RegExp('^((?:.*/)?)data/scripts\\.' + scripts + '$', 'i'));
      if (root !== null) return { engine, root };
    }
    root = rootOf(paths, /^((?:.*\/)?)rpg_rt\.ldb$/i);
    if (root !== null) return { engine: '2k', root };
    // A runtime package: shared graphics and audio with no game in it.
    root = rootOf(paths, /^((?:.*\/)?)graphics\/(?:tilesets|characters|system)\/[^/]+$/i);
    if (root !== null) return { engine: 'rtp', root };
    root = rootOf(paths, /^((?:.*\/)?)(?:chipset|charset)\/[^/]+$/i);
    if (root !== null) return { engine: 'rtp', root };
    return null;
  }

  // Why an unrecognised download will not work, in words that help.
  function explain(paths) {
    const has = re => paths.some(p => re.test(p));
    if (has(/\.(rpa|rpyc)$/i)) return 'This is a Ren\u2019Py game, not RPG Maker.';
    if (has(/(^|\/)(UnityPlayer\.dll|globalgamemanagers)$/i)) return 'This is a Unity game, not RPG Maker.';
    if (has(/\.wolf$/i)) return 'This is a WOLF RPG Editor game, which is a different engine.';
    if (has(/\.pck$/i)) return 'This looks like a Godot game, not RPG Maker.';
    if (has(/\.(zip|7z|rar)$/i)) return 'There is another archive inside this one. Extract it first, then import the inner one.';
    if (has(/\.exe$/i)) return 'I only found a Windows program. The game files are packed inside the .exe, so they need to be unpacked on a computer first.';
    return 'I couldn\u2019t find an RPG Maker game in there.';
  }

  const NW_DIRS = /^(locales|swiftshader|pnacl|save)\//i;
  const JUNK = /(^|\/)(__macosx|\.git)\/|(^|\/)(\.ds_store|thumbs\.db|desktop\.ini)$/i;
  // Returns the path inside the game, or null when the file is not needed to play.
  function keep(path, found) {
    if (!path.toLowerCase().startsWith(found.root.toLowerCase())) return null;
    const p = path.slice(found.root.length);
    if (!p || JUNK.test(p)) return null;
    if (found.engine === 'mv' || found.engine === 'mz') {
      if (NW_DIRS.test(p) || /\.(exe|dll|so|dylib|pak|nexe)$/i.test(p)) return null;
      if (!p.includes('/') && /\.(dat|bin|log|html\.bak)$/i.test(p)) return null;
      if (/^credits\.html$/i.test(p)) return null;
    } else if (/\.(exe|com|bat|lnk)$/i.test(p) && !/^rpg_rt\.exe$/i.test(p)) return null;
    return p;
  }

  // Save files that came with the download (or were copied from a PC).
  function saveName(path, found) {
    const file = path.slice(path.lastIndexOf('/') + 1), at = dir(path).toLowerCase(), root = found.root.toLowerCase();
    if (found.engine === 'mv' && (at === root + 'save/' || at === root.replace(/www\/$/, '') + 'save/')) {
      const m = /^(?:file(\d+)|(global)|(config))\.rpgsave$/i.exec(file);
      if (m) return m[1] ? 'RPG File' + m[1] : m[2] ? 'RPG Global' : 'RPG Config';
    }
    if (found.engine === 'mz' && at === root + 'save/') {
      const m = /^(.+)\.rmmzsave$/i.exec(file);
      if (m) return m[1].toLowerCase();
    }
    if (found.engine === '2k' && at === root && /^save\d\d\.lsd$/i.test(file)) return 'Save' + file.slice(4, 6) + '.lsd';
    if (/^(xp|vx|ace)$/.test(found.engine) && at === root && /^save.*\.(rxdata|rvdata2?)$/i.test(file)) return file;
    return null;
  }

  g.RPDetect = { detect, explain, keep, saveName };
})(self);
