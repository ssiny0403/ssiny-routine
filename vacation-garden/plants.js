/* 식물 그래픽(SVG)과 정원 아이템 정의 */

// 식물이 완성되는 인증 일수 (기간이 이보다 짧으면 기간 전체)
const GROWTH_DAYS = 40;
const growthGoal = total => Math.min(GROWTH_DAYS, Math.max(1, total));

const STAGE_NAMES = ['씨앗', '새싹', '떡잎', '줄기', '잎이 무성', '꽃봉오리', '활짝 핌', '풍성한 완성'];
// 전체 인증일수 대비 단계 도달 비율
const STAGE_FRACS = [0, 0.03, 0.12, 0.25, 0.4, 0.6, 0.8, 1.0];

const PLANTS = {
  sunflower: { name: '해바라기', desc: '키가 쑥쑥 자라는 노란 꽃' },
  tomato: { name: '토마토', desc: '빨갛게 익는 방울토마토' },
  strawberry: { name: '딸기', desc: '새콤달콤 딸기가 주렁주렁' },
  cherry: { name: '벚꽃', desc: '분홍빛 꽃이 가득 피는 나무' },
};

const ITEMS = [
  { id: 'cloud', emoji: '☁️', name: '구름', frac: 0.05, x: 14, y: 6, size: 34 },
  { id: 'butterfly', emoji: '🦋', name: '나비', frac: 0.1, x: 72, y: 30, size: 28 },
  { id: 'mushroom', emoji: '🍄', name: '버섯', frac: 0.15, x: 12, y: 76, size: 28 },
  { id: 'bee', emoji: '🐝', name: '꿀벌', frac: 0.22, x: 24, y: 34, size: 26 },
  { id: 'ladybug', emoji: '🐞', name: '무당벌레', frac: 0.3, x: 80, y: 76, size: 24 },
  { id: 'sun', emoji: '☀️', name: '해님', frac: 0.36, x: 82, y: 4, size: 38 },
  { id: 'rainbow', emoji: '🌈', name: '무지개', frac: 0.43, x: 40, y: 3, size: 46 },
  { id: 'house', emoji: '🏡', name: '작은 집', frac: 0.5, x: 3, y: 52, size: 40 },
  { id: 'snail', emoji: '🐌', name: '달팽이', frac: 0.58, x: 62, y: 82, size: 24 },
  { id: 'bird', emoji: '🐦', name: '아기 새', frac: 0.66, x: 86, y: 48, size: 28 },
  { id: 'fountain', emoji: '⛲', name: '분수', frac: 0.74, x: 86, y: 70, size: 38 },
  { id: 'star', emoji: '⭐', name: '반짝 별', frac: 0.82, x: 6, y: 28, size: 26 },
  { id: 'tree', emoji: '🌳', name: '큰 나무', frac: 0.9, x: 0, y: 62, size: 46 },
  { id: 'trophy', emoji: '🏆', name: '트로피', frac: 1.0, x: 46, y: 84, size: 34 },
];

function stageThresholds(total) {
  total = growthGoal(total);
  return STAGE_FRACS.map((f, i) => (i === 0 ? 0 : Math.max(i, Math.ceil(total * f))));
}
function stageFor(count, total) {
  const th = stageThresholds(total);
  let s = 0;
  for (let i = 0; i < th.length; i++) if (count >= th[i]) s = i;
  return s;
}
function itemUnlockCount(item, total) {
  total = growthGoal(total);
  return Math.max(1, Math.ceil(total * item.frac));
}

function leaf(x, y, dir, size, color) {
  const rx = size, ry = size * 0.5;
  const cx = x + dir * size * 0.9;
  return `<ellipse cx="${cx}" cy="${y}" rx="${rx}" ry="${ry}" fill="${color}" transform="rotate(${dir * -28} ${x} ${y})"/>` +
    `<path d="M${x} ${y} L${cx + dir * size * 0.6} ${y - dir * 0}" stroke="#3b8a37" stroke-width="1" opacity=".35" transform="rotate(${dir * -28} ${x} ${y})"/>`;
}

