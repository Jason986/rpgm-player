// Puts the names a game's makers gave their switches, values, items and maps into English, for the
// cheats panel. It works on the phone with word lists, so nothing about the game is sent anywhere.
// Names are short labels, which word-for-word handles well. The original always stays next to it.
(function () {
  'use strict';
  const HAN = '\u3400-\u9fff\u3005', KANA = '\u3040-\u30ff', HANGUL = '\uac00-\ud7a3';
  const FOREIGN = new RegExp(`[${HAN}${KANA}${HANGUL}]`), RUN = new RegExp(`[${HAN}${KANA}${HANGUL}]+`, 'g');
  // What these words mean in a game, ahead of the general word lists. "-" leaves a word out.
  const GAME = {
    zh: `是否 whether|章 chapter|话 episode|幕 act|药水 potion|剑 sword|铁 iron|银 silver|钢 steel|刀 blade|枪 spear|弓 bow|杖 staff|盾 shield|戒指 ring|项链 necklace|一 one|二 two|三 three|王 king|场 place|铁匠 blacksmith|击败 defeated|打倒 defeated|精液 semen|内衣 underwear|内裤 panties|的 -|地 -|之 -|了 -|与 and|和 and|或 or|及 and|在 at|是 is|否 no|有 has|无 no|没有 no|不 not|未 not|已 already|被 by|从 from|到 to|中 in|内 inside|外 outside|上 up|下 down|左 left|右 right|前 before|后 after|新 new|旧 old|大 big|小 small|多 many|男 male|女 female|第 no.|个 -|只 only|年 year|月 month|日 day|天 day|时 hour|分 minute|秒 second|小时 hours|分钟 minutes|值 value|数 count|数值 value|点 points|点数 points|级 level|次 times|次数 times|等级 level|人数 people|人 person|钱 money|金 gold|血 blood|血量 HP|攻 attack|防 defense|魔 magic|力 power|度 level|率 rate|量 amount|号 no.|编号 number|开 on|关 off|开启 open|关闭 closed|打开 open|启用 enabled|禁用 disabled|回廊 corridor|走廊 corridor|治疗 healing|恢复 recovery|回复 recovery|解毒 antidote|开始 start|结束 end|完成 done|成功 success|失败 failed|进行 in progress|进行中 in progress|触发 triggered|发生 happened|解锁 unlocked|解除 removed|获得 obtained|取得 obtained|拥有 owned|持有 held|使用 used|选择 choice|选项 choice|判定 check|判断 check|检查 check|确认 confirm|设定 setting|设置 setting|显示 show|隐藏 hide|控制 control|切换 toggle|模式 mode|类型 type|种类 type|编 no.|标记 mark|标志 flag|旗标 flag|开关 switch|变量 variable|变数 variable|计数 count|计时 timer|计时器 timer|累计 total|总计 total|总数 total|总 total|当前 current|目前 current|现在 current|最大 max|最高 highest|最小 min|最低 lowest|上限 max|下限 min|剩余 left|临时 temp|暂时 temp|暂存 temp|随机 random|随机数 random number|亂數 random number|乱数 random number|固定 fixed|自动 auto|通用 general|公共 common|公用 common|系统 system|测试 test|作弊 cheat|备用 spare|预留 reserved|空 empty|无用 unused|废弃 unused|时间 time|时段 time of day|早上 morning|早晨 morning|上午 morning|中午 noon|下午 afternoon|傍晚 evening|晚上 night|夜晚 night|深夜 late night|白天 daytime|日期 date|天数 days|日数 days|星期 weekday|季节 season|天气 weather|地图 map|位置 position|坐标 position|座标 position|朝向 facing|方向 direction|场所 place|地点 place|入口 entrance|出口 exit|传送 teleport|玩家 player|主角 hero|主人公 hero|男主角 hero|男主 hero|女主角 heroine|女主 heroine|队伍 party|队友 party member|同伴 companion|伙伴 companion|敌人 enemy|怪物 monster|魔物 monster|首领 boss|头目 boss|魔王 demon lord|勇者 hero|村民 villager|村长 village chief|商人 merchant|老板 shopkeeper|店长 shopkeeper|士兵 soldier|守卫 guard|骑士 knight|国王 king|公主 princess|哥布林 goblin|史莱姆 slime|兽人 orc|盗贼 thief|山贼 bandit|强盗 bandit|触手 tentacle|经验 EXP|经验值 EXP|金钱 money|金币 gold|所持金 money|好感 affection|好感度 affection|信赖度 trust|信任度 trust|亲密度 intimacy|爱情度 love|声望 reputation|名声 reputation|评价 rating|善恶 morality|体力 stamina|精力 energy|耐力 stamina|疲劳 fatigue|疲劳度 fatigue|饥饿度 hunger|心情 mood|压力 stress|理智 sanity|欲望 desire|性欲 desire|淫乱度 lewdness|淫乱 lewdness|淫荡度 lewdness|淫荡 lewdness|淫 lewd|淫纹 womb mark|色情度 lewdness|堕落度 corruption|堕落 corruption|恶堕 corruption|侵蚀度 corruption|污染度 corruption|屈服度 submission|服从度 obedience|调教度 training|调教 training|开发度 development|开发 development|敏感度 sensitivity|感度 sensitivity|快感 pleasure|高潮 climax|发情 heat|兴奋度 arousal|羞耻心 shame|羞耻度 shame|羞耻 shame|露出度 exposure|露出 exposure|处女 virgin|怀孕 pregnant|妊娠 pregnancy|怀孕度 pregnancy|胸 chest|战斗 battle|战败 defeat|败北 defeat|胜利 victory|逃跑 escape|回合 turn|技能 skill|道具 item|物品 item|装备 equipment|武器 weapon|防具 armor|服装 outfit|衣服 clothes|换装 outfit change|耐久度 durability|耐久 durability|状态 status|剧情 story|主线 main story|主线剧情 main story|支线 side story|支线剧情 side story|任务 quest|主线任务 main quest|支线任务 side quest|委托 request|事件 event|对话 dialogue|台词 lines|立绘 portrait|表情 expression|图片 picture|动画 animation|进度 progress|阶段 stage|章节 chapter|序章 prologue|第一章 chapter 1|第二章 chapter 2|第三章 chapter 3|结局 ending|回忆 memory|回想 recollection|记忆 memory|回忆室 memory room|回忆大厅 hall of memories|场景 scene|画廊 gallery|鉴赏 gallery|周目 playthrough|成就 achievement|难度 difficulty|格式 format|数字 number|文字 text|名字 name|名称 name|商店 shop|旅馆 inn|酒馆 tavern|酒吧 bar|公会 guild|教会 church|教堂 church|家 home|房间 room|森林 forest|洞窟 cave|洞穴 cave|地下城 dungeon|迷宫 maze|城镇 town|村庄 village|村 village|城堡 castle|王城 royal city|监狱 prison|牢房 cell|学校 school|浴室 bathroom|厕所 toilet|钥匙 key|宝箱 chest|门 door|机关 mechanism|陷阱 trap`,
    ja: `章 chapter|話 episode|ポーション potion|剣 sword|鉄 iron|銀 silver|鋼 steel|刀 blade|槍 spear|弓 bow|杖 staff|盾 shield|指輪 ring|首飾り necklace|王 king|撃破 defeated|精液 semen|下着 underwear|仕事 job|の -|が -|は -|を -|に -|へ -|で at|と and|から from|まで until|や and|も also|な -|した done|する -|中 in progress|後 after|前 before|時 hour|分 minute|秒 second|日 day|月 month|年 year|回数 times|回 times|数 count|値 value|数値 value|度 level|率 rate|用 for|済み done|済 done|番号 number|人数 people|個数 amount|レベル level|フラグ flag|イベント event|スイッチ switch|変数 variable|カウント count|カウンター counter|タイマー timer|管理 control|制御 control|処理 process|判定 check|確認 check|選択 choice|選択肢 choice|選択中 selected|結果 result|乱数 random number|ランダム random|一時 temp|一時保存 temp|作業用 temp|仮 temp|汎用 general|共通 common|予備 spare|未使用 unused|最大 max|最小 min|現在 current|累計 total|合計 total|残り left|残 left|時間 time|時刻 time|時間帯 time of day|日付 date|日数 days|曜日 weekday|天候 weather|天気 weather|朝 morning|昼 daytime|夕方 evening|夜 night|座標 position|位置 position|向き facing|方向 direction|場所 place|現在地 current place|マップ map|マップ移動 map change|移動 move|主人公 hero|ヒロイン heroine|プレイヤー player|仲間 companion|パーティ party|敵 enemy|魔物 monster|モンスター monster|ボス boss|魔王 demon lord|勇者 hero|村人 villager|村長 village chief|商人 merchant|店主 shopkeeper|兵士 soldier|騎士 knight|王様 king|姫 princess|ゴブリン goblin|スライム slime|オーク orc|盗賊 thief|山賊 bandit|触手 tentacle|経験値 EXP|所持金 money|お金 money|金額 amount of money|借金 debt|好感度 affection|信頼度 trust|親密度 intimacy|愛情 love|愛情度 love|評判 reputation|名声 reputation|体力 HP|魔力 MP|疲労 fatigue|疲労度 fatigue|空腹 hunger|空腹度 hunger|気分 mood|ストレス stress|正気度 sanity|淫乱度 lewdness|淫乱 lewdness|淫乱値 lewdness|淫 lewd|淫紋 womb mark|堕落度 corruption|堕落 corruption|悪堕ち corruption|侵食度 corruption|汚染度 corruption|屈服度 submission|服従度 obedience|従順度 obedience|調教度 training|調教 training|開発度 development|開発 development|感度 sensitivity|快感 pleasure|快楽 pleasure|絶頂 climax|発情 heat|発情度 heat|興奮度 arousal|羞恥心 shame|羞恥 shame|露出度 exposure|露出 exposure|処女 virgin|妊娠 pregnancy|妊娠中 pregnant|戦闘 battle|戦闘中 in battle|敗北 defeat|敗北回数 defeats|勝利 victory|勝利回数 wins|逃走 escape|ターン turn|スキル skill|技 skill|道具 item|アイテム item|装備 equipment|武器 weapon|防具 armor|服装 outfit|衣装 outfit|服 clothes|着替え outfit change|裸 naked|全裸 naked|耐久値 durability|耐久 durability|状態 status|ステータス status|状態異常 status effect|ストーリー story|本編 main story|メイン main|サブ side|クエスト quest|依頼 request|会話 dialogue|立ち絵 portrait|立絵 portrait|表情 expression|ピクチャ picture|アニメーション animation|進行 progress|進行度 progress|進捗 progress|段階 stage|章 chapter|序章 prologue|エンディング ending|エンド ending|回想 recollection|回想部屋 recollection room|回想ルーム recollection room|シーン scene|ギャラリー gallery|鑑賞 gallery|回廊 corridor|廊下 corridor|回復 recovery|治療 healing|解毒 antidote|周回 playthrough|周目 playthrough|実績 achievement|難易度 difficulty|開放 unlocked|解放 unlocked|解禁 unlocked|閲覧 viewed|既読 read|入手 obtained|取得 obtained|所持 held|使用 used|達成 achieved|完了 done|終了 ended|開始 started|発生 happened|発生中 active|発動 triggered|成功 success|失敗 failed|表示 show|非表示 hide|設定 setting|禁止 disabled|許可 allowed|自動 auto|並列 parallel|店 shop|宿屋 inn|宿 inn|酒場 tavern|ギルド guild|教会 church|自宅 home|家 house|部屋 room|森 forest|洞窟 cave|ダンジョン dungeon|迷宮 maze|町 town|街 town|村 village|城 castle|王都 royal capital|牢屋 prison cell|牢獄 prison|学校 school|風呂 bath|トイレ toilet|鍵 key|宝箱 chest|扉 door|罠 trap`,
    ko: `장 chapter|검 sword|철 iron|은검 silver sword|창 spear|활 bow|지팡이 staff|방패 shield|반지 ring|목걸이 necklace|물약 potion|포션 potion|처치 defeated|속옷 underwear|의 -|을 -|를 -|은 -|는 -|에 at|와 and|과 and|및 and|중 in progress|후 after|전 before|시 hour|분 minute|초 second|일 day|월 month|년 year|수 count|값 value|횟수 times|회수 times|번호 number|레벨 level|플래그 flag|이벤트 event|스위치 switch|변수 variable|카운트 count|타이머 timer|판정 check|확인 check|선택 choice|선택지 choice|랜덤 random|난수 random number|임시 temp|공용 common|공통 common|예비 spare|미사용 unused|최대 max|최소 min|현재 current|누적 total|총 total|합계 total|남은 left|시간 time|날짜 date|일수 days|요일 weekday|날씨 weather|아침 morning|낮 daytime|저녁 evening|밤 night|좌표 position|위치 position|방향 direction|장소 place|지도 map|맵 map|이동 move|주인공 hero|여주인공 heroine|히로인 heroine|플레이어 player|동료 companion|파티 party|적 enemy|몬스터 monster|보스 boss|마왕 demon lord|용사 hero|촌장 village chief|상인 merchant|병사 soldier|기사 knight|왕 king|공주 princess|고블린 goblin|슬라임 slime|오크 orc|도적 thief|촉수 tentacle|경험치 EXP|소지금 money|돈 money|골드 gold|호감도 affection|신뢰도 trust|친밀도 intimacy|애정도 love|평판 reputation|명성 reputation|체력 HP|마력 MP|피로도 fatigue|피로 fatigue|기분 mood|스트레스 stress|욕망 desire|성욕 desire|음란도 lewdness|음란 lewdness|타락도 corruption|타락 corruption|굴복도 submission|복종도 obedience|조교도 training|조교 training|개발도 development|민감도 sensitivity|쾌감 pleasure|쾌락 pleasure|절정 climax|발정 heat|흥분도 arousal|수치심 shame|노출도 exposure|노출 exposure|처녀 virgin|임신 pregnancy|전투 battle|패배 defeat|승리 victory|도주 escape|턴 turn|스킬 skill|도구 item|아이템 item|장비 equipment|무기 weapon|방어구 armor|의상 outfit|옷 clothes|내구도 durability|상태 status|스토리 story|메인 main|서브 side|퀘스트 quest|의뢰 request|대화 dialogue|스탠딩 portrait|표정 expression|그림 picture|진행도 progress|진행 progress|단계 stage|챕터 chapter|엔딩 ending|회상 recollection|회상방 recollection room|추억 memory|갤러리 gallery|회차 playthrough|업적 achievement|난이도 difficulty|해금 unlocked|해제 removed|획득 obtained|소지 held|사용 used|완료 done|종료 ended|시작 started|발생 happened|성공 success|실패 failed|표시 show|숨김 hide|설정 setting|금지 disabled|자동 auto|상점 shop|여관 inn|술집 tavern|길드 guild|교회 church|집 home|방 room|숲 forest|동굴 cave|던전 dungeon|미궁 maze|마을 town|성 castle|감옥 prison|학교 school|욕실 bathroom|화장실 toilet|열쇠 key|보물상자 chest|문 door|함정 trap`
  };
  const MARKS = { '\u300c': '"', '\u300d': '"', '\u300e': '"', '\u300f': '"', '\u3010': '[', '\u3011': ']', '\u3014': '[', '\u3015': ']', '\u300a': '"', '\u300b': '"', '\u3008': '"', '\u3009': '"', '\u3001': ', ', '\u3002': '. ', '\u30fb': ' ', '\u2192': ' \u2192 ', '\u301c': '~' };

  // ---- spelling out names nobody has a word for ----
  const ROMA = {};
  '\u30a2a\u30a4i\u30a6u\u30a8e\u30aao\u30abka\u30adki\u30afku\u30b1ke\u30b3ko\u30acga\u30aegi\u30b0gu\u30b2ge\u30b4go\u30b5sa\u30b7shi\u30b9su\u30bbse\u30bdso\u30b6za\u30b8ji\u30bazu\u30bcze\u30bezo\u30bfta\u30c1chi\u30c4tsu\u30c6te\u30c8to\u30c0da\u30c2ji\u30c5zu\u30c7de\u30c9do\u30cana\u30cbni\u30ccnu\u30cdne\u30ceno\u30cfha\u30d2hi\u30d5fu\u30d8he\u30dbho\u30d0ba\u30d3bi\u30d6bu\u30d9be\u30dcbo\u30d1pa\u30d4pi\u30d7pu\u30dape\u30ddpo\u30dema\u30dfmi\u30e0mu\u30e1me\u30e2mo\u30e4ya\u30e6yu\u30e8yo\u30e9ra\u30eari\u30ebru\u30ecre\u30edro\u30efwa\u30f2wo\u30f3n\u30f4vu'
    .replace(/([\u30a0-\u30ff])([a-z]+)/g, (m, k, r) => { ROMA[k] = r; });
  const SMALL = { '\u30a1': 'a', '\u30a3': 'i', '\u30a5': 'u', '\u30a7': 'e', '\u30a9': 'o', '\u30e3': 'ya', '\u30e5': 'yu', '\u30e7': 'yo' };
  function kana(s) {
    let out = '', twice = false;
    for (let c of s) {
      const n = c.charCodeAt(0); if (n >= 0x3041 && n <= 0x3096) c = String.fromCharCode(n + 96);
      if (c === '\u30c3') { twice = true; continue; }
      if (c === '\u30fc') continue;
      if (SMALL[c]) { out = /(sh|ch|j)i$/.test(out) ? out.slice(0, -1) + SMALL[c].replace('y', '') : /[iueo]$/.test(out) ? out.slice(0, -1) + SMALL[c] : out + SMALL[c]; continue; }
      const r = ROMA[c]; if (!r) return '';
      out += twice ? r[0] + r : r; twice = false;
    }
    return out;
  }
  const KO = ['g,kk,n,d,tt,r,m,b,pp,s,ss,,j,jj,ch,k,t,p,h', 'a,ae,ya,yae,eo,e,yeo,ye,o,wa,wae,oe,yo,u,wo,we,wi,yu,eu,ui,i', ',k,k,k,n,n,n,t,l,k,m,l,l,l,p,l,m,p,p,t,t,ng,t,t,k,t,p,t'].map(s => s.split(','));
  const hangul = s => [...s].map(c => { const n = c.charCodeAt(0) - 0xac00; return KO[0][Math.floor(n / 588)] + KO[1][Math.floor(n % 588 / 28)] + KO[2][n % 28]; }).join('');
  const capital = s => s.charAt(0).toUpperCase() + s.slice(1);

  // ---- one language's words ----
  function readBook(lang, text) {
    const words = new Map(), sound = new Map(), simple = new Map(), lines = text.split('\n');
    const [from, to] = lines[0].split('\t'); if (to) { const b = [...to]; [...from].forEach((c, i) => simple.set(c, b[i])); }
    for (const p of lines[1].split(' ')) if (p) sound.set(p[0], p.slice(1));
    for (let i = 2; i < lines.length; i++) { const t = lines[i].indexOf('\t'); if (t > 0) words.set(lines[i].slice(0, t), [+lines[i][t + 1], lines[i].slice(t + 2)]); }
    for (const e of GAME[lang].split('|')) { const t = e.indexOf(' '), w = e.slice(0, t), g = e.slice(t + 1); words.set([...w].map(c => simple.get(c) || c).join(''), [9, g === '-' ? '' : g, true]); }
    return { lang, words, sound, simple };
  }

  // Japanese verbs, found behind their usual past and joining forms: \u5012\u3057\u305f from \u5012\u3059.
  const ENDS = [[/(\u3063\u305f|\u3063\u3066)$/, '\u308b\u3046\u3064'], [/(\u3044\u305f|\u3044\u3066)$/, '\u304f'], [/(\u3044\u3060|\u3044\u3067)$/, '\u3050'], [/(\u3057\u305f|\u3057\u3066)$/, '\u3059'], [/(\u3093\u3060|\u3093\u3067)$/, '\u3080\u3076\u306c'], [/(\u305f|\u3066)$/, '\u308b']];
  function verb(book, s) {
    if (book.lang !== 'ja' || !/^[\u3400-\u9fff]+[\u3041-\u3096]+$/.test(s)) return null;
    for (const [end, tails] of ENDS) if (end.test(s)) for (const t of tails) { const w = book.words.get(s.replace(end, t)); if (w) return w; }
    return null;
  }

  // Splits a run of characters into words, as few and as common as possible.
  function split(book, run) {
    const cs = [...run], n = cs.length, best = [0], from = [0], word = [null];
    for (let i = 1; i <= n; i++) {
      best[i] = best[i - 1] + 6; from[i] = i - 1; word[i] = null;
      for (let j = Math.max(0, i - 8); j < i; j++) {
        const s = cs.slice(j, i).join(''), w = book.words.get(s) || verb(book, s); if (!w) continue;
        const cost = best[j] + (w[2] ? 1 : 2 - w[0] * 0.08) + (i - j === 1 && !w[2] ? 1.2 : 0);
        if (cost < best[i]) { best[i] = cost; from[i] = j; word[i] = w; }
      }
    }
    const out = []; for (let i = n; i > 0; i = from[i]) out.unshift({ s: cs.slice(from[i], i).join(''), w: word[i] });
    return out;
  }
  const spell = (book, s) => {
    if (/^[\u3040-\u30ff]+$/.test(s)) return capital(kana(s)) || s;
    if (/^[\uac00-\ud7a3]+$/.test(s)) return capital(hangul(s));
    const all = [...s].map(c => book.sound.get(c)); return book.lang === 'zh' && all.every(Boolean) ? capital(all.join('')) : s;
  };
  function phrase(book, run) {
    if (book.simple.size) run = [...run].map(c => book.simple.get(c) || c).join('');
    // Katakana and Korean spell out sounds, so a leftover piece there means the whole thing is a name.
    const loud = run.match(/[\u30a0-\u30ff]+|[^\u30a0-\u30ff]+/g);
    if (loud.length > 1) return loud.map(r => phrase(book, r)).filter(Boolean).join(' ');
    if (/^[\u30a0-\u30ff]+$/.test(run) && !book.words.has(run)) { const p = split(book, run); if (p.some(q => !q.w || !q.w[2] && q.s.length < 3)) return spell(book, run); }
    if (book.lang === 'ko') {
      const p = split(book, run), out = []; let name = '';
      const odd = q => !q.w || !q.w[2] && q.s.length < 2, take = () => { if (name) out.push(spell(book, name)); name = ''; };
      p.forEach((q, i) => { const own = q.w && q.w[2]; if (!own && (odd(q) || name || p[i + 1] && !(p[i + 1].w && p[i + 1].w[2]) && odd(p[i + 1]))) name += q.s; else { take(); if (q.w[1]) out.push(q.w[1]); } });
      take(); return out.join(' ');
    }
    const out = []; let odd = '';   // characters that only make sense as sounds, such as a person's name
    const flush = () => { if (odd) out.push(spell(book, odd)); odd = ''; };
    const parts = split(book, run);
    parts.forEach((p, i) => {
      const lone = [...p.s].length === 1 && p.w && !p.w[2], near = q => q && [...q.s].length === 1 && !(q.w && q.w[2]);
      if (!p.w || lone && (near(parts[i - 1]) || near(parts[i + 1]))) { odd += p.s; return; }
      flush(); if (p.w[1]) out.push(p.w[1]);
    });
    flush(); return out.join(' ');
  }

  const done = new Map(); let home = '', last = Promise.resolve();
  const has = { ko: new RegExp(`[${HANGUL}]`), ja: new RegExp(`[${KANA}]`) };
  const langOf = s => has.ko.test(s) ? 'ko' : has.ja.test(s) ? 'ja' : home;
  function english(book, text) {
    const s = text.normalize('NFKC').replace(/\u7b2c\s*(\d+)\s*([\u7ae0\u8a71\u8bdd\u90e8\u5929\u65e5\u591c\u5e55])/g, '$2$1').replace(/_+/g, ' - ').replace(/[\u3001\u3002\u3008-\u3011\u3014\u3015\u30fb\u2192\u301c]/g, c => MARKS[c] || c);
    const out = s.replace(RUN, r => ' ' + phrase(book, r) + ' ').replace(/\s+/g, ' ').replace(/ ([)\],.:;!?%])/g, '$1').replace(/([(\[]) /g, '$1').trim();
    return /[a-z]/i.test(out) && out !== s ? capital(out) : '';
  }
  async function learn(names) {
    if (!home) {   // Han characters alone don't say Chinese or Japanese, so the rest of the names decide
      home = names.filter(s => has.ja.test(s)).length > names.length * 0.04 ? 'ja' : 'zh';
    }
    const by = {}; for (const s of names) (by[langOf(s)] = by[langOf(s)] || []).push(s);
    for (const lang in by) {
      const r = await fetch(window.__RP.base + 'vendor/names/' + lang + '.txt'); if (!r.ok) throw new Error('No word list');
      const book = readBook(lang, await r.text());   // several megabytes, so it isn't kept
      for (const s of by[lang]) { let e = ''; try { e = english(book, s); } catch (x) {} done.set(s, e); }
    }
    return true;
  }

  window.RPNames = {
    // The English for a name, or '' when it needs none or isn't known yet.
    en: s => done.get(s) || '',
    // Works out every name in these lists that hasn't been yet. Resolves to whether any was new.
    prepare(lists) {
      return last = last.catch(() => {}).then(() => {
        const names = new Set(); for (const l of lists) for (const s of l || []) if (typeof s === 'string' && s.length < 200 && !done.has(s) && FOREIGN.test(s)) names.add(s);
        return names.size ? learn([...names]) : false;
      });
    }
  };
})();
