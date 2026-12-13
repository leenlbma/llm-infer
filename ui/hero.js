// Overview hero: replay one request, slowed 4×. Prefill fills the bar until the
// first token (TTFT 300 ms), then one Decode token lands every TPOT (50 ms).
(function () {
  'use strict';
  const answer = document.getElementById('demo-answer'), pre = document.getElementById('demo-pre');
  const ticks = document.getElementById('demo-ticks'), ttft = document.getElementById('demo-ttft');
  if (!answer || !pre || !ticks || !ttft) return;
  const tokens = ['它把', '算过的', ' K ', '和', ' V ', '存在', '显存', '里', '，', '下一步', '生成', '时', '直接', '复用', '，', '不必', '重算', '整段', '输入', '。'];
  const SLOW = 4, TTFT = 300, TPOT = 50, PRE_SHARE = 0.32;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const waiting = () => { answer.replaceChildren(); answer.insertAdjacentHTML('beforeend', '<span class="wait"><i></i><i></i><i></i></span>'); };
  const tick = i => {
    const t = document.createElement('i');
    t.style.left = (PRE_SHARE * 100 + (i + 1) * (100 - PRE_SHARE * 100) / (tokens.length + 1)) + '%';
    ticks.append(t);
  };
  const word = (text, fresh) => {
    const s = document.createElement('span'); s.className = 'tok' + (fresh ? ' fresh' : ''); s.textContent = text;
    answer.querySelectorAll('.fresh').forEach(x => x.classList.remove('fresh'));
    answer.append(s);
  };
  function finalState() {
    answer.replaceChildren(); ticks.replaceChildren();
    tokens.forEach((t, i) => { word(t, false); tick(i); });
    pre.style.width = PRE_SHARE * 100 + '%'; ttft.textContent = TTFT;
  }
  let timers = [], frame = 0, visible = true, running = false;
  const clear = () => { timers.forEach(clearTimeout); timers = []; cancelAnimationFrame(frame); running = false; };
  function play() {
    clear(); running = true;
    waiting(); ticks.replaceChildren(); pre.style.width = '0%'; ttft.textContent = '0';
    const start = performance.now(), prefill = TTFT * SLOW;
    const grow = now => {
      const p = Math.min(1, (now - start) / prefill);
      pre.style.width = (p * PRE_SHARE * 100) + '%';
      ttft.textContent = Math.round(p * TTFT);
      if (p < 1) frame = requestAnimationFrame(grow);
    };
    frame = requestAnimationFrame(grow);
    timers.push(setTimeout(() => answer.replaceChildren(), prefill));
    tokens.forEach((t, i) => timers.push(setTimeout(() => { word(t, true); tick(i); }, prefill + i * TPOT * SLOW)));
    timers.push(setTimeout(() => { answer.querySelectorAll('.fresh').forEach(x => x.classList.remove('fresh')); }, prefill + tokens.length * TPOT * SLOW));
    timers.push(setTimeout(() => { running = false; if (visible && !still.matches) play(); }, prefill + tokens.length * TPOT * SLOW + 2600));
  }
  const start = () => { if (still.matches) { clear(); finalState(); } else if (!running) play(); };
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); else if (!still.matches) { clear(); finalState(); } })
      .observe(document.getElementById('demo'));
  } else start();
  document.addEventListener('visibilitychange', () => { if (document.hidden) { clear(); finalState(); } else if (visible) start(); });
  if (still.addEventListener) still.addEventListener('change', start);
})();
