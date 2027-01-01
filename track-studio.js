(() => {
"use strict";
const track=document.body.dataset.track;
const configs={
coding:{eyebrow:"DEVELOPER WORKSPACE",title:"开发者工作台",intro:"把课程、项目与代码实验放在一起。每条记录都服务于一个可运行的作品。",sections:[
{key:"projects",title:"项目档案",desc:"记录正在构建的作品与下一步行动。",fields:[["name","项目名称","text"],["stack","技术栈","text"],["status","当前阶段","select",["构思中","开发中","调试中","已完成"]],["next","下一步","text"]]},
{key:"snippets",title:"代码实验室",desc:"保存值得复用的代码片段和踩坑记录。",fields:[["name","片段标题","text"],["language","语言","select",["JavaScript","Python","HTML/CSS","Java","SQL","其他"]],["code","代码 / 命令","textarea"],["note","原理与备注","textarea"]]},
{key:"courses",title:"课程路径",desc:"追踪课程进度，明确下一节要完成什么。",fields:[["name","课程名称","text"],["progress","完成度（0–100）","number"],["next","下一节 / 下一项任务","text"]]}]},
psychoanalysis:{eyebrow:"THEORY & REFLECTION",title:"思想研究室",intro:"区分概念、理论立场与个人解释。把阅读变成可追溯的研究档案。",sections:[
{key:"concepts",title:"概念卡片",desc:"记录概念定义、理论家与原始出处。",fields:[["name","概念名称","text"],["thinker","提出者 / 学派","text"],["definition","自己的定义","textarea"],["source","出处 / 参考文献","text"]]},
{key:"comparisons",title:"理论比较",desc:"围绕同一个问题并置不同理论观点。",fields:[["topic","比较主题","text"],["schoolA","理论 / 学派 A","text"],["viewA","观点 A","textarea"],["schoolB","理论 / 学派 B","text"],["viewB","观点 B","textarea"]]},
{key:"reflections",title:"思考日志",desc:"记录阅读后的疑问、理解与待验证假设。",fields:[["name","标题","text"],["content","思考内容","textarea"]]}]},
finance:{eyebrow:"FINANCIAL RESEARCH",title:"金融研究终端",intro:"以研究和模拟为主：保存分析依据、风险假设与虚拟组合，不连接真实账户。",sections:[
{key:"companies",title:"公司研究",desc:"用结构化框架记录商业模式、优势与风险。",fields:[["name","公司 / 资产名称","text"],["ticker","代码 / 市场","text"],["thesis","研究假设与商业模式","textarea"],["risks","主要风险与反证","textarea"]]},
{key:"portfolio",title:"模拟投资组合",desc:"手动记录虚拟持仓，按输入价格计算模拟盈亏。",fields:[["name","资产名称","text"],["quantity","模拟数量","number"],["cost","模拟成本价","number"],["price","当前参考价","number"]]},
{key:"observations",title:"经济观察",desc:"记录经济事件、数据来源和自己的解释。",fields:[["name","事件 / 指标","text"],["source","数据来源与日期","text"],["analysis","观察与分析","textarea"]]}]}
};
const config=configs[track];if(!config)return;
const key="reticentia-studio-v1-"+track;
const esc=v=>String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const read=()=>{try{return JSON.parse(localStorage.getItem(key)||"{}")||{}}catch(e){return {}}};
let data=read();config.sections.forEach(s=>{if(!Array.isArray(data[s.key]))data[s.key]=[]});
const mount=document.getElementById("track-studio");if(!mount)return;
let active=config.sections[0].key;
const save=()=>{try{localStorage.setItem(key,JSON.stringify(data));return true}catch(e){alert("浏览器存储空间不足，请先导出专题工作台备份。");return false}};
function render(){
const section=config.sections.find(s=>s.key===active);
let tabs=config.sections.map(s=>'<button class="studio-tab '+(s.key===active?"is-active":"")+'" type="button" data-tab="'+s.key+'" aria-pressed="'+(s.key===active)+'">'+esc(s.title)+'</button>').join("");
let fields=section.fields.map(f=>{
if(f[2]==="select")return '<label class="studio-field"><span>'+esc(f[1])+'</span><select name="'+f[0]+'" required>'+f[3].map(o=>'<option>'+esc(o)+'</option>').join("")+'</select></label>';
if(f[2]==="textarea")return '<label class="studio-field"><span>'+esc(f[1])+'</span><textarea name="'+f[0]+'" rows="3" maxlength="6000" required></textarea></label>';
return '<label class="studio-field"><span>'+esc(f[1])+'</span><input name="'+f[0]+'" type="'+f[2]+'" '+(f[2]==="number"?'min="0" step="any"':'')+' required></label>';
}).join("");
let entries=data[active].slice().reverse().map(item=>{
let main=item.name||item.topic||"未命名记录";
let details=section.fields.filter(f=>f[0]!=="name"&&item[f[0]]!==undefined&&item[f[0]]!=="").map(f=>'<div class="studio-detail"><strong>'+esc(f[1])+'</strong><p>'+esc(item[f[0]])+'</p></div>').join("");
let metric="";
if(active==="courses")metric='<div class="studio-progress"><span style="width:'+Math.max(0,Math.min(100,Number(item.progress)||0))+'%"></span></div><small>'+esc(item.progress||0)+'% 完成</small>';
if(active==="portfolio"){let pnl=(Number(item.price)-Number(item.cost))*Number(item.quantity);metric='<p class="studio-pnl">模拟盈亏：'+(pnl>=0?"+":"")+pnl.toFixed(2)+'</p>'}
return '<article class="studio-entry"><header><div><h4>'+esc(main)+'</h4><small>'+esc(item.stack||item.thinker||item.ticker||item.status||item.language||"")+'</small></div><button class="studio-delete" type="button" data-delete="'+esc(item.id)+'" aria-label="删除记录">×</button></header>'+metric+details+'<footer>记录于 '+esc(new Date(item.createdAt).toLocaleDateString("zh-CN"))+'</footer></article>';
}).join("");
mount.innerHTML='<section class="studio-shell"><header class="studio-heading"><div><p class="studio-eyebrow">'+esc(config.eyebrow)+'</p><h2>'+esc(config.title)+'</h2><p>'+esc(config.intro)+'</p></div><button class="studio-export" type="button" data-export>导出工作台</button></header><nav class="studio-tabs" aria-label="工作台模块">'+tabs+'</nav><section class="studio-panel"><div class="studio-panel-head"><div><h3>'+esc(section.title)+'</h3><p>'+esc(section.desc)+'</p></div><span>'+data[active].length+' 条记录</span></div><form class="studio-form">'+fields+'<button class="studio-submit" type="submit">保存记录 ＋</button></form><div class="studio-list">'+(entries||'<div class="studio-empty">这里还没有记录。添加第一条，让你的研究开始积累。</div>')+'</div></section><p class="studio-footnote">独立专题数据 · 保存在当前浏览器 · 使用「导出工作台」备份</p></section>';
}
mount.addEventListener("click",e=>{
const tab=e.target.closest("[data-tab]");if(tab){active=tab.dataset.tab;render();return}
const del=e.target.closest("[data-delete]");if(del){data[active]=data[active].filter(i=>i.id!==del.dataset.delete);if(save())render();return}
if(e.target.closest("[data-export]")){const blob=new Blob([JSON.stringify({app:"RETICENTIA",track:track,version:1,exportedAt:new Date().toISOString(),data:data},null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="reticentia-"+track+"-studio.json";a.click();URL.revokeObjectURL(url)}
});
mount.addEventListener("submit",e=>{
if(!e.target.matches(".studio-form"))return;e.preventDefault();
const values=Object.fromEntries(new FormData(e.target).entries());
if("progress"in values)values.progress=Math.max(0,Math.min(100,Number(values.progress)||0));
if("quantity"in values){values.quantity=Number(values.quantity);values.cost=Number(values.cost);values.price=Number(values.price)}
data[active].push(Object.assign({id:globalThis.crypto&&crypto.randomUUID?crypto.randomUUID():String(Date.now())+"-"+Math.random(),createdAt:new Date().toISOString()},values));
if(save())render();
});
render();
})();