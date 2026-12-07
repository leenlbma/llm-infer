// Capture the incoming configuration before a reader can follow a link on a slow page.
(function () {
  'use strict';
  let active;
  function update(a) {
    if (!active.length) return;
    const href=a.getAttribute('href');
    if (!href || /^(?:#|\/|[a-z]+:)/i.test(href) || !/\.html(?:[?#]|$)/.test(href)) return;
    const [base,hash]=href.split('#'), [file,params]=base.split('?'), result=new URLSearchParams(params);
    active.forEach(([k,v])=>result.set(k,v));
    const next=file+'?'+result+(hash?'#'+hash:'');
    if(href!==next)a.setAttribute('href',next);
  }
  function carry(query) {
    active=[...new URLSearchParams(query)].filter(([k])=>k.startsWith('s_'));
    document.querySelectorAll('a[href]').forEach(update);
  }
  window.carryInferenceScenario=carry;
  carry(location.search);
  document.addEventListener('DOMContentLoaded',()=>document.querySelectorAll('a[href]').forEach(update),{once:true});
  // Links can be clicked or copied before the remaining scripts or styles finish loading.
  for(const type of ['click','auxclick','contextmenu'])document.addEventListener(type,event=>{
    const a=event.target.closest?.('a[href]');if(a)update(a);
  },true);
})();
