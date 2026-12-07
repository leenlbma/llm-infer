// Keep the configuration when following a chapter link, including from a reading-only page.
(function () {
  'use strict';
  function carry(query) {
    const state=[...new URLSearchParams(query)].filter(([k])=>k.startsWith('s_'));
    if (!state.length) return;
    for (const a of document.querySelectorAll('a[href]')) {
      const href=a.getAttribute('href');
      if (!href || /^(?:#|\/|[a-z]+:)/i.test(href) || !/\.html(?:[?#]|$)/.test(href)) continue;
      const [base,hash]=href.split('#'), [file,params]=base.split('?');
      const result=new URLSearchParams(params);
      state.forEach(([k,v])=>result.set(k,v));
      a.setAttribute('href',file+'?'+result+(hash?'#'+hash:''));
    }
  }
  window.carryInferenceScenario=carry;
  carry(location.search);
})();
