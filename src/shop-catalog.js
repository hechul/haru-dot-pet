// The shop icon and the room share this master. One cell is two logical room pixels.
// Light falls from the window (upper left); O is walnut ink, not pure black.
export const SHOP_PALETTE = Object.freeze({
  O: '#95714e', D: '#b18360', A: '#d5a56e', H: '#f1cf96', C: '#fff0c7',
  T: '#6c9784', S: '#a5b997', G: '#d5d8a6', B: '#9ebfb2', P: '#dca58c',
});

// Landmarks in the 192×144 themed room: the frame crown is y=16, the
// front edge of the sill starts at y=62, and the floor starts at y=103.
export const SLOTS = Object.freeze({
  rail:   { x: 79,  y: 16,  w: 34, h: 20, label: '창문' },
  sill:   { x: 52,  y: 46,  w: 20, h: 16, label: '창턱' },
  wall:   { x: 158, y: 22,  w: 22, h: 18, label: '벽' },
  nook:   { x: 40,  y: 93,  w: 22, h: 24, label: '마루 안쪽' },
  corner: { x: 14,  y: 94,  w: 22, h: 24, label: '마루 왼쪽' },
  mat:    { x: 136, y: 122, w: 30, h: 14, label: '바닥(러그)' },
});

function item(id, name, price, description, slot, glyph) {
  return Object.freeze({ id, name, price, description, slot, glyph: Object.freeze(glyph) });
}