function flowerStar(cx, cy, r, color) {
  let s = '';
  for (let i = 0; i < 5; i++) {
    const a = (i * 72 - 90) * Math.PI / 180;
    s += `<circle cx="${(cx + Math.cos(a) * r).toFixed(1)}" cy="${(cy + Math.sin(a) * r).toFixed(1)}" r="${(r * 0.75).toFixed(1)}" fill="${color}"/>`;
  }
  return s + `<circle cx="${cx}" cy="${cy}" r="${(r * 0.45).toFixed(1)}" fill="#f6d34a"/>`;
}

function sparkle(x, y, s) {
  return `<path d="M${x} ${y - s} L${x + s * 0.28} ${y - s * 0.28} L${x + s} ${y} L${x + s * 0.28} ${y + s * 0.28} L${x} ${y + s} L${x - s * 0.28} ${y + s * 0.28} L${x - s} ${y} L${x - s * 0.28} ${y - s * 0.28} Z" fill="#ffd54a"/>`;
}

function topSunflower(cx, cy, stage) {
  if (stage <= 4) return `<circle cx="${cx}" cy="${cy}" r="${stage === 4 ? 6 : 3}" fill="#6dbb5b"/>`;
  if (stage === 5) {
    return `<circle cx="${cx}" cy="${cy}" r="12" fill="#5aa84c"/>` +
      [-8, 0, 8].map(dx => `<path d="M${cx + dx} ${cy - 10} l0 -7" stroke="#f6c823" stroke-width="4" stroke-linecap="round"/>`).join('');
  }
  const k = stage === 6 ? 0.85 : 1.15;
  let petals = '';
  for (let i = 0; i < 14; i++) {
    const a = i * (360 / 14);
    petals += `<ellipse cx="${cx}" cy="${cy - 22 * k}" rx="${6 * k}" ry="${13 * k}" fill="${i % 2 ? '#f7c51f' : '#fbd53b'}" transform="rotate(${a} ${cx} ${cy})"/>`;
  }
  let out = petals + `<circle cx="${cx}" cy="${cy}" r="${13 * k}" fill="#7a4a1d"/><circle cx="${cx}" cy="${cy}" r="${8 * k}" fill="#5a3412"/>`;
  if (stage === 7) out += sparkle(cx - 42, cy - 22, 7) + sparkle(cx + 44, cy - 10, 5) + sparkle(cx + 30, cy - 44, 6);
  return out;
}

function topTomato(cx, cy, stage, baseY) {
  const stem = (x, y) => `<path d="M${cx} ${y - 8} Q${(cx + x) / 2} ${y - 20} ${x} ${y - 8}" stroke="#4a9d3f" stroke-width="2.5" fill="none"/>`;
  if (stage <= 4) return `<circle cx="${cx}" cy="${cy}" r="${stage === 4 ? 6 : 3}" fill="#6dbb5b"/>`;
  const spots = [[cx - 30, cy + 40], [cx + 30, cy + 54], [cx - 24, cy + 76], [cx + 26, cy + 88]];
  let out = `<circle cx="${cx}" cy="${cy}" r="6" fill="#6dbb5b"/>`;
  if (stage === 5) {
    out += flowerStar(cx, cy - 4, 6, '#fff3a6') + flowerStar(cx - 30, cy + 44, 5, '#fff3a6') + flowerStar(cx + 30, cy + 58, 5, '#fff3a6');
    return out;
  }
  const n = stage === 6 ? 2 : 4;
  for (let i = 0; i < n; i++) {
    const [x, y] = spots[i];
    const col = stage === 6 ? (i === 0 ? '#e8b64a' : '#8bc34a') : (i < 3 ? '#e53935' : '#f1822e');
    out += `<path d="M${cx} ${y - 14} Q${(cx + x) / 2} ${y - 22} ${x} ${y - 10}" stroke="#4a9d3f" stroke-width="2.5" fill="none"/>` +
      `<circle cx="${x}" cy="${y}" r="10" fill="${col}"/><circle cx="${x - 3}" cy="${y - 3}" r="2.5" fill="#fff" opacity=".6"/>` +
      `<path d="M${x - 5} ${y - 9} l5 3 l5 -3" stroke="#3b8a37" stroke-width="2.5" fill="none" stroke-linecap="round"/>`;
  }
  if (stage === 7) out += sparkle(cx + 44, cy + 10, 6) + sparkle(cx - 46, cy + 20, 5);
  return out;
}

