// Site shell: top bar with reading progress, chapter rail, on-page index with
// scroll spy, a ⌘K command palette and keyboard paging.
//
// The bar, rail and index are static HTML written into every page by
// `node ui/build-shell.cjs`, so they are part of the very first paint and never
// shift the article. This script only adds behaviour. Node loads the same file
// to generate that markup, so the chapter list lives in one place.
(function (root, factory) {
  const shell = factory();
  if (typeof module === 'object' && module.exports) module.exports = shell;
  else shell.enhance(root.document);
})(globalThis, function () {
  'use strict';
  const chapters = [
    ['01', 'tui-li-jia-su-di-1-pian-man-zai-na', '慢在哪', 'Prefill 与 Decode 是两种完全不同的瓶颈', '理解瓶颈'],
    ['02', 'tui-li-jia-su-di-2-pian-kv-cache', 'KV Cache', '推理真正的显存大户', '理解瓶颈'],
    ['03', 'tui-li-jia-su-di-3-pian-flashattention', 'FlashAttention', '数学没变，搬运变了', '理解瓶颈'],
    ['04', 'tui-li-jia-su-di-4-pian-liang-hua', '量化', '权重小了，推理能快多少？', '加速生成'],
    ['05', 'tui-li-jia-su-di-5-pian-tui-ce-jie-ma', '推测解码', '让小模型打草稿，大模型只批改', '加速生成'],
    ['06', 'tui-li-jia-su-di-6-pian-pi-chu-li-yu-diao-du', '批处理与调度', '把 GPU 喂饱的艺术', '部署服务'],
    ['07', 'tui-li-jia-su-di-7-pian-bing-xing', '并行', '一台机器装不下、跑不快的时候', '部署服务'],
    ['08', 'tui-li-jia-su-di-8-pian-pd-fen-chi', 'PD 分离', '把预填充和解码拆到两个集群', '部署服务'],
    ['09', 'tui-li-jia-su-di-9-pian-kuang-jia-xuan-xing-shi-zhan', '框架选型实战', 'vLLM、SGLang、TensorRT-LLM 怎么选', '做工程决策'],
    ['10', 'tui-li-jia-su-di-10-pian-cheng-ben-yu-rong-liang', '成本与容量', '一张 token 账单的构成', '做工程决策'],
    ['番外', 'tui-li-jia-su-fan-wai-ying-jian-lu-xian-zhi-zheng', '硬件路线之争', 'HBM 军备竞赛 vs SRAM 路线', '做工程决策']
  ].map(([n, slug, short, sub, group]) => ({n, slug, short, sub, group, path: 'chapters/' + slug + '/index.html'}));
  const homeSections = [
    ['learn', '怎样读这本手册', '按基础选学习路线'], ['map', '全景图', '五层优化栈'], ['calc', '瓶颈计算器', '从权重和 KV 算到 GPU 月租'],
    ['compare', '比较两个部署方案', 'A/B 卡数与月租'], ['families', '六大技术家族', '每个家族只治一种病'],
    ['frameworks', '框架地图', 'vLLM、SGLang、TensorRT-LLM…'], ['hardware', '硬件一瞥', '先看带宽，再看算力'],
    ['syllabus', '章节目录', '10 篇正文与硬件番外'], ['metrics', '指标速查', 'TTFT、TPOT、Goodput…']
  ];
  const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  const SEARCH_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';

  /* ---------- Static markup ----------
     page: {prefix: '../../', chapter: index or -1, crumb: text or '', toc: [[href, label], ...]} */
  function markup(page) {
    const {prefix, chapter, crumb, toc = []} = page, c = chapters[chapter];
    const out = ['<div class="shell-bar" role="banner">',
      `<a class="shell-brand" href="${prefix}index.html" aria-label="推理加速手册 · 首页"><span class="shell-logo" aria-hidden="true">LI</span><span class="name">推理加速手册</span></a>`];
    const label = c ? (c.n === '番外' ? '番外' : '第 ' + c.n + ' 篇') + ' · ' + c.short : crumb;
    if (label) out.push(`<div class="shell-crumb"><span>${esc(label)}</span></div>`);
    out.push('<div class="shell-spacer"></div>',
      `<button type="button" class="shell-search" aria-haspopup="dialog" aria-label="搜索章节与小节">${SEARCH_ICON}<span class="label">跳转到…</span><kbd>⌘K</kbd></button>`);
    if (c) {
      const step = (to, glyph, what, key) => to
        ? `<a href="${prefix}${to.path}" aria-label="${what}：${esc(to.short)}" title="${what}：${esc(to.short)}（${key}）">${glyph}</a>`
        : `<a href="${prefix}index.html" aria-disabled="true" tabindex="-1" aria-label="${what}">${glyph}</a>`;
      out.push(`<nav class="shell-step" aria-label="上一篇与下一篇">${step(chapters[chapter - 1], '←', '上一篇', '[')}${step(chapters[chapter + 1], '→', '下一篇', ']')}</nav>`);
    }
    out.push('<div class="shell-progress" aria-hidden="true"></div>', '</div>');
    if (c) {
      out.push('<nav class="shell-rail" aria-label="全部章节"><h2>Chapters</h2><ol>');
      let group = '';
      chapters.forEach((x, i) => {
        if (x.group !== group) { group = x.group; out.push(`<li class="group">${esc(group)}</li>`); }
        out.push(`<li><a href="${prefix}${x.path}" data-slug="${x.slug}"${i === chapter ? ' aria-current="page"' : ''}><span class="n">${x.n}</span><span>${esc(x.short)}</span></a></li>`);
      });
      out.push('</ol></nav>');
      if (toc.length) {
        out.push('<nav class="shell-index" aria-label="本页目录"><h2>On this page</h2><ol>');
        for (const [href, text] of toc) out.push(`<li><a href="${esc(href)}">${esc(text)}</a></li>`);
        out.push('</ol><a class="top" href="#learn-goal">↑ 回到开头</a></nav>');
      }
    }
    return out.join('\n');
  }

  /* ---------- Behaviour ---------- */
  function enhance(document) {
    const window = document.defaultView, bar = document.querySelector('.shell-bar');
    if (!bar) return;
    const prefix = bar.querySelector('.shell-brand').getAttribute('href').replace(/index\.html$/, '');
    const href = x => prefix + x.path;
    const path = decodeURIComponent(window.location.pathname);
    const current = chapters.findIndex(c => path.includes('/' + c.slug + '/'));
    const el = (tag, attrs, ...kids) => {
      const e = document.createElement(tag);
      for (const [k, v] of Object.entries(attrs || {})) {
        if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else e.setAttribute(k, v);
      }
      e.append(...kids);
      return e;
    };
    const isMac = /Mac|iPhone|iPad/.test(window.navigator.platform || window.navigator.userAgent);
    if (!isMac) bar.querySelector('.shell-search kbd').textContent = 'Ctrl K';

    // Reading progress
    const progress = bar.querySelector('.shell-progress');
    let ticking = false;
    const onScroll = () => {
      if (ticking) return; ticking = true;
      window.requestAnimationFrame(() => {
        const h = document.documentElement.scrollHeight - window.innerHeight;
        progress.style.setProperty('--p', h > 0 ? Math.min(1, window.scrollY / h).toFixed(4) : 0);
        ticking = false;
      });
    };
    window.addEventListener('scroll', onScroll, {passive: true}); onScroll();

    // Chapter rail: remember what was read and where the rail was scrolled.
    const rail = document.querySelector('.shell-rail');
    if (rail) {
      let seen = [];
      try { seen = JSON.parse(window.localStorage.getItem('llm-infer:seen') || '[]'); } catch {}
      if (current >= 0 && !seen.includes(chapters[current].slug)) {
        seen.push(chapters[current].slug);
        try { window.localStorage.setItem('llm-infer:seen', JSON.stringify(seen)); } catch {}
      }
      for (const a of rail.querySelectorAll('a[data-slug]:not([aria-current])'))
        if (seen.includes(a.dataset.slug)) a.append(el('span', {class: 'seen', title: '已读过', 'aria-label': '已读过'}));
      try { rail.scrollTop = +window.sessionStorage.getItem('llm-infer:rail') || 0; } catch {}
      rail.addEventListener('click', () => { try { window.sessionStorage.setItem('llm-infer:rail', rail.scrollTop); } catch {} });
    }

    // On-page index scroll spy
    const indexLinks = [...document.querySelectorAll('.shell-index ol a')];
    if (indexLinks.length) {
      const ids = indexLinks.map(a => a.getAttribute('href').slice(1));
      const spy = () => {
        const y = window.innerHeight * 0.3;
        let active = -1;
        ids.forEach((id, i) => { const s = document.getElementById(id); if (s && s.getBoundingClientRect().top <= y) active = i; });
        indexLinks.forEach((a, i) => a.classList.toggle('active', i === active));
      };
      window.addEventListener('scroll', () => window.requestAnimationFrame(spy), {passive: true}); spy();
    }

    // Range sliders: filled track
    const fill = r => {
      const min = +r.min || 0, max = r.max === '' ? 100 : +r.max, v = +r.value;
      r.style.setProperty('--fill', (max > min ? (v - min) / (max - min) * 100 : 0) + '%');
    };
    const ranges = () => document.querySelectorAll('input[type="range"]');
    ranges().forEach(fill);
    for (const type of ['input', 'change'])
      document.addEventListener(type, e => { if (e.target.matches && e.target.matches('input[type="range"]')) fill(e.target); }, true);
    window.addEventListener('load', () => ranges().forEach(fill));

    // Command palette
    const entries = [
      ...chapters.map(c => ({n: c.n, t: c.short + '：' + c.sub, s: c.group, href: href(c)})),
      ...homeSections.map(([id, t, s]) => ({n: '总览', t, s, href: prefix + 'index.html#' + id})),
      {n: '实测', t: '单卡 H100 的估算准不准？', s: '800 条公开请求检验公式', href: prefix + 'benchmarks/h100/index.html'},
      {n: '文字', t: '纯文字版', s: '离线阅读与 TXT 下载', href: prefix + 'chapters/text/index.html'}
    ];
    if (current >= 0) indexLinks.slice().reverse().forEach(a => entries.unshift({
      n: '本篇', t: a.textContent, s: '第 ' + chapters[current].n + ' 篇 · ' + chapters[current].short, href: a.getAttribute('href')}));
    const input = el('input', {type: 'search', placeholder: '搜索章节、小节或概念，如 KV、量化、成本', 'aria-label': '搜索章节与小节',
      autocomplete: 'off', spellcheck: 'false', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'shell-results'});
    const icon = el('span', {'aria-hidden': 'true'}); icon.innerHTML = SEARCH_ICON;
    const results = el('ul', {class: 'shell-results', id: 'shell-results', role: 'listbox', 'aria-label': '搜索结果'});
    const dialog = el('div', {class: 'shell-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': '快速跳转'},
      el('label', null, icon.firstChild, input, el('kbd', {class: 'shell-kbd', text: 'Esc'})), results,
      el('div', {class: 'shell-hint', 'aria-hidden': 'true'}, el('span', {text: '↑↓ 选择'}), el('span', {text: '↵ 打开'}), el('span', {text: '[ ] 上一篇 / 下一篇'})));
    const palette = el('div', {class: 'shell-palette', hidden: ''}, dialog);
    document.body.append(palette);
    let shown = [], sel = 0, opener = null;
    const render = () => {
      const q = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const rank = e => q.length && q.every(w => e.t.toLowerCase().includes(w)) ? 0 : 1;
      shown = entries.filter(e => q.every(w => (e.n + ' ' + e.t + ' ' + e.s).toLowerCase().includes(w)))
        .map((e, i) => [rank(e), i, e]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]).slice(0, 40);
      sel = Math.min(sel, Math.max(0, shown.length - 1));
      results.replaceChildren(...(shown.length ? shown.map((e, i) => el('li', {role: 'none'},
        el('a', {href: e.href, role: 'option', 'aria-selected': String(i === sel), tabindex: '-1'},
          el('span', {class: 'n', text: e.n}), el('span', {class: 't', text: e.t}), el('span', {class: 's', text: e.s}))))
        : [el('li', {class: 'empty', text: '没有匹配的章节或小节。'})]));
      const active = results.querySelector('[aria-selected="true"]');
      if (active) active.scrollIntoView({block: 'nearest'});
    };
    const open = () => {
      opener = document.activeElement; palette.hidden = false; input.value = ''; sel = 0; render();
      document.documentElement.style.overflow = 'hidden'; input.focus();
    };
    const close = () => {
      palette.hidden = true; document.documentElement.style.overflow = '';
      if (opener && opener.focus) opener.focus();
    };
    const go = e => { if (!e) return; close(); window.location.href = new URL(e.href, window.location.href).href; };
    bar.querySelector('.shell-search').addEventListener('click', open);
    palette.addEventListener('mousedown', e => { if (e.target === palette) close(); });
    results.addEventListener('mousemove', e => {
      const a = e.target.closest('a'); if (!a) return;
      const i = [...results.querySelectorAll('a')].indexOf(a); if (i !== sel) { sel = i; render(); }
    });
    results.addEventListener('click', e => { const a = e.target.closest('a'); if (a) { e.preventDefault(); go(shown[sel]); } });
    input.addEventListener('input', () => { sel = 0; render(); });
    dialog.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(shown.length - 1, sel + 1); render(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); render(); }
      else if (e.key === 'Enter') { e.preventDefault(); go(shown[sel]); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'Tab') { e.preventDefault(); input.focus(); }
    });
    const typing = t => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    document.addEventListener('keydown', e => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); palette.hidden ? open() : close(); return; }
      if (!palette.hidden || typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '/') { e.preventDefault(); open(); }
      else if (current >= 0 && (e.key === '[' || e.key === ']')) {
        const c = chapters[current + (e.key === ']' ? 1 : -1)];
        if (c) window.location.href = new URL(href(c), window.location.href).href;
      }
    });

    // Gentle reveal for cards below the fold
    if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const targets = document.querySelectorAll('.lab, .vs-card, .callout, .bound-item, .chapter-figure, .series-nav a, .fam, .metric, .diag-item, .stack, .rows, .syllabus');
      const io = new window.IntersectionObserver(list => list.forEach(x => {
        if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); }
      }), {rootMargin: '0px 0px -8% 0px'});
      targets.forEach(t => {
        if (t.getBoundingClientRect().top < window.innerHeight) return;
        t.classList.add('reveal'); io.observe(t);
      });
      window.addEventListener('beforeprint', () => targets.forEach(t => t.classList.add('in')));
    }
  }
  return Object.freeze({chapters, homeSections, markup, enhance});
});