export const ITEMS = Object.freeze([
  item('button-pot', '단추 화분', 20, '창턱에 올린 단추만 한 새싹이에요.', 'sill', [
    '.G......', 'GST..GS.', '.ST.GST.', '...TT...',
    '..OOOO..', '.OCHHAO.', '..OHAO..', '...OO...',
  ]),
  item('amber-candle', '호박빛 캔들', 24, '촛불 한 점이 창가에 머물러요.', 'sill', [
    '....H...', '...CHA..', '....D...', '..OOOO..',
    '..OCHAO.', '..OPPAO.', '..OHAAO.', '.OOOOOO.',
  ]),
  item('cloud-cushion', '구름 방석', 28, '보송한 조각구름을 마루에 놓아요.', 'mat', [
    '....OOO.......', '..OOCCHOO.....', '.OCCHHBCHOOO..', 'OCCHBBBBBBSHO.',
    'OHBBBSBSSSTTO.', '.OTTSTSTTTOO..', '...OOOOOOO....',
  ]),
  item('patch-rug', '조각 러그', 32, '크림과 청록 천을 한 땀씩 이었어요.', 'mat', [
    '...OOOOOOOOOO..', '..OHHHBBHHBBOH.', '.OHCCHBBHHBBOA.', 'HOHHBBHHBBHHOH.',
    'AOHCBCHHBBHHOA.', 'HOOOOOOOOOOOOH.', '.A.A.A.A.A.A...',
  ]),
  item('leaf-planter', '둥근잎 화분', 36, '동그란 잎 사이로 햇살이 비쳐요.', 'corner', [
    '...GG......', '..GSST.....', '...ST..GG..', '....T.GSST.',
    '.GGS.T.TT..', '.GSSTTT....', '..ST.T.....', '..OOOOOOO..',
    '.OCHHAAADO.', '..OHHAAOO..', '...OHADO...', '....OOO....',
  ]),
  item('moon-clock', '초승달 벽시계', 36, '작은 시곗바늘이 오후를 가리켜요.', 'wall', [
    '....OOO....', '..OOHHHOO..', '.OHCCHHHAO.', '.OCCOCCCHO.',
    '.OHCOOCCAO.', '.OHCCCCCAO.', '.OAHHCCHDO.', '..OODDDOO..', '....OOO....',
  ]),
  item('acorn-frame', '도토리 액자', 40, '손바닥만 한 숲을 벽에 걸어요.', 'wall', [
    '.....O.....', '....O.O....', '..OOOOOOO..', '..OHCCCDO..',
    '..OCSODHO..', '..OCGAAHO..', '..OHHADHO..', '..OHBBBDO..', '..OOOOOOO..',
  ]),
  item('umbrella-stand', '새싹 우산꽂이', 40, '비가 그치면 우산도 한숨 쉬어요.', 'nook', [
    '...OO...O..', '..O..O.O.O.', '.....O.O...', '....T..A...',
    '....T..A...', '...TS.HA...', '..OOOOOOO..', '..OCHHAAO..',
    '..OCBSSAO..', '..OHBBSAO..', '...ODDDO...', '...OOOOO...',
  ]),
  item('star-garland', '별 가랜드', 44, '창문에 작은 황금별 세 개를 걸어요.', 'rail', [
    'O...............O', '.DO...........OD.', '...DDO.....ODD...', '..H...DOOOD...H..',
    '.HCH....H....HCH.', '..A....HCH....A..', '........A........',
  ]),
  item('reading-lamp', '독서 스탠드', 48, '책장을 넘길 만큼만 포근하게 밝혀요.', 'corner', [
    '....OOO....', '...OCHHO...', '...OCHAO...', '..OCHHAAO..',
    '.OCHHAAAOO.', '.OOOOOOOOO.', '.....A.....', '.....D.....',
    '.....D.....', '....ODO....', '...OHAAO...', '..OOOOOOO..',
  ]),
  item('teal-curtain', '물결 커튼', 52, '청록색 리본으로 가볍게 묶었어요.', 'rail', [
    'OOOOOOOOOOOOOO...', '.OCBBSBSTO.......', '.OHBBSSTO........', '.OBCBSTO.........',
    '..OBBSTO.........', '...OBTO..........', '...OHAO..........', '..OBSTO..........',
    '..OBCSTO.........', '.OOBOSOO.........',
  ]),
  item('pocket-bookshelf', '주머니 책장', 60, '자주 꺼내 읽는 책을 골라 꽂아요.', 'nook', [
    '.OOOOOOOOO.', 'OHHHHHAAADO', '.OCH.OT.AO.', '.OHAPOSHAO.',
    '.ODDPOTAAO.', '.OAAAAAADO.', '.OOOOOOOOO.', '.OS.HHOOAO.',
    '.OBAPHSOAO.', '.OTDPHTODO.', 'OHHHHAAAADO', '.OO.....OO.',
  ]),

  item('sun-mobile', '햇살 모빌', 32, '해와 이슬 한 방울이 나란히 흔들려요.', 'rail', [
    '.......O.......', '......AHA......', '....OOO.OOO....', '...H.......O...',
    '..HCH......A...', '.HCCAH.....B...', '..HAA.....BCT..', '...A.......T...',
  ]),
  item('mini-cactus', '미니 선인장', 28, '크림빛 찻잔에 작은 선인장이 자라요.', 'sill', [
    '....GT...', '..G.GST..', '.ST.ST.G.', '..TTSTST.', '....TT...',
    '..OCCCHOO', '..OCHHA.O', '...ODDO..',
  ]),
  item('star-chart', '별 지도 액자', 48, '청록빛 종이에 별자리를 이어 그렸어요.', 'wall', [
    '....AO.....', '...O..D....', '.OOOOOOOOO.', '.OHCCCCDAO.',
    '.OCCTTBTDO.', '.OATBHSTDO.', '.OATTTCTDO.', '.OHHHAAADO.', '.OOOOOOOOO.',
  ]),
  item('little-hearth', '작은 난로', 56, '유리창 안에서 호박빛 불씨가 반짝여요.', 'nook', [
    '......OHO..', '......OAO..', '......ODO..', '..OOOOOOO..',
    '.OCHHHHAOO.', '.OHTTTTAOO.', '.OHTTHTAOO.', '.OHTCHHAOO.',
    '.OHCCAAADO.', '.ODDDDDDDO.', '..OOOOOOO..', '..OO...OO..',
  ]),
  item('laundry-basket', '빨랫바구니', 24, '햇볕 냄새가 밴 수건을 포개 두었어요.', 'corner', [
    '....OOO....', '...O...O...', '...O.CCHH..', '..CBCHHHA..',
    '.OCCBBSHOO.', 'OHHHHHAAADO', '.OCHAHADAO.', '.OAHADAADO.',
    '..OHADAOO..', '..OODDDOO..', '...OOOOO...',
  ]),
  item('knit-rug', '둥근 니트 러그', 40, '살구색 실을 둥글게 돌려 짠 러그예요.', 'mat', [
    '....OOOOOOO....', '..OOCCHHHAAOO..', '.OCHPHAAPHAADO.', 'OCHPPHCCCHPPADO',
    '.OHPHAAPPHPPDO.', '..OOAADADADOO..', '....OOOOOOO....',
  ]),
]);

