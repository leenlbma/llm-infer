// Draw the eleven chapter diagrams from one visual system.
// Titles and descriptions come from the UTF-8 articles, so the figure, its alt
// text and the offline reading key never drift apart. Run: node chapters/diagrams/draw.cjs
'use strict';
const fs = require('node:fs'), path = require('node:path');
const here = __dirname, W = 720;
const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

/* ---------- Palette (light, then dark) ----------
   amber = compute / Prefill, blue = memory / Decode, teal = done / accepted,
   plum = draft or another request, red = rejected / overflow, neutral = plain step. */
const STYLE = `
text{font-family:"PingFang SC","Noto Sans SC","Microsoft YaHei",system-ui,sans-serif;fill:#0f1b27}
.mono{font-family:"JetBrains Mono",ui-monospace,SFMono-Regular,Menlo,monospace}
.paper{fill:#ffffff}.lane{fill:#f6f8fb;stroke:#e4e8ee}.t2{fill:#44566a}.t3{fill:#7a8999}
.badge{fill:#fdede4}.badge-t{fill:#b8400f}
.line{fill:none;stroke:#9aa7b5;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.line.dash{stroke-dasharray:4 4}.l-amber{stroke:#e0561c}.l-blue{stroke:#2370c4}.l-teal{stroke:#148157}.l-red{stroke:#c0352b}.line.thick{stroke-width:3}
.m-n{fill:#9aa7b5}.m-amber{fill:#e0561c}.m-blue{fill:#2370c4}.m-teal{fill:#148157}.m-red{fill:#c0352b}
.neutral{fill:#f3f5f8;stroke:#cfd6df}.amber{fill:#fdede4;stroke:#ec8a5c}.blue{fill:#e5f0fb;stroke:#6b9ddb}
.teal{fill:#e1f4ea;stroke:#4fae86}.plum{fill:#f1ebfb;stroke:#9f84d6}.red{fill:#fcebea;stroke:#e07a72}
.solid-amber{fill:#e0561c}.solid-blue{fill:#2370c4}.solid-teal{fill:#148157}.solid-plum{fill:#7c5cc4}.solid-ink{fill:#0f1b27}
.empty{fill:#ffffff;stroke:#cfd6df;stroke-dasharray:3 3}.hatch{fill:url(#hatch)}
.on-solid{fill:#ffffff}.k-amber{fill:#b8400f}.k-blue{fill:#1a5ba3}.k-teal{fill:#0f6b48}.k-plum{fill:#5b3fa6}.k-red{fill:#a8291f}
.node{filter:url(#lift)}.hatch-line{stroke:#d5dbe3;stroke-width:1.2}
@media screen and (prefers-color-scheme:dark){
text{fill:#e3eaf2}.paper{fill:#111d2a}.lane{fill:#0e1823;stroke:#1d2d3e}.t2{fill:#a9b9c9}.t3{fill:#74889c}
.badge{fill:#34200f}.badge-t{fill:#ffa463}.line{stroke:#5d7187}.l-amber{stroke:#ff8a3d}.l-blue{stroke:#5ea8ee}.l-teal{stroke:#4cc38a}.l-red{stroke:#ff8a80}
.m-n{fill:#5d7187}.m-amber{fill:#ff8a3d}.m-blue{fill:#5ea8ee}.m-teal{fill:#4cc38a}.m-red{fill:#ff8a80}
.neutral{fill:#172636;stroke:#2b4057}.amber{fill:#34200f;stroke:#c86a32}.blue{fill:#12304d;stroke:#4a88c9}
.teal{fill:#10301f;stroke:#3f9f73}.plum{fill:#261e3d;stroke:#8f78cf}.red{fill:#3a1917;stroke:#d0665d}
.solid-amber{fill:#ff8a3d}.solid-blue{fill:#5ea8ee}.solid-teal{fill:#4cc38a}.solid-plum{fill:#a58ae6}.solid-ink{fill:#e3eaf2}
.empty{fill:#111d2a;stroke:#2b4057}.on-solid{fill:#0b131c}.k-amber{fill:#ffa463}.k-blue{fill:#93c5f5}.k-teal{fill:#6fd6a5}.k-plum{fill:#c2adf2}.k-red{fill:#ff9d94}
.node{filter:none}.hatch-line{stroke:#2b4057}
}`;
const DEFS = `<defs>
${['n', 'amber', 'blue', 'teal', 'red'].map(k => `<marker id="ar-${k}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1 1.2 9 5 1 8.8 3 5z" class="m-${k}"/></marker>`).join('\n')}
<filter id="lift" x="-8%" y="-20%" width="116%" height="150%"><feDropShadow dx="0" dy="1.5" stdDeviation="2" flood-color="#0f1b27" flood-opacity=".08"/></filter>
<pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="7" class="hatch-line"/></pattern>
</defs>`;

