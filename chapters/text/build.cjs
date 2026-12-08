// Generate the continuous TXT and script-free reading page from the same UTF-8 articles.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {marker,figure}=require('../diagrams/figure.cjs');
const here=__dirname, read=name=>fs.readFileSync(path.join(here,name),'utf8').trim();
const articles=['01-latency','02-kv-cache','03-attention','04-quantization','05-speculation','06-scheduling','07-parallelism','08-disaggregation','09-evaluation','10-economics','11-hardware'];
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function load(name){
  const raw=read(name+'.txt'),[title,...body]=raw.split(/\n\s*\n/);
  return {name,title,body,raw};
}
function prose(s,name){
  if(s.startsWith(marker))return figure(name,s);
  if(/^[一二三四五六七八九十]+、/.test(s))return '<h3>'+esc(s)+'</h3>';
  return '<p>'+s.split('\n').map(line=>/^https:\/\/\S+$/.test(line)?'<a href="'+esc(line)+'">'+esc(line)+'</a>':esc(line)).join('<br>')+'</p>';
}
function render(){
  const intro=load('intro'),sources=load('sources'),chapters=articles.map(load);
  const license=read('../../LICENSE');
  const contents=chapters.map(c=>c.title).join('\n');
  const txt=[intro.raw,'目录\n\n'+contents,...chapters.map(c=>c.raw),sources.raw,license].join('\n\n\n')+'\n';
  const id=c=>'ch'+c.name.slice(0,2);
  const html=`<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(intro.title)}</title><link rel="stylesheet" href="reading.css"><link rel="stylesheet" href="../diagrams/figure.css"></head>
<body><main><header><nav aria-label="阅读版本"><a href="../../index.html">返回交互手册</a> · <a href="handbook.txt" download="大模型推理加速手册-纯文字版.txt">下载 TXT 全集</a></nav>
<h1>${esc(intro.title)}</h1>
${intro.body.map(prose).join('\n')}<p class="file-note">本地打开时，如果浏览器直接显示 TXT，可用“另存为”保存。单篇 TXT 在各篇末尾。</p></header>
<nav class="toc" id="contents" aria-label="全书目录"><h2>目录</h2>
<ul>${chapters.map(c=>'<li><a href="#'+id(c)+'">'+esc(c.title)+'</a></li>').join('\n')}
<li><a href="#sources">资料与复算</a></li></ul></nav>
${chapters.map((c,i)=>`<article id="${id(c)}"><h2>${esc(c.title)}</h2>
${c.body.map(s=>prose(s,c.name)).join('\n')}
<nav aria-label="${esc(c.title)}的阅读导航"><a href="#contents">回目录</a> · <a href="${c.name}.txt" download>下载本篇 TXT</a> · ${i+1<chapters.length?'<a href="#'+id(chapters[i+1])+'">读下一篇</a>':'<a href="#sources">查阅资料</a>'}</nav></article>`).join('\n')}
<footer id="sources"><h2>${esc(sources.title)}</h2>${sources.body.map(prose).join('\n')}
<pre lang="en">${esc(license)}</pre><a href="#contents">回目录</a></footer></main></body></html>
`;
  const outputs={'handbook.txt':txt,'index.html':html};
  // Only the marked figure in each hand-written interactive chapter is generated.
  const dirs=fs.readdirSync(path.join(here,'..')).filter(n=>n.startsWith('tui-'));
  chapters.forEach((chapter,i)=>{
    const dir=dirs.find(n=>n.includes(i===10?'-fan-wai-':'-di-'+(i+1)+'-'));
    const file='../'+dir+'/index.html', source=fs.readFileSync(path.join(here,file),'utf8');
    const blocks=chapter.body.filter(s=>s.startsWith(marker));
    const region=/<!-- chapter-figure:start -->[\s\S]*?<!-- chapter-figure:end -->/g;
    if(blocks.length!==1||[...source.matchAll(region)].length!==1)throw Error('Expected one figure in '+chapter.name);
    outputs[file]=source.replace(region,()=> '<!-- chapter-figure:start -->\n'+figure(chapter.name,blocks[0])+'\n<!-- chapter-figure:end -->');
  });
  return outputs;
}
if(require.main===module)for(const [name,content] of Object.entries(render())){
  const file=path.join(here,name);
  if(process.argv.includes('--check')){if(fs.readFileSync(file,'utf8')!==content)throw Error('Generated copy out of date: '+name);}
  else fs.writeFileSync(file,content);
}
module.exports={articles,render};
