// The chapter owns the calculation. Mirror its rendered result, including updates from
// another control in the same experiment, and expose real units for indexed sliders.
(function () {
  'use strict';
  for(const slider of document.querySelectorAll('input[type="range"]')){
    const value=slider.labels[0].querySelector('output');
    const note=document.getElementById(slider.getAttribute('aria-describedby'));
    const mirror=note.querySelector('[data-from]');
    function syncValue(){slider.setAttribute('aria-valuetext',value.textContent.trim());}
    const changes={childList:true,characterData:true,subtree:true};
    syncValue();new MutationObserver(syncValue).observe(value,changes);
    if(mirror){
      const source=document.getElementById(mirror.dataset.from);
      const sync=()=>{
        const text=source.textContent.trim();
        mirror.textContent=text==='—' && mirror.dataset.empty ? mirror.dataset.empty : text;
      };
      sync();new MutationObserver(sync).observe(source,changes);
    }
  }
})();