/* ---------- Primitives ---------- */
const width = (s, fs) => [...String(s)].reduce((w, c) => w + (/[⺀-￿]/.test(c) ? fs : /[A-Z0-9]/.test(c) ? fs * .62 : fs * .54), 0);
function T(x, y, s, o = {}) {
  const a = [`x="${x}"`, `y="${y}"`, `font-size="${o.size || 15}"`];
  if (o.anchor) a.push(`text-anchor="${o.anchor}"`);
  if (o.weight) a.push(`font-weight="${o.weight}"`);
  const cls = [o.cls, o.mono && 'mono'].filter(Boolean).join(' ');
  if (cls) a.push(`class="${cls}"`);
  if (o.ls) a.push(`letter-spacing="${o.ls}"`);
  return `<text ${a.join(' ')}>${esc(s)}</text>`;
}
const R = (x, y, w, h, cls, r = 12, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" class="${cls}"${extra}/>`;
// A labelled box. kind: neutral|amber|blue|teal|plum|red|empty|solid-*
function node(x, y, w, h, kind, title, sub, o = {}) {
  const solid = kind.startsWith('solid'), out = [R(x, y, w, h, kind + (kind === 'empty' ? '' : ' node'), o.r ?? 12)];
  const cx = o.left ? x + 16 : x + w / 2, anchor = o.left ? 'start' : 'middle', tcls = solid ? 'on-solid' : (o.tint || '');
  const ts = o.size || 15.5, ss = o.subSize || 12.5;
  if (sub) {
    out.push(T(cx, y + h / 2 - 3, title, {size: ts, weight: 700, anchor, cls: tcls}));
    out.push(T(cx, y + h / 2 + ss + 3, sub, {size: ss, anchor, cls: solid ? 'on-solid' : 't2', mono: o.monoSub}));
  } else out.push(T(cx, y + h / 2 + ts * .36, title, {size: ts, weight: 700, anchor, cls: tcls, mono: o.mono}));
  return out.join('\n');
}
// Polyline arrow with rounded corners. pts: [[x,y],...]
function arrow(pts, kind = 'n', o = {}) {
  const r = o.radius ?? 10;
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x, y] = pts[i];
    if (i < pts.length - 1 && r) {
      const [px, py] = pts[i - 1], [nx, ny] = pts[i + 1];
      const l1 = Math.hypot(x - px, y - py), l2 = Math.hypot(nx - x, ny - y), k = Math.min(r, l1 / 2, l2 / 2);
      d += ` L${(x - (x - px) / l1 * k).toFixed(1)} ${(y - (y - py) / l1 * k).toFixed(1)} Q${x} ${y} ${(x + (nx - x) / l2 * k).toFixed(1)} ${(y + (ny - y) / l2 * k).toFixed(1)}`;
    } else d += ` L${x} ${y}`;
  }
  const cls = ['line', kind === 'n' ? '' : 'l-' + kind, o.dash && 'dash', o.thick && 'thick'].filter(Boolean).join(' ');
  return `<path d="${d}" class="${cls}"${o.head === false ? '' : ` marker-end="url(#ar-${kind})"`}${o.both ? ` marker-start="url(#ar-${kind})"` : ''}/>`;
}
const curve = (x1, y1, x2, y2, kind = 'n', o = {}) => {
  const mx = (x1 + x2) / 2;
  return `<path d="M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}" class="line ${kind === 'n' ? '' : 'l-' + kind}${o.dash ? ' dash' : ''}" marker-end="url(#ar-${kind})"/>`;
};
function badge(x, y, label) {
  const w = Math.max(30, width(label, 12) + 16);
  return R(x, y - 15, w, 22, 'badge', 11) + T(x + w / 2, y, label, {size: 12, weight: 700, anchor: 'middle', cls: 'badge-t', mono: true});
}
// Section heading: badge + title + optional right-aligned note.
function heading(y, label, title, note) {
  const w = Math.max(30, width(label, 12) + 16);
  return [badge(24, y, label), T(24 + w + 10, y, title, {size: 17, weight: 800}), note ? T(W - 24, y, note, {size: 12.5, anchor: 'end', cls: 't3'}) : ''].join('\n');
}
const chip = (x, y, s, kind, o = {}) => {
  const w = o.w || 34, h = o.h || 34;
  return R(x, y, w, h, kind + (kind === 'empty' || kind === 'hatch' ? '' : ' node'), o.r ?? 8) +
    (s ? T(x + w / 2, y + h / 2 + 5, s, {size: o.size || 14, weight: 700, anchor: 'middle', cls: kind.startsWith('solid') ? 'on-solid' : (o.tint || ''), mono: o.mono ?? true}) : '');
};
// Horizontal measurement bracket with centred label.
function bracket(x1, x2, y, label, kind = 'n', cls = '', anchor = 'middle') {
  const x = anchor === 'end' ? x2 : anchor === 'start' ? x1 : (x1 + x2) / 2;
  return `<path d="M${x1} ${y - 6} V${y} H${x2} V${y - 6}" class="line ${kind === 'n' ? '' : 'l-' + kind}"/>` +
    T(x, y + 20, label, {size: 14, weight: 700, anchor, cls});
}

