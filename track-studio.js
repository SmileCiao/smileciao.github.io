(() => {
"use strict";
const track=document.body.dataset.track;
const configs={
coding:{eyebrow:"DEVELOPER WORKSPACE",title:"开发者工作台",intro:"从想法到可运行的作品。让项目、代码实验与课程进度形成一条连续的学习轨迹。",station:"01 / CODE",sections:[
{key:"projects",title:"项目档案",desc:"把每个想法推进成一个可以展示、运行和复盘的作品。",fields:[["name","项目名称","text"],["stack","技术栈","text"],["status","当前阶段","select",["构思中","开发中","调试中","已完成"]],["next","下一步行动","text"]]},
{key:"snippets",title:"代码实验室",desc:"保存可复用的代码、命令、错误原因和解决方案。",fields:[["name","片段标题","text"],["language","语言","select",["JavaScript","Python","HTML/CSS","Java","SQL","其他"]],["code","代码 / 命令","textarea"],["note","原理与备注","textarea"]]},
{key:"courses",title:"课程路径",desc:"用可见的进度和下一步任务推动课程，而不只记录看过的内容。",fields:[["name","课程名称","text"],["progress","完成度（0–100）","number"],["next","下一节 / 下一项任务","text"]]}]},
psychoanalysis:{eyebrow:"THEORY & REFLECTION",title:"思想研究室",intro:"将概念、理论立场与个人解释分开保存。每条思考都尽量留下出处、问题与可继续追问的线索。",station:"02 / MIND",sections:[
{key:"concepts",title:"概念标本",desc:"概念定义、提出者、学派与原始出处。",fields:[["name","概念名称","text"],["thinker","提出者 / 学派","text"],["definition","自己的定义","textarea"],["source","出处 / 参考文献","text"]]},
{key:"comparisons",title:"理论对读",desc:"围绕同一个问题并置不同理论观点，避免把解释误当成事实。",fields:[["topic","比较主题","text"],["schoolA","理论 / 学派 A","text"],["viewA","观点 A","textarea"],["schoolB","理论 / 学派 B","text"],["viewB","观点 B","textarea"]]},
{key:"reflections",title:"思考手稿",desc:"记录阅读后的疑问、暂时理解、反例与待验证假设。",fields:[["name","标题","text"],["content","思考内容","textarea"]]}]},
finance:{eyebrow:"FINANCIAL RESEARCH",title:"金融研究终端",intro:"以证据、假设和风险为中心。这里的组合仅用于模拟学习，不连接真实账户，也不提供实时行情。",station:"03 / MARKET",sections:[
{key:"companies",title:"公司研究",desc:"拆解商业模式、竞争优势、财务观察与反方证据。",fields:[["name","公司 / 资产名称","text"],["ticker","代码 / 市场","text"],["thesis","研究假设与商业模式","textarea"],["risks","主要风险与反证","textarea"]]},
{key:"portfolio",title:"模拟投资组合",desc:"手动输入虚拟数量、成本与参考价格，计算未实现模拟盈亏。",fields:[["name","资产名称","text"],["quantity","模拟数量","number"],["cost","模拟成本价","number"],["price","当前参考价","number"]]},
{key:"observations",title:"经济观察",desc:"把事件、指标、来源和个人解释放在同一条研究记录中。",fields:[["name","事件 / 指标","text"],["source","数据来源与日期","text"],["analysis","观察与分析","textarea"]]}]}
};
const config=configs[track];if(!config)return;
const storageKey="reticentia-studio-v1-"+track;
const esc=v=>String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const read=()=>{try{const v=JSON.parse(localStorage.getItem(storageKey)||"{}");return v&&typeof v==="object"?v:{}}catch(_){return {}}};
let data=read();config.sections.forEach(s=>{if(!Array.isArray(data[s.key]))data[s.key]=[]});
const mount=document.getElementById("track-studio");if(!mount)return;
let active=config.sections[0].key,editingId=null,query="";
const announce=message=>{const el=mount.querySelector(".studio-feedback");if(el)el.textContent=message};
const save=()=>{try{localStorage.setItem(storageKey,JSON.stringify(data));return true}catch(_){announce("存储空间不足。请先导出备份后再继续。");return false}};
const currentSection=()=>config.sections.find(s=>s.key===active);
const getMain=item=>item.name||item.topic||"未命名记录";
function exportData(){const payload={app:"RETICENTIA",track,version:1,exportedAt:new Date().toISOString(),data};const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="reticentia-"+track+"-studio.json";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);announce("备份文件已导出。")}
function render(){
const section=currentSection(),editing=editingId?data[active].find(x=>x.id===editingId):null;
const tabs=config.sections.map(s=>'<button class="studio-tab '+(s.key===active?"is-active":"")+'" type="button" data-tab="'+s.key+'" aria-pressed="'+(s.key===active)+'">'+esc(s.title)+'</button>').join("");
const fields=section.fields.map(f=>{const val=editing?editing[f[0]]??"":"";if(f[2]==="select")return '<label class="studio-field"><span>'+esc(f[1])+'</span><select name="'+f[0]+'" required>'+f[3].map(o=>'<option value="'+esc(o)+'" '+(val===o?"selected":"")+'>'+esc(o)+'</option>').join("")+'</select></label>';if(f[2]==="textarea")return '<label class="studio-field"><span>'+esc(f[1])+'</span><textarea name="'+f[0]+'" rows="3" maxlength="6000" required>'+esc(val)+'</textarea></label>';return '<label class="studio-field"><span>'+esc(f[1])+'</span><input name="'+f[0]+'" type="'+f[2]+'" '+(f[2]==="number"?'min="0" step="any"':'maxlength="180"')+' value="'+esc(val)+'" required></label>'}).join("");
const entries=data[active].filter(item=>{const haystack=[getMain(item),...section.fields.map(f=>item[f[0]])].join(" ").toLowerCase();return haystack.includes(query.toLowerCase())}).slice().reverse().map(item=>{
const main=getMain(item),details=section.fields.filter(f=>f[0]!=="name"&&item[f[0]]!==undefined&&item[f[0]]!=="").map(f=>'<div class="studio-detail"><strong>'+esc(f[1])+'</strong>'+(f[0]==="code"?'<pre><code>'+esc(item[f[0]])+'</code></pre>':'<p>'+esc(item[f[0]])+'</p>')+'</div>').join("");
let metric="";if(active==="courses")metric='<div class="studio-progress"><span style="width:'+Math.max(0,Math.min(100,Number(item.progress)||0))+'%"></span></div><small>'+esc(item.progress||0)+'% 完成</small>';
if(active==="portfolio"){const pnl=(Number(item.price)-Number(item.cost))*Number(item.quantity);metric='<p class="studio-pnl">模拟盈亏：'+(pnl>=0?"+":"")+pnl.toFixed(2)+'</p>'}
const date=item.createdAt?new Date(item.createdAt).toLocaleDateString("zh-CN"):"日期未知";
return '<article class="studio-entry"><header><div><h4>'+esc(main)+'</h4><small>'+esc(item.stack||item.thinker||item.ticker||item.status||item.language||item.schoolA||"")+'</small></div><div class="studio-entry-actions"><button class="studio-edit" type="button" data-edit="'+esc(item.id)+'" aria-label="编辑 '+esc(main)+'" title="编辑">编辑</button><button class="studio-delete" type="button" data-delete="'+esc(item.id)+'" aria-label="删除 '+esc(main)+'" title="删除">×</button></div></header>'+metric+details+'<footer>记录于 '+esc(date)+'</footer></article>'
}).join("");
const formActions='<div class="studio-form-actions"><button class="studio-submit" type="submit">'+(editing?"保存修改":"保存记录")+" ＋</button>"+(editing?'<button class="studio-cancel" type="button" data-cancel>取消编辑</button>':"")+'</div>';
mount.innerHTML='<section class="studio-shell" data-station="'+esc(config.station)+'"><header class="studio-heading"><div><p class="studio-eyebrow">'+esc(config.eyebrow)+' / '+esc(config.station)+'</p><h2>'+esc(config.title)+'</h2><p>'+esc(config.intro)+'</p></div><button class="studio-export" type="button" data-export>导出工作台 ↓</button></header><nav class="studio-tabs" aria-label="工作台模块">'+tabs+'</nav><section class="studio-panel"><div class="studio-panel-head"><div><h3>'+esc(section.title)+'</h3><p>'+esc(section.desc)+'</p></div><span>'+data[active].length+' 条记录</span></div><div class="studio-tools"><input class="studio-search" type="search" aria-label="搜索当前模块记录" placeholder="搜索当前模块…" value="'+esc(query)+'"></div><form class="studio-form">'+fields+formActions+'</form><p class="studio-feedback" role="status" aria-live="polite"></p><div class="studio-list">'+(entries||'<div class="studio-empty">'+(query?"没有找到匹配记录。":"这里还没有记录。添加第一条，让你的研究开始积累。")+'</div>')+'</div></section><p class="studio-footnote"><span>独立专题数据 · 保存在当前浏览器</span><span>建议定期导出 JSON 备份</span></p></section>';
}
mount.addEventListener("click",e=>{
const tab=e.target.closest("[data-tab]");if(tab){active=tab.dataset.tab;editingId=null;query="";render();return}
const edit=e.target.closest("[data-edit]");if(edit){editingId=edit.dataset.edit;render();const first=mount.querySelector(".studio-form input");if(first)first.focus();return}
if(e.target.closest("[data-cancel]")){editingId=null;render();return}
const del=e.target.closest("[data-delete]");if(del){const item=data[active].find(x=>x.id===del.dataset.delete);if(!item||!confirm("确定删除「"+getMain(item)+"」吗？"))return;data[active]=data[active].filter(x=>x.id!==del.dataset.delete);if(editingId===del.dataset.delete)editingId=null;if(save())render();return}
if(e.target.closest("[data-export]"))exportData();
});
mount.addEventListener("input",e=>{if(e.target.matches(".studio-search")){const pos=e.target.selectionStart;query=e.target.value;render();const search=mount.querySelector(".studio-search");search.focus();search.setSelectionRange(pos,pos)}});
mount.addEventListener("submit",e=>{
if(!e.target.matches(".studio-form"))return;e.preventDefault();
const values=Object.fromEntries(new FormData(e.target).entries());
if("progress"in values)values.progress=Math.max(0,Math.min(100,Number(values.progress)||0));
if("quantity"in values){values.quantity=Number(values.quantity);values.cost=Number(values.cost);values.price=Number(values.price)}
if(editingId){const index=data[active].findIndex(x=>x.id===editingId);if(index<0)return;data[active][index]=Object.assign({},data[active][index],values,{updatedAt:new Date().toISOString()});}
else data[active].push(Object.assign({id:globalThis.crypto&&crypto.randomUUID?crypto.randomUUID():String(Date.now())+"-"+Math.random(),createdAt:new Date().toISOString()},values));
if(save()){editingId=null;render();announce("记录已保存。")}
});
render();
})();