function topStrawberry(cx, cy, stage) {
  if (stage <= 4) return `<circle cx="${cx}" cy="${cy}" r="${stage === 4 ? 6 : 3}" fill="#6dbb5b"/>`;
  const spots = [[cx - 26, cy + 38], [cx + 28, cy + 50], [cx - 22, cy + 72], [cx + 24, cy + 84]];
  let out = `<circle cx="${cx}" cy="${cy}" r="6" fill="#6dbb5b"/>`;
  if (stage === 5) {
    return out + flowerStar(cx, cy - 4, 6, '#ffffff') + flowerStar(cx - 26, cy + 40, 5, '#ffffff') + flowerStar(cx + 28, cy + 52, 5, '#ffffff');
  }
  const n = stage === 6 ? 2 : 4;
  for (let i = 0; i < n; i++) {
    const [x, y] = spots[i];
    const col = stage === 6 ? (i === 0 ? '#f48fb1' : '#9ccc65') : '#e5304a';
    out += `<path d="M${cx} ${y - 14} Q${(cx + x) / 2} ${y - 22} ${x} ${y - 12}" stroke="#4a9d3f" stroke-width="2.5" fill="none"/>` +
      `<path d="M${x} ${y + 12} C${x - 14} ${y + 2} ${x - 12} ${y - 10} ${x} ${y - 10} C${x + 12} ${y - 10} ${x + 14} ${y + 2} ${x} ${y + 12} Z" fill="${col}"/>` +
      `<path d="M${x - 6} ${y - 10} l6 -4 l6 4 l-6 2 z" fill="#3b8a37"/>` +
      [[-4, -2], [3, -3], [0, 3], [-5, 5], [5, 4]].map(([dx, dy]) => `<circle cx="${x + dx}" cy="${y + dy}" r="1" fill="#ffe082"/>`).join('');
  }
  if (stage === 7) out += sparkle(cx + 44, cy + 14, 6) + sparkle(cx - 46, cy + 24, 5);
  return out;
}

function topCherry(cx, cy, stage) {
  if (stage <= 4) return `<circle cx="${cx}" cy="${cy}" r="${stage === 4 ? 6 : 3}" fill="#6dbb5b"/>`;
  const blossom = (x, y, r, c) => flowerStar(x, y, r, c);
  if (stage === 5) {
    return [[0, 0], [-18, 20], [18, 28], [-12, 50]].map(([dx, dy]) => `<circle cx="${cx + dx}" cy="${cy + dy}" r="6" fill="#f8bbd0"/>`).join('');
  }
  const k = stage === 6 ? 1 : 1.35;
  let out = '';
  const pts = [[0, -6], [-26, 8], [26, 10], [-14, 26], [16, 30], [-36, 30], [36, 32], [0, 14], [-24, 48], [24, 50]];
  const n = stage === 6 ? 6 : pts.length;
  for (let i = 0; i < n; i++) {
    const [dx, dy] = pts[i];
    out += `<circle cx="${cx + dx * k}" cy="${cy + dy * k}" r="${15 * (stage === 6 ? 0.85 : 1)}" fill="${i % 2 ? '#f8bbd0' : '#f48fb1'}" opacity=".95"/>`;
  }
  if (stage === 7) {
    out += [[cx - 60, cy + 60], [cx + 58, cy + 74], [cx - 40, cy + 100]].map(([x, y]) => blossom(x, y, 4, '#f8bbd0')).join('');
    out += sparkle(cx + 54, cy - 6, 6) + sparkle(cx - 54, cy + 4, 5);
  }
  return out;
}