function svg(name, h, body) {
  const raw = fs.readFileSync(path.join(here, '../text', name + '.txt'), 'utf8');
  const block = raw.split(/\n\s*\n/).find(s => s.startsWith('架构图｜'));
  const [first, desc] = block.split('\n'), title = first.slice(4);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${h}" width="${W}" height="${h}" role="img" aria-labelledby="title description" lang="zh-CN" xml:lang="zh-CN">
<title id="title">${esc(title)}</title>
<desc id="description">${esc(desc)}</desc>
${DEFS}
<style>${STYLE}
</style>
<rect width="${W}" height="${h}" rx="16" class="paper"/>
${body.flat(Infinity).filter(Boolean).join('\n')}
</svg>
`;
}

/* ---------- 01 · latency ---------- */
function fig01() {
  const x0 = 40, ms = v => x0 + v * 1.6; // 0–400 ms across 640 px
  const out = [heading(40, '01', '一条请求的时间账', '客户端到达时刻 · ms')];
  // Phase bands
  out.push(R(ms(0), 74, ms(300) - ms(0), 56, 'lane', 12));
  out.push(node(ms(0) + 8, 82, 80, 40, 'neutral', '入队', null, {size: 14}));
  out.push(node(ms(0) + 96, 82, 316, 40, 'amber', '处理输入 · Prefill', null, {size: 14.5, tint: 'k-amber'}));
  out.push(node(ms(0) + 420, 82, 52, 40, 'neutral', '回传', null, {size: 14}));
  out.push(node(ms(300) + 6, 82, ms(350) - ms(300) - 12, 40, 'blue', 'Decode', null, {size: 13.5, tint: 'k-blue'}));
  out.push(node(ms(350) + 6, 82, ms(400) - ms(350) - 12, 40, 'blue', 'Decode', null, {size: 13.5, tint: 'k-blue'}));
  // Axis and token markers
  out.push(`<path d="M${ms(0)} 168 H${ms(400) + 8}" class="line"/>`);
  for (const [v, label, kind] of [[0, '发送', 'neutral'], [300, '首个', 'solid-amber'], [350, '第二个', 'solid-blue'], [400, '第三个', 'solid-blue']]) {
    out.push(`<path d="M${ms(v)} 140 V168" class="line dash"/>`);
    out.push(`<circle cx="${ms(v)}" cy="168" r="7" class="${kind === 'neutral' ? 'neutral' : kind}"/>`);
    out.push(T(ms(v), 198, String(v), {size: 14, weight: 700, anchor: v === 0 ? 'start' : 'middle', mono: true}));
    out.push(T(ms(v), 218, label, {size: 13, anchor: v === 0 ? 'start' : 'middle', cls: 't2'}));
  }
  out.push(bracket(ms(0), ms(300), 250, 'TTFT = 300 ms', 'amber', 'k-amber'));
  out.push(bracket(ms(300), ms(400), 250, 'TPOT = (400 − 300) ÷ 2 = 50 ms', 'blue', 'k-blue', 'end'));
  return svg('01-latency', 300, out);
}

/* ---------- 02 · KV cache ---------- */
function fig02() {
  const out = [badge(24, 40, '01'), T(64, 40, '每条请求一张块表', {size: 17, weight: 800}),
    badge(410, 40, '02'), T(450, 40, '显存中的物理块', {size: 17, weight: 800})];
  // Block tables
  const rows = [['请求 A', '逻辑块 0', 3, 'teal', 'k-teal'], ['请求 A', '逻辑块 1', 1, 'teal', 'k-teal'], ['请求 B', '逻辑块 0', 2, 'plum', 'k-plum']];
  out.push(R(24, 66, 300, 196, 'lane', 14));
  out.push(T(44, 94, '块表', {size: 13, cls: 't3', weight: 700}));
  const physY = i => 70 + i * 50;
  rows.forEach(([req, logic, phys, kind, tint], i) => {
    const y = 108 + i * 50;
    out.push(T(44, y + 24, req, {size: 14, weight: 700, cls: tint}));
    out.push(node(112, y, 192, 38, kind, logic + '  →  块 ' + phys, null, {size: 14.5, tint}));
    out.push(curve(304, y + 19, 452, physY(phys) + 20, 'n'));
  });
  // Physical blocks
  const phys = [[0, 'empty', '空闲 · 可分给继续增长的请求', 't3'], [1, 'teal', 'A · 逻辑块 1', 'k-teal'], [2, 'plum', 'B · 逻辑块 0', 'k-plum'], [3, 'teal', 'A · 逻辑块 0', 'k-teal']];
  for (const [i, kind, label, tint] of phys) {
    const y = physY(i);
    out.push(node(456, y, 240, 40, kind, label, null, {size: 14, tint, left: true}).replace(/x="472"/, 'x="524"'));
    out.push(T(472, y + 25, '块 ' + i, {size: 13, weight: 700, cls: 't3', mono: true}));
  }
  // Shared weights
  out.push(R(24, 286, 672, 46, 'neutral node', 12));
  out.push(T(44, 315, '模型权重', {size: 14.5, weight: 700}));
  out.push(T(124, 315, '由这些请求共用；注意力按各自的块表读取历史 K、V', {size: 13.5, cls: 't2'}));
  return svg('02-kv-cache', 352, out);
}

/* ---------- 03 · attention ---------- */
function fig03() {
  const out = [heading(40, '01', '整表路径', '分数表与概率表各往返一次显存')];
  const y1 = 66;
  out.push(node(24, y1, 92, 46, 'neutral', 'Q · Kᵀ'));
  out.push(arrow([[116, y1 + 23], [140, y1 + 23]]));
  out.push(node(140, y1, 148, 46, 'amber', '分数表 N×N', null, {tint: 'k-amber'}));
  out.push(arrow([[288, y1 + 23], [312, y1 + 23]]));
  out.push(node(312, y1, 112, 46, 'neutral', 'Softmax'));
  out.push(arrow([[424, y1 + 23], [448, y1 + 23]]));
  out.push(node(448, y1, 148, 46, 'amber', '概率表 N×N', null, {tint: 'k-amber'}));
  out.push(arrow([[596, y1 + 23], [620, y1 + 23]]));
  out.push(node(620, y1, 76, 46, 'neutral', '× V'));
  // Round trips into HBM
  const hbmY = 156;
  for (const [xa, xb, n] of [[214, 368, '①'], [522, 658, '②']]) {
    out.push(arrow([[xa, y1 + 46], [xa, hbmY]], 'red', {dash: true}));
    out.push(arrow([[xa + 18, hbmY], [xa + 18, y1 + 46]], 'red', {dash: true}));
    out.push(T(xa + 30, 138, '写入 / 读回 ' + n, {size: 12, cls: 'k-red'}));
  }
  out.push(R(24, hbmY, 672, 44, 'blue node', 12));
  out.push(T(44, hbmY + 28, 'HBM 显存', {size: 15, weight: 800, cls: 'k-blue'}));
  out.push(T(W - 44, hbmY + 28, 'Q、K、V 与 KV Cache 常驻', {size: 13, anchor: 'end', cls: 't2'}));
  // Tiled path
  out.push(heading(240, '02', 'FlashAttention · 分块留在片上', ''));
  const y2 = 270;
  out.push(arrow([[470, hbmY + 44], [470, y2 + 10]], 'teal'));
  out.push(T(480, 230, '分块读入', {size: 12, weight: 700, cls: 'k-teal'}));
  out.push(T(644, 230, '写回一次', {size: 12, weight: 700, cls: 'k-teal'}));
  out.push(R(24, y2 + 10, 520, 112, 'teal node', 14));
  out.push(T(44, y2 + 40, '片上 SRAM · 逐块计算当前块的分数', {size: 15, weight: 800, cls: 'k-teal'}));
  const stats = [['m', '行最大值'], ['ℓ', '分母'], ['O', '加权和']];
  stats.forEach(([sym, label], i) => {
    const x = 44 + i * 162;
    out.push(R(x, y2 + 56, 148, 50, 'paper', 10, ' stroke-width="1" style="stroke:#4fae86"'));
    out.push(T(x + 18, y2 + 87, sym, {size: 20, weight: 700, cls: 'k-teal', mono: true}));
    out.push(T(x + 44, y2 + 87, '更新' + label, {size: 13.5, cls: 't2'}));
  });
  out.push(arrow([[544, y2 + 66], [572, y2 + 66]], 'teal'));
  out.push(node(572, y2 + 36, 124, 60, 'neutral', '归一化', '输出写回 HBM'));
  out.push(arrow([[634, y2 + 36], [634, hbmY + 44]], 'teal'));
  out.push(T(24, y2 + 150, '不同块共享这三个累积量；下一步生成仍要用的 KV Cache 留在 HBM。', {size: 13, cls: 't3'}));
  return svg('03-attention', 436, out);
}

/* ---------- 04 · quantization ---------- */
function fig04() {
  const out = [heading(40, '01', '70B 权重的理想体积', '十进制 GB')];
  const full = 520;
  out.push(T(24, 84, 'BF16', {size: 15, weight: 800, mono: true}));
  out.push(R(96, 64, full, 30, 'blue node', 8));
  out.push(T(96 + full + 12, 85, '140 GB', {size: 15, weight: 700, mono: true}));
  out.push(T(24, 136, 'INT4', {size: 15, weight: 800, mono: true}));
  out.push(R(96, 116, full / 4, 30, 'teal node', 8));
  out.push(R(96 + full / 4, 116, full * 3 / 4, 30, 'empty', 8));
  out.push(T(96 + full / 4 + 14, 136, '按组量化 → 体积约为四分之一（未含标尺）', {size: 13, cls: 't3'}));
  out.push(T(96 + full + 12, 137, '35 GB', {size: 15, weight: 700, mono: true}));
  out.push(heading(196, '02', 'W4A16 的执行路径', 'KV 精度另行指定'));
  out.push(node(24, 222, 210, 58, 'teal', '4 位权重 + 标尺', '按组存放', {tint: 'k-teal'}));
  out.push(node(24, 296, 210, 58, 'amber', '16 位激活', '来自上一层', {tint: 'k-amber'}));
  out.push(arrow([[234, 251], [268, 251], [268, 288], [300, 288]], 'teal'));
  out.push(arrow([[234, 325], [268, 325], [268, 288], [300, 288]], 'amber'));
  out.push(node(300, 252, 220, 72, 'solid-ink', '矩阵乘内核', '须支持该格式 · 解包后计算', {subSize: 12}));
  out.push(arrow([[520, 288], [556, 288]]));
  out.push(node(556, 262, 140, 52, 'neutral', '层输出'));
  out.push(T(24, 392, '实际延迟取决于解包、内核和负载；输出质量要用任务回归检验。', {size: 13, cls: 't3'}));
  return svg('04-quantization', 414, out);
}

/* ---------- 05 · speculation ---------- */
function fig05() {
  const out = [heading(40, '01', '草稿模型依次提出候选', '小模型 · 便宜')];
  const xs = [24, 100, 176, 252];
  ['A', 'B', 'C', 'D'].forEach((s, i) => {
    out.push(chip(xs[i], 62, s, 'plum', {w: 52, h: 44, size: 17, tint: 'k-plum'}));
    if (i < 3) out.push(arrow([[xs[i] + 52, 84], [xs[i + 1], 84]]));
  });
  out.push(arrow([[304, 84], [340, 84]]));
  out.push(node(340, 58, 356, 52, 'solid-ink', '目标模型 · 一次前向验证 4 个位置', null, {size: 15}));
  out.push(arrow([[518, 110], [518, 136], [190, 136], [190, 160]]));
  out.push(arrow([[518, 110], [518, 160]]));
  // Branch: rejection at C
  out.push(R(24, 160, 334, 196, 'lane', 14));
  out.push(T(44, 190, '首次拒绝发生在 C', {size: 15, weight: 800, cls: 'k-red'}));
  [['A', 'teal', '✓'], ['B', 'teal', '✓'], ['C', 'red', '✗'], ['D', 'hatch', '']].forEach(([s, kind, mark], i) => {
    const x = 44 + i * 64;
    out.push(chip(x, 206, kind === 'hatch' ? '' : s, kind === 'hatch' ? 'empty' : kind, {w: 50, h: 44, size: 16, tint: kind === 'red' ? 'k-red' : 'k-teal'}));
    if (kind === 'hatch') out.push(R(x, 206, 50, 44, 'hatch', 8), T(x + 25, 233, 'D', {size: 16, weight: 700, anchor: 'middle', cls: 't3', mono: true}));
    if (mark) out.push(T(x + 25, 268, mark, {size: 13, weight: 700, anchor: 'middle', cls: kind === 'red' ? 'k-red' : 'k-teal'}));
  });
  out.push(T(300, 268, '丢弃 D', {size: 12, anchor: 'middle', cls: 't3'}));
  out.push(T(44, 304, '提交', {size: 13, cls: 't3'}));
  ['A', 'B', 'X'].forEach((s, i) => out.push(chip(84 + i * 42, 284, s, s === 'X' ? 'solid-amber' : 'teal', {w: 36, h: 32, size: 15, tint: 'k-teal'})));
  out.push(T(44, 338, 'X 按修正分布采样补入', {size: 12.5, cls: 't2'}));
  // Branch: all accepted
  out.push(R(372, 160, 324, 196, 'lane', 14));
  out.push(T(392, 190, '四个全部通过', {size: 15, weight: 800, cls: 'k-teal'}));
  ['A', 'B', 'C', 'D'].forEach((s, i) => {
    out.push(chip(392 + i * 64, 206, s, 'teal', {w: 50, h: 44, size: 16, tint: 'k-teal'}));
    out.push(T(392 + i * 64 + 25, 268, '✓', {size: 13, weight: 700, anchor: 'middle', cls: 'k-teal'}));
  });
  out.push(T(392, 304, '提交', {size: 13, cls: 't3'}));
  ['A', 'B', 'C', 'D', 'Y'].forEach((s, i) => out.push(chip(432 + i * 42, 284, s, s === 'Y' ? 'solid-amber' : 'teal', {w: 36, h: 32, size: 15, tint: 'k-teal'})));
  out.push(T(392, 338, 'Y 从目标分布再取一个 token', {size: 12.5, cls: 't2'}));
  out.push(T(24, 384, '以已提交的前缀开始下一轮。一次前向能提交几个 token，取决于第一个拒绝发生在哪里。', {size: 13, cls: 't3'}));
  return svg('05-speculation', 404, out);
}

/* ---------- 06 · scheduling ---------- */
function fig06() {
  const kinds = {A: ['teal', 'k-teal'], B: ['blue', 'k-blue'], C: ['amber', 'k-amber'], D: ['plum', 'k-plum']};
  const x0 = 92, cw = 58, step = i => x0 + i * cw;
  const grid = (y, rows, done, label, note, tint) => {
    const out = [heading(y, label === '静态批处理' ? '01' : '02', label, '')];
    out.push(T(W - 24, y, note, {size: 13.5, weight: 700, anchor: 'end', cls: tint}));
    for (let i = 0; i < 8; i++) out.push(T(step(i) + 25, y + 28, String(i + 1), {size: 12, anchor: 'middle', cls: 't3', mono: true}));
    rows.forEach((row, r) => {
      const yy = y + 40 + r * 50;
      out.push(T(24, yy + 27, '槽 ' + (r + 1), {size: 14, weight: 700, cls: 't2'}));
      [...row].forEach((c, i) => {
        if (c === '·') out.push(R(step(i), yy, 50, 42, 'empty', 9), R(step(i), yy, 50, 42, 'hatch', 9));
        else if (c !== ' ') out.push(chip(step(i), yy, c, kinds[c][0], {w: 50, h: 42, size: 16, tint: kinds[c][1], r: 9}));
      });
    });
    out.push(`<path d="M${step(done) - 4} ${y + 36} V${y + 136}" class="line ${tint === 'k-teal' ? 'l-teal' : 'l-red'} dash"/>`);
    return out;
  };
  const out = [
    grid(40, ['AA····CC', 'BBBBBBDD'], 8, '静态批处理', '第 8 步才全部完成', 'k-red'),
    grid(204, ['AACCDD  ', 'BBBBBB  '], 6, '连续批处理', '第 6 步全部完成', 'k-teal')
  ];
  out.push(arrow([[step(2) + 25, 334], [step(2) + 25, 352]], 'teal', {head: false}));
  out.push(T(step(2) - 10, 372, 'A 完成后，C 在第 3 步进入', {size: 13, weight: 700, cls: 'k-teal'}));
  out.push(T(24, 404, '需要步数：A 2 · B 6 · C 2 · D 2。斜纹格是空槽，假设每步等长、忽略 Prefill。', {size: 13, cls: 't3'}));
  return svg('06-scheduling', 424, out);
}

/* ---------- 07 · parallelism ---------- */
function fig07() {
  const out = [];
  const panel = (x, y, label, title, note) => {
    out.push(R(x, y, 328, 176, 'lane', 14));
    out.push(badge(x + 16, y + 32, label));
    out.push(T(x + 62, y + 32, title, {size: 15.5, weight: 800}));
    out.push(T(x + 16, y + 162, note, {size: 12.5, cls: 't3'}));
  };
  // TP
  panel(24, 24, 'TP', '张量并行 · 切分同一层', '代价：每层一次集合通信');
  out.push(node(40, 82, 72, 44, 'neutral', '一层', null, {size: 14}));
  out.push(arrow([[112, 104], [128, 104], [128, 86], [148, 86]]), arrow([[112, 104], [128, 104], [128, 138], [148, 138]]));
  out.push(node(148, 70, 84, 32, 'amber', '卡 1 · 分片', null, {size: 13, tint: 'k-amber'}), node(148, 122, 84, 32, 'amber', '卡 2 · 分片', null, {size: 13, tint: 'k-amber'}));
  out.push(arrow([[232, 86], [248, 86], [248, 104], [262, 104]]), arrow([[232, 138], [248, 138], [248, 104], [262, 104]]));
  out.push(node(262, 82, 76, 44, 'blue', '合并', null, {size: 14, tint: 'k-blue'}));
  // PP
  panel(368, 24, 'PP', '流水线并行 · 按层分段', '代价：段间传激活、气泡等待');
  out.push(node(384, 82, 96, 44, 'teal', '前段层', '卡 1', {size: 14, tint: 'k-teal', subSize: 11}));
  out.push(arrow([[480, 104], [580, 104]]));
  out.push(T(530, 96, '传激活', {size: 12.5, anchor: 'middle', cls: 't2'}));
  out.push(node(580, 82, 96, 44, 'teal', '后段层', '卡 2', {size: 14, tint: 'k-teal', subSize: 11}));
  // DP
  panel(24, 216, 'DP', '数据并行 · 按请求分流', '代价：每个副本都要放下整份权重');
  out.push(node(40, 266, 84, 38, 'neutral', '请求 A', null, {size: 13.5}), node(40, 316, 84, 38, 'neutral', '请求 B', null, {size: 13.5}));
  out.push(arrow([[124, 285], [208, 285]]), arrow([[124, 335], [208, 335]]));
  out.push(node(208, 266, 130, 38, 'blue', '完整副本 1', null, {size: 13.5, tint: 'k-blue'}), node(208, 316, 130, 38, 'blue', '完整副本 2', null, {size: 13.5, tint: 'k-blue'}));
  // EP
  panel(368, 216, 'EP', '专家并行 · 按路由分发', '代价：两次全对全通信');
  out.push(node(384, 286, 72, 44, 'neutral', '路由', null, {size: 14}));
  out.push(arrow([[456, 308], [472, 308], [472 , 280], [492, 280]]), arrow([[456, 308], [472, 308], [472, 336], [492, 336]]));
  out.push(node(492, 262, 92, 36, 'plum', '专家甲', null, {size: 13, tint: 'k-plum'}), node(492, 318, 92, 36, 'plum', '专家乙', null, {size: 13, tint: 'k-plum'}));
  out.push(arrow([[584, 280], [600, 280], [600, 308], [614, 308]]), arrow([[584, 336], [600, 336], [600, 308], [614, 308]]));
  out.push(node(614, 286, 66, 44, 'blue', '合并', null, {size: 14, tint: 'k-blue'}));
  return svg('07-parallelism', 416, out);
}

/* ---------- 08 · disaggregation ---------- */
function fig08() {
  const out = [heading(40, '01', '一条请求从 P 池交接到 D 池', '70B GQA · 2,000 个输入 token')];
  out.push(node(24, 92, 108, 64, 'neutral', '提示词', '2,000 token', {monoSub: true}));
  out.push(arrow([[132, 124], [160, 124]]));
  // P pool
  out.push(R(160, 66, 200, 176, 'amber node', 16));
  out.push(T(180, 96, 'P 池 · Prefill', {size: 16, weight: 800, cls: 'k-amber'}));
  out.push(T(180, 118, '读入提示，算出各层 K、V', {size: 12.5, cls: 't2'}));
  for (let i = 0; i < 6; i++) out.push(R(180 + (i % 2) * 82, 132 + Math.floor(i / 2) * 32, 76, 24, i % 2 ? 'blue' : 'teal', 6), T(218 + (i % 2) * 82, 149 + Math.floor(i / 2) * 32, i % 2 ? 'V' : 'K', {size: 12, weight: 700, anchor: 'middle', mono: true, cls: i % 2 ? 'k-blue' : 'k-teal'}));
  // Link
  out.push(arrow([[360, 154], [440, 154]], 'amber', {thick: true}));
  out.push(R(376, 84, 48, 40, 'solid-amber', 8));
  out.push(T(400, 109, 'KV', {size: 13, weight: 800, anchor: 'middle', cls: 'on-solid', mono: true}));
  out.push(T(400, 186, '跨池链路', {size: 12.5, anchor: 'middle', cls: 't2'}));
  // D pool
  out.push(R(440, 66, 256, 176, 'blue node', 16));
  out.push(T(460, 96, 'D 池 · Decode', {size: 16, weight: 800, cls: 'k-blue'}));
  out.push(T(460, 118, '取得历史 KV 后继续逐步生成', {size: 12.5, cls: 't2'}));
  for (let i = 0; i < 7; i++) out.push(R(460 + i * 32, 140, 24, 24, 'solid-blue', 6));
  out.push(arrow([[460, 186], [676, 186]], 'blue'));
  out.push(T(460, 214, '后续 token 返回客户端', {size: 13, weight: 700}));
  // Arithmetic
  out.push(R(24, 266, 672, 92, 'lane', 14));
  out.push(T(44, 296, '要搬多少', {size: 13, cls: 't3'}));
  out.push(T(44, 324, '2,000 × 327,680 B ≈ 0.655 GB', {size: 16, weight: 700, mono: true}));
  out.push(T(44, 346, '每 token 的 BF16 KV 为 327,680 字节', {size: 12, cls: 't3'}));
  out.push(`<path d="M392 280 V344" class="line dash"/>`);
  out.push(T(412, 296, '50 GB/s 链路 · 80% 效率', {size: 13, cls: 't3'}));
  out.push(T(412, 324, '≈ 16.38 ms / 趟', {size: 16, weight: 700, mono: true, cls: 'k-amber'}));
  out.push(T(412, 346, '0.655 GB ÷ (50 GB/s × 0.8)', {size: 12, cls: 't3', mono: true}));
  return svg('08-disaggregation', 378, out);
}

/* ---------- 09 · evaluation ---------- */
function fig09() {
  const out = [heading(40, '01', '闭环 · 以并发 1 为例', '服务变慢，发送也跟着变慢')];
  out.push(node(24, 66, 156, 52, 'teal', '客户端发请求', null, {tint: 'k-teal'}));
  out.push(arrow([[180, 92], [276, 92]]));
  out.push(node(276, 66, 156, 52, 'blue', '引擎执行', null, {tint: 'k-blue'}));
  out.push(arrow([[432, 92], [528, 92]]));
  out.push(node(528, 66, 168, 52, 'neutral', '收到完成信号'));
  out.push(arrow([[612, 118], [612, 146], [102, 146], [102, 118]], 'teal'));
  out.push(T(357, 140, '完成后才发下一条', {size: 13, weight: 700, anchor: 'middle', cls: 'k-teal'}));
  out.push(heading(200, '02', '开环 · 按时刻表到点就发', '更容易暴露积压'));
  out.push(R(24, 226, 210, 84, 'lane', 12));
  out.push(T(40, 250, '到达时刻表', {size: 13.5, weight: 700}));
  out.push(`<path d="M40 286 H218" class="line"/>`);
  [44, 70, 88, 120, 136, 170, 206].forEach(x => out.push(R(x, 272, 6, 22, 'solid-amber', 3)));
  out.push(arrow([[234, 268], [280, 268]], 'amber'));
  out.push(T(257, 300, '到点', {size: 12, anchor: 'middle', cls: 'k-amber'}));
  out.push(R(280, 232, 180, 72, 'amber node', 12));
  out.push(T(296, 256, '请求队列', {size: 14.5, weight: 700, cls: 'k-amber'}));
  for (let i = 0; i < 5; i++) out.push(R(296 + i * 30, 268, 24, 24, 'solid-amber', 5));
  out.push(arrow([[460, 268], [506, 268]]));
  out.push(node(506, 242, 190, 52, 'blue', '引擎', '上一条没完成也照发', {tint: 'k-blue'}));
  out.push(R(24, 336, 672, 66, 'neutral node', 12));
  out.push(T(44, 362, '两种实验都逐条记录', {size: 13, cls: 't3'}));
  out.push(T(44, 388, '发送时刻 · 首个 token 时刻 · 末个 token 时刻 · 输出数 · 成败', {size: 14.5, weight: 700}));
  return svg('09-evaluation', 422, out);
}

/* ---------- 10 · economics ---------- */
function fig10() {
  const out = [heading(40, '01', '单卡 H100 · 并发 8 第二批', '同一个测量窗口')];
  // Numerator
  out.push(R(24, 66, 672, 88, 'amber node', 14));
  out.push(T(44, 94, '分子 · 整个窗口的卡租', {size: 13, cls: 'k-amber', weight: 700}));
  out.push(T(44, 128, '4 美元/卡时 × 43.79 秒 ÷ 3,600', {size: 18, weight: 700, mono: true}));
  out.push(T(676, 128, '≈ 0.0487 美元', {size: 18, weight: 800, mono: true, anchor: 'end', cls: 'k-amber'}));
  out.push(`<path d="M24 177 H336 M384 177 H696" class="line" style="stroke-width:2"/>`);
  out.push(`<circle cx="360" cy="177" r="16" class="neutral"/>`);
  out.push(T(360, 184, '÷', {size: 20, weight: 800, anchor: 'middle', cls: 't2'}));
  // Denominator funnel
  out.push(R(24, 200, 672, 120, 'blue node', 14));
  out.push(T(44, 228, '分母 · 只计达标输出', {size: 13, cls: 'k-blue', weight: 700}));
  out.push(node(44, 244, 150, 56, 'neutral', '200 条', '成功请求', {monoSub: false}));
  out.push(arrow([[194, 272], [230, 272]], 'blue'));
  out.push(node(230, 244, 230, 56, 'paper', 'TTFT ≤ 50 ms', '且 TPOT ≤ 7 ms', {size: 14.5}));
  out.push(arrow([[460, 272], [496, 272]], 'blue'));
  out.push(node(496, 244, 180, 56, 'solid-blue', '171 条', '约 43,776 个 token'));
  // Result
  out.push(R(24, 344, 672, 64, 'solid-ink', 14));
  out.push(T(44, 382, '× 1,000,000', {size: 14, cls: 'on-solid', mono: true}));
  out.push(T(676, 384, '≈ 1.11 美元 / 百万达标输出 token', {size: 19, weight: 800, anchor: 'end', cls: 'on-solid'}));
  out.push(T(24, 436, '超时请求消耗的卡时也计入分子：先逐请求筛达标，再把整窗口卡租摊过去。', {size: 13, cls: 't3'}));
  return svg('10-economics', 456, out);
}

/* ---------- 11 · hardware ---------- */
function fig11() {
  const out = [];
  const bar = (x, y, w, cap, used, kind, capLabel) => {
    const scale = w / 80;
    out.push(R(x, y, cap * scale, 40, kind, 10));
    out.push(R(x, y, Math.min(used, cap) * scale, 40, 'solid-' + (kind === 'blue' ? 'blue' : 'amber'), 10));
    if (used > cap) {
      out.push(R(x + cap * scale - 10, y, (used - cap) * scale + 10, 40, 'red', 10, ' stroke-dasharray="4 4"'));
      out.push(R(x + cap * scale - 10, y, (used - cap) * scale + 10, 40, 'hatch', 10));
    }
    out.push(T(x + 14, y + 26, '权重 70 GB', {size: 14, weight: 700, cls: 'on-solid'}));
    out.push(T(x + cap * scale - 10, y - 10, capLabel, {size: 12.5, anchor: 'end', cls: 't2', mono: true}));
  };
  out.push(heading(40, '01', 'H100 · 权重常驻 HBM', '先验算能否放下'));
  bar(24, 76, 520, 80, 70, 'blue', 'HBM 容量 80 GB');
  out.push(T(560, 102, '放得下 · 余 10 GB', {size: 14, weight: 700, cls: 'k-teal'}));
  out.push(arrow([[180, 116], [180, 156]], 'blue'));
  out.push(T(196, 142, '3.35 TB/s 理想带宽，读一遍 ≈ 20.9 ms', {size: 13.5, weight: 700, cls: 'k-blue'}));
  out.push(node(24, 156, 312, 46, 'neutral', '片上分块 → 计算单元'));
  out.push(heading(260, '02', 'WSE-3 · 先看单片容量', '片上 SRAM'));
  bar(24, 296, 520, 44, 70, 'amber', 'SRAM 44 GB');
  out.push(T(24 + 44 * 6.5 + 8, 322, '差 26 GB', {size: 13, weight: 700, cls: 'k-red'}));
  out.push(T(560, 322, '无法全部常驻', {size: 14, weight: 700, cls: 'k-red'}));
  out.push(arrow([[180, 336], [180, 376]], 'red'));
  out.push(node(24, 376, 312, 46, 'red', '必须分片或分级存放', null, {tint: 'k-red'}));
  out.push(arrow([[336, 399], [372, 399]]));
  out.push(node(372, 376, 324, 46, 'neutral', '再核对器件间互联与外部存储带宽', null, {size: 14}));
  out.push(T(24, 452, '聚合片上带宽由整片共用，不能直接除出单请求延迟。', {size: 13, cls: 't3'}));
  return svg('11-hardware', 472, out);
}

const figures = {'01-latency': fig01, '02-kv-cache': fig02, '03-attention': fig03, '04-quantization': fig04, '05-speculation': fig05,
  '06-scheduling': fig06, '07-parallelism': fig07, '08-disaggregation': fig08, '09-evaluation': fig09, '10-economics': fig10, '11-hardware': fig11};
if (require.main === module) for (const [name, draw] of Object.entries(figures)) fs.writeFileSync(path.join(here, name + '.svg'), draw());
module.exports = {figures};