const byId = new Map(ITEMS.map(i => [i.id, i]));

// Horizontal runs are precomputed once, not rebuilt on each animation frame.
export const SPRITES = Object.freeze(Object.fromEntries(ITEMS.map(({ id, glyph }) => {
  const runs = [];
  const paths = Object.create(null);
  glyph.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      const ink = row[x];
      const start = x++;
      while (x < row.length && row[x] === ink) x++;
      if (!SHOP_PALETTE[ink]) continue;
      const n = x - start;
      runs.push({ x: start, y, n, ink });
      paths[ink] = (paths[ink] || '') + `M${start} ${y}h${n}v1h-${n}z`;
    }
  });
  return [id, { w: Math.max(...glyph.map(r => r.length)), h: glyph.length, runs, paths }];
})));

const GROUND_SLOTS = new Set(['nook', 'corner', 'mat']);
const roomPlacements = new Map(ITEMS.map(({ id, slot }) => {
  const box = SLOTS[slot];
  const { w, h, runs } = SPRITES[id];
  // Hang the same curtain glyph from the inside of both panes. It has 17
  // cells, but only 14 opaque columns, so the lit glass stays open at center.
  const curtain = id === 'teal-curtain';
  const x = curtain ? 52 : box.x + 2 * Math.floor((box.w - 2 * w) / 4);
  const y = curtain ? 18 : slot === 'rail' ? box.y : box.y + box.h - 2 * h;
  let shadow = null;
  if (GROUND_SLOTS.has(slot)) {
    const feet = runs.filter((run) => run.y === h - 1);
    const left = x + 2 * Math.min(...feet.map(({ x }) => x));
    const right = x + 2 * Math.max(...feet.map(({ x, n }) => x + n));
    shadow = Object.freeze({ x: left - 1, y: y + 2 * h - 1, w: right - left + 4 });
  }
  return [id, Object.freeze({ x, y, shadow, ...(curtain && { mirrorAxis: 96 }) })];
}));

export function roomItemPlacement(id) {
  return roomPlacements.get(id);
}

export function drawPlacedItems(ctx, placed) {
  if (!placed) return;
  const previousInk = ctx.fillStyle;
  for (const slot of Object.keys(SLOTS)) {
    const current = byId.get(placed[slot]);
    if (!current || current.slot !== slot) continue;
    const { x, y, shadow, mirrorAxis } = roomItemPlacement(current.id);
    if (shadow) {
      // Match the pet's walnut shadow family, but keep the 2px contact shadow lighter.
      ctx.fillStyle = '#704d3928';
      ctx.fillRect(shadow.x, shadow.y, shadow.w, 1);
      ctx.fillStyle = '#704d391a';
      ctx.fillRect(shadow.x + 1, shadow.y + 1, shadow.w - 2, 1);
    }
    for (const run of SPRITES[current.id].runs) {
      const left = x + run.x * 2;
      const top = y + run.y * 2;
      const span = run.n * 2;
      ctx.fillStyle = SHOP_PALETTE[run.ink];
      ctx.fillRect(left, top, span, 2);
      if (mirrorAxis !== undefined) ctx.fillRect(2 * mirrorAxis - left - span, top, span, 2);
    }
  }
  ctx.fillStyle = previousInk;
}
