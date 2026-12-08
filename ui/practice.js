// Each exercise samples the existing chapter simulator. Never substitute a second model.
(function () {
  'use strict';
  const box=document.querySelector('.practice[data-controls]');
  if(!box)return;
  const q=selector=>box.querySelector(selector);
  const controls=Object.entries(JSON.parse(box.dataset.controls)).map(([id,value])=>{
    const field=document.getElementById(id);
    const pair=Array.isArray(value)?value:[value,value];
    if(field.matches('input,select')){
      const set=v=>{field.value=v;field.dispatchEvent(new Event(field.matches('select')?'change':'input',{bubbles:true}));};
      return {pair,set,save:()=>{const old=field.value;return ()=>set(old);},focus:()=>field.focus()};
    }
    const button=v=>field.querySelector('button'+v);
    return {pair,set:v=>button(v).click(),save:()=>{const old=field.querySelector('[aria-pressed="true"]');return ()=>old.click();},focus:()=>button(pair[1]).focus()};
  });
  const run=q('.practice-run'),result=q('.practice-result'),status=q('.practice-status');
  const change=controls.find(c=>c.pair[0]!==c.pair[1]);
  const rows=Array.from(result.querySelectorAll('[data-read]'));
  const apply=side=>controls.forEach(c=>c.set(c.pair[side]));
  box.querySelectorAll('input[name="prediction"]').forEach(r=>r.addEventListener('change',()=>{
    run.disabled=false;result.hidden=true;status.textContent='';q('details').open=false;
  }));
  run.addEventListener('click',()=>{
    const selected=q('input[name="prediction"]:checked');if(!selected)return;
    // Preserve custom settings even if the learner has already used the free-form lab.
    const restore=controls.map(c=>c.save());
    try{
      for(const side of [0,1]){
        apply(side);
        for(const row of rows)row.cells[side+1].textContent=document.getElementById(row.dataset.read).textContent.trim();
      }
    }finally{restore.forEach(undo=>undo());}
    result.hidden=false;
    status.textContent=selected.value===box.dataset.answer?'预测和读数一致。试着解释原因。':'读数和预测不同。对照两列，再看原因。';
  });
  q('.practice-explore').addEventListener('click',()=>{apply(1);change.focus();});
})();