function drawPlant(type, stage) {
  const baseY = 206;
  const heights = [0, 12, 28, 62, 92, 116, 134, 146];
  const h = heights[stage];
  const topY = baseY - h;
  const cx = 100;
  let s = `<svg viewBox="0 -14 200 244" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${PLANTS[type].name} ${STAGE_NAMES[stage]}">`;
  // 흙
  s += `<ellipse cx="100" cy="214" rx="58" ry="13" fill="#8a5a2c"/><ellipse cx="100" cy="211" rx="52" ry="10" fill="#a06b38"/>`;
  if (stage === 0) {
    s += `<ellipse cx="100" cy="206" rx="7" ry="4.5" fill="#5b3a1a"/><ellipse cx="98" cy="204.5" rx="2.5" ry="1.4" fill="#8d6636"/>`;
    return s + '</svg>';
  }
  const stemW = stage < 3 ? 3.5 : stage < 5 ? 5 : 6.5;
  const sway = stage >= 3 ? 6 : 2;
  // 줄기
  if (type === 'cherry' && stage >= 4) {
    s += `<path d="M${cx} ${baseY} C${cx - 2} ${baseY - h * 0.4} ${cx + 4} ${baseY - h * 0.7} ${cx} ${topY}" stroke="#7b4f2a" stroke-width="${stemW + 3}" fill="none" stroke-linecap="round"/>`;
    s += `<path d="M${cx} ${baseY - h * 0.45} q-22 -14 -30 -34 M${cx} ${baseY - h * 0.6} q24 -10 34 -30" stroke="#7b4f2a" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  } else {
    s += `<path d="M${cx} ${baseY} C${cx - sway} ${baseY - h * 0.35} ${cx + sway} ${baseY - h * 0.7} ${cx} ${topY}" stroke="#4a9d3f" stroke-width="${stemW}" fill="none" stroke-linecap="round"/>`;
  }
  // 잎
  const lg = '#5cb85c', lg2 = '#7ccd6a';
  if (stage === 1) {
    s += `<ellipse cx="${cx - 9}" cy="${topY + 3}" rx="9" ry="5.5" fill="${lg2}" transform="rotate(-25 ${cx - 9} ${topY + 3})"/>` +
      `<ellipse cx="${cx + 9}" cy="${topY + 3}" rx="9" ry="5.5" fill="${lg2}" transform="rotate(25 ${cx + 9} ${topY + 3})"/>`;
  } else if (stage === 2) {
    s += leaf(cx, topY + 4, -1, 14, lg2) + leaf(cx, topY + 4, 1, 14, lg2) + `<circle cx="${cx}" cy="${topY}" r="3.5" fill="#8fd47a"/>`;
  } else {
    const rows = stage === 3 ? 2 : stage <= 5 ? 3 : 4;
    for (let i = 0; i < rows; i++) {
      const y = baseY - 22 - i * (h - 36) / Math.max(1, rows - 1) * 0.92;
      const size = 17 + (i === 0 ? 4 : 0) - i * 1.5 + (stage >= 6 ? 3 : 0);
      s += leaf(cx, y, -1, size, i % 2 ? lg : lg2) + leaf(cx, y - 9, 1, size, i % 2 ? lg2 : lg);
    }
  }
  // 꼭대기
  if (stage >= 3) {
    if (type === 'sunflower') s += topSunflower(cx, topY, stage);
    else if (type === 'tomato') s += topTomato(cx, topY, stage, baseY);
    else if (type === 'strawberry') s += topStrawberry(cx, topY, stage);
    else s += topCherry(cx, topY, stage);
  }
  return s + '</svg>';
}
