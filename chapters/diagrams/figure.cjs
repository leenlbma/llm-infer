// Shared, static figure markup for both editions. The UTF-8 article is the source
// of the caption and text alternative. SVGs are standalone editable originals.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const marker='架构图｜';
function figure(name,block){
  const [first,insight,...steps]=block.split('\n');
  if(!first.startsWith(marker)||!insight||steps.length<2)throw Error('Incomplete figure in '+name);
  const title=first.slice(marker.length), n=name.slice(0,2),file=name+'.svg';
  const svg=fs.readFileSync(path.join(__dirname,file),'utf8'),size=svg.match(/viewBox="0 0 (\d+) (\d+)"/);
  if(!size||!svg.includes('<title id="title">'+escape(title)+'</title>')||!svg.includes('<desc id="description">'+escape(insight)+'</desc>'))throw Error('Check SVG title, description and size: '+file);
  return `<figure class="chapter-figure" id="fig-${n}">
  <figcaption><span class="figure-number">架构图 ${n}</span><strong>${escape(title)}</strong><span class="figure-insight">${escape(insight)}</span></figcaption>
  <div class="figure-canvas"><img src="../diagrams/${file}" width="${size[1]}" height="${size[2]}" loading="lazy" alt="${escape(title)}"></div>
  <div class="figure-tools"><details><summary>文字读图</summary><ol>${steps.map(s=>'<li>'+escape(s)+'</li>').join('')}</ol></details><a href="../diagrams/${file}" aria-label="查看架构图 ${n} 原图">查看原图 ↗</a></div>
</figure>`;
}
module.exports={marker,figure};
