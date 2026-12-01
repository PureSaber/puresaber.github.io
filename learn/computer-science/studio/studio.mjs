import {progress} from "./progress.mjs";
const $=id=>document.getElementById(id);
const el=(tag,value,cls)=>{const x=document.createElement(tag);if(value!==undefined)x.textContent=value;if(cls)x.className=cls;return x;};
const link=(label,href)=>{const x=el("a",label);x.href=href;return x;};
const labels={course_container:"课程容器",video:"视频",audio:"音频",book:"书籍",article:"文章",documentation:"文档",exercise:"练习",paper:"论文",audio_only:"完全纯听",audio_b:"部分需要画面",screen_required:"需观看画面",focused_reading:"专注阅读",hands_on:"动手",bite_sized:"碎片化",systematic:"系统学习"};
const storageKey="cs-learning.studio.candidate.v1";
const notice=message=>{$("notice").textContent=message;};
const list=(items,ordered=false)=>{const x=el(ordered?"ol":"ul");for(const item of items){const li=el("li");li.append(item);x.append(li);}return x;};
const card=title=>{const x=el("article",undefined,"project");x.append(el("h3",title));return x;};
const opt=(select,entries)=>{select.replaceChildren(new Option("全部",""));for(const [value,label] of entries)select.add(new Option(label,value));};
const button=(label,fn,id)=>{const x=el("button",label);x.type="button";if(id)x.id=id;x.addEventListener("click",fn);return x;};
const named=(x,context)=>{x.setAttribute("aria-label",x.textContent+" · "+context);return x;};
const chapterLabel=v=>v.hostname+v.pathname.replace(/\/$/,"")+v.search+v.hash;
const safeURL=u=>{const v=new URL(u);if(v.protocol!=="https:"||v.username||v.password)throw Error("Invalid resource URL");return v.href;};
const resourceLink=r=>link(r.title,safeURL(r.resolved_url||r.requested_url));
const nodeHref=id=>"#node-"+id;
const labFiles={"practice.digital-logic.full-adder":"lab-digital-v07.py","practice.digital-logic.mod3":"lab-digital-v07.py","practice.digital-logic.dff-edge":"lab-digital-v08.py","practice.digital-logic.setup-hold":"lab-digital-v08.py","practice.digital-logic.mod3-recovery":"lab-digital-v08.py","practice.net.udp.intro":"lab-network-v02.py","practice.net.http.intro":"lab-network-v02.py","practice.net.link.intro":"lab-network-v02.py","practice.net.dns.cache":"lab-network-v03.py","practice.net.ethernet.learning":"lab-network-v03.py","practice.net.congestion.window":"lab-network-v03.py","practice.digital-logic.nand-xor":"lab-foundations-v012.js","practice.net.layering.tags":"lab-foundations-v012.js","practice.net.reliability.stopwait":"lab-foundations-v012.js","practice.net.tcp.cumulative-ack":"lab-foundations-v012.js","practice.net.forwarding.longest-prefix":"lab-foundations-v012.js","practice.net.layering.demux":"lab-systems-v013.js","practice.net.forwarding.ttl":"lab-systems-v013.js","practice.arch.encoding.addi-roundtrip":"lab-systems-v011.py","practice.os.paging.translate":"lab-systems-v011.py","practice.os.files.redo-crash":"lab-systems-v011.py","practice.net.routing.spf":"lab-systems-v013.js","practice.os.paging.tlb-lru":"lab-arch-tlb-v015.js","practice.arch.datapath.alu-add-sub":"lab-arch-tlb-v015.js","practice.arch.single-cycle.edge-commit":"lab-arch-tlb-v015.js","practice.representation.fixed-width":"lab-foundations-v016.js","practice.control.even-sum":"lab-foundations-v016.js","practice.bits.flags":"lab-foundations-v016.js","practice.isa.register-trace":"lab-foundations-v016.js","practice.address-space.relocation":"lab-foundations-v016.js","practice.arch.pipeline.ex-schedule":"lab-arch-v017.js","practice.arch.cache.direct-trace":"lab-arch-v017.js","practice.os.files.sync-replace":"lab-file-sync-v017.py","practice.os.process.state-trace":"lab-os-v018.js","practice.os.scheduling.fcfs-rr":"lab-os-v018.js","practice.os.concurrency.interleavings":"lab-os-v018.js","practice.arch.pipeline.branch-flush":"lab-control-sync-v019.js","practice.os.process.fork-wait":"lab-process-v019.py","practice.os.concurrency.condition-recheck":"lab-control-sync-v019.js","practice.os.concurrency.deadlock-order":"lab-control-sync-v019.js","practice.os.scheduling.mlfq-two-level":"lab-os-policy-v020.js","practice.os.paging.frame-replacement":"lab-os-policy-v020.js","practice.os.process.exec-image":"lab-os-api-v021.py","practice.os.concurrency.condition-live":"lab-os-api-v021.py","practice.os.paging.dirty-writeback":"lab-vm-http-v022.js","practice.net.http.chunked-body":"lab-vm-http-v022.js","practice.os.paging.clock":"lab-os-v023.js","practice.os.process.cow-page":"lab-os-v023.js","practice.os.files.shared-offset":"lab-files-http-v024.py","practice.net.http.persistent-live":"lab-files-http-v024.py","practice.os.files.inode-links":"lab-files-v025.py","practice.os.files.indirect-blocks":"lab-files-v025.py","practice.net.tcp.framing-half-close":"lab-tcp-v026.py","practice.net.forwarding.cidr-subnet":"lab-ipv4-v027.py","practice.net.forwarding.icmp-feedback":"lab-ipv4-v027.py","practice.net.link.ipv6-ndp":"lab-ndp-v028.py","practice.net.forwarding.mtu-pmtud":"lab-mtu-v029.py","practice.net.congestion.slow-start-timeout":"lab-congestion-v030.py","practice.programming.functions.fare":"lab-programming-v031.js","practice.programming.collections.frequency":"lab-programming-v031.js","practice.programming.recursion.triangular":"lab-programming-v031.js","practice.programming.complexity.count":"lab-programming-v031.js"};
async function boot(){
  const response=await fetch("./catalog.json");
  if(!response.ok)throw Error("Catalog request failed");
  const catalog=await response.json();
  if(!["candidate","reviewed"].includes(catalog.status))throw Error("Unsupported catalog status");
  const nodes=new Map(catalog.nodes.map(n=>[n.id,n])),resources=new Map(catalog.resources.map(r=>[r.id,r]));
  const nodeLink=id=>link(nodes.get(id).title,nodeHref(id));
  let store=null;
  try{store=progress.open(localStorage,storageKey,catalog,navigator.locks);}catch(e){notice("无法读取本地进度。原记录未覆盖。");}
  const snapshot=()=>store?store.snapshot():progress.empty();
  const canWrite=()=>!!store?.writable;
  if(store&&!canWrite())notice("此浏览器暂不支持进度写入，仍可查看和导出记录。");
  const act=async(fn,render,focus,success="进度已保存。")=>{
    if(!canWrite())return;
    try{await fn();render();if(focus&&document.activeElement!==$(focus))$(focus)?.focus();notice(success);}
    catch(e){notice("保存未完成："+e.message);}
  };
  function renderRoadmap(){
    $("routes").replaceChildren();
    for(const route of catalog.routes){
      const x=el("article",undefined,"route");x.append(el("h3",route.title),list(route.node_refs.map(nodeLink),true));$("routes").append(x);
    }
  }
  const nodeViews=new Map(),practiceViews=new Map(),reviewViews=new Map();
  const setText=(element,value)=>{if(element.textContent!==value)element.textContent=value;};
  function renderNodes(){
    const state=snapshot();
    for(const node of catalog.nodes){
      const missing=node.required.filter(id=>state.nodes[id]?.status!=="completed");
      const missingText=missing.length?"尚未完成的硬先修："+missing.map(id=>nodes.get(id).title).join("、"):"";
      const value=state.nodes[node.id]?.status||"";
      const existing=nodeViews.get(node.id);
      if(existing){
        if(existing.status.value!==value)existing.status.value=value;
        setText(existing.missing,missingText);
        if(missingText&&!existing.missing.isConnected)existing.x.insertBefore(existing.missing,existing.actions);
        if(!missingText&&existing.missing.isConnected)existing.missing.remove();
        continue;
      }
      const x=card(node.title);x.id="node-"+node.id;x.tabIndex=-1;
      x.append(list(node.objectives.map(t=>el("span",t))),el("p","核心概念："+node.concepts.join(" · "),"muted"));
      for(const [label,refs] of [["硬先修",node.required],["建议先修",node.suggested],["后续",node.next_refs]]){
        if(refs.length)x.append(el("p",label),list(refs.map(nodeLink)));
      }
      for(const note of node.next_notes)x.append(el("p",note,"muted"));
      if(node.resource_refs.length){x.append(el("p","学习资料"),list(node.resource_refs.map(ref=>{const span=el("span",ref.role==="primary"?"主线 · ":"辅助 · ");span.append(resourceLink(resources.get(ref.resource_id)));return span;})));}
      const chapterURLs=[...new Set([...node.practice,...node.review].flatMap(item=>item.sources))];
      if(chapterURLs.length)x.append(el("p","章节与规范"),list(chapterURLs.map(u=>{const v=new URL(safeURL(u));return link(chapterLabel(v),v.href);})));
      const missingView=el("p",missingText,"muted");if(missingText)x.append(missingView);
      const status=el("select");status.id="status-"+node.id;status.setAttribute("aria-label",node.title+"学习状态");
      status.add(new Option("未开始",""));status.add(new Option("学习中","learning"));status.add(new Option("已完成","completed"));status.value=state.nodes[node.id]?.status||"";
      const save=button("保存状态",()=>{
        const value=status.value,label=status.selectedOptions[0].textContent;
        return act(()=>store.node(node.id,value),()=>{renderNodes();renderProgress();},save.id,
          "进度已保存："+node.title+" · "+label+"。");
      },"save-"+node.id);
      named(save,node.title);save.disabled=!canWrite();
      const actions=el("div",undefined,"actions");actions.append(status,save);x.append(actions);$("nodes").append(x);
      nodeViews.set(node.id,{x,status,missing:missingView,actions});
    }
  }
  const facet=key=>[...new Set(catalog.resources.map(r=>r[key]).filter(Boolean))].sort().map(v=>[v,labels[v]||v]);
  opt($("type"),facet("type"));opt($("language"),facet("language"));opt($("difficulty"),facet("difficulty"));
  opt($("scene"),["audio_only","audio_b","screen_required","focused_reading","hands_on","bite_sized","systematic"].map(v=>[v,labels[v]]));
  opt($("topic"),catalog.nodes.map(n=>[n.id,n.title]));opt($("route-filter"),catalog.routes.map(r=>[r.id,r.title]));
  function renderLibrary(){
    const q=$("query").value.trim().toLocaleLowerCase(),scene=$("scene").value,topic=$("topic").value,route=$("route-filter").value;
    const routeNodes=route?new Set(catalog.routes.find(r=>r.id===route).node_refs):null;
    const result=catalog.resources.filter(r=>{
      const related=catalog.nodes.filter(n=>n.resource_refs.some(ref=>ref.resource_id===r.id));
      if(topic&&!related.some(n=>n.id===topic))return false;
      if(routeNodes&&!related.some(n=>routeNodes.has(n.id)))return false;
      if(["type","language","difficulty"].some(k=>$(k).value&&$(k).value!==r[k]))return false;
      if(scene==="audio_only"&&!(r.audio_grade==="A"&&r.scenes.includes(scene)))return false;
      if(scene==="audio_b"&&r.audio_grade!=="B")return false;
      if(scene&&!["audio_only","audio_b"].includes(scene)&&!r.scenes.includes(scene))return false;
      return !q||[r.title,r.institution,...(r.authors||[]),...related.map(n=>n.title)].filter(Boolean).join(" ").toLocaleLowerCase().includes(q);
    });
    $("resources").replaceChildren();$("resource-count").textContent=result.length+" 份资料";
    if(!result.length)$("resources").append(el("p","没有符合当前条件的资料。"));
    for(const r of result){
      const x=card(r.title);x.append(el("p",[labels[r.type],r.language,r.difficulty,r.fee].filter(Boolean).join(" · "),"muted"),el("p",r.recommendation||""));
      x.append(el("p",r.scenes.map(s=>labels[s]).join(" · "),"muted"));
      if(r.audio_grade==="B")x.append(el("p","部分需要画面","muted"));
      if(r.authors?.length||r.institution)x.append(el("p",[...(r.authors||[]),r.institution].filter(Boolean).join(" · "),"muted"));
      if(r.observed_version||r.duration_minutes)x.append(el("p",[r.observed_version,r.duration_minutes?`${r.duration_minutes} 分钟`:null].filter(Boolean).join(" · "),"muted"));
      x.append(resourceLink(r));const related=catalog.nodes.filter(n=>n.resource_refs.some(ref=>ref.resource_id===r.id));x.append(list(related.map(n=>nodeLink(n.id))));$("resources").append(x);
    }
  }
  $("filters").addEventListener("submit",e=>e.preventDefault());
  $("filters").addEventListener("input",renderLibrary);
  // Native reset applies control defaults after dispatch; render in the next task.
  $("filters").addEventListener("reset",()=>setTimeout(renderLibrary,0));
  function renderPractice(){
    const state=snapshot();
    for(const n of catalog.nodes)for(const p of n.practice){
      const completed=!!state.practice[p.id],label=completed?"取消完成":"标记完成";
      const existing=practiceViews.get(p.id);
      if(existing){
        if(existing.textContent!==label){existing.textContent=label;named(existing,p.title);}
        continue;
      }
      const x=card(p.title);x.append(nodeLink(n.id),el("p",p.prompt),el("p","完成标准"),list(p.completion_criteria.map(t=>el("span",t))));
      const reveal=el("details");reveal.append(named(el("summary","核对答案与验证脚本"),p.title),el("p",p.solution,"answer"));
      if(labFiles[p.id]){const run=link("下载原创 "+(labFiles[p.id].endsWith(".js")?"JavaScript":"Python")+" 验证脚本","./"+labFiles[p.id]);run.download=labFiles[p.id];reveal.append(run);}
      reveal.append(list(p.sources.map((u,i)=>named(link("来源 "+(i+1),safeURL(u)),p.title))));x.append(reveal);
      const complete=button(label,()=>act(()=>store.practice(p.id,!snapshot().practice[p.id]),()=>{renderPractice();renderProgress();},"done-"+p.id),"done-"+p.id);
      named(complete,p.title);complete.disabled=!canWrite();x.append(complete);$("labs").append(x);practiceViews.set(p.id,complete);
    }
  }
  function renderProgress(){
    const s=snapshot(),completed=Object.values(s.nodes).filter(n=>n.status==="completed").length,total=catalog.nodes.length;
    const labTotal=catalog.nodes.reduce((sum,n)=>sum+n.practice.length,0);
    const reviewTotal=catalog.nodes.reduce((sum,n)=>sum+n.review.length,0);
    const summary=$("summary");
    if(!summary.children.length){
      const meter=el("progress",undefined,"progress-meter");meter.max=total||1;meter.setAttribute("aria-label","知识点完成进度");
      summary.append(el("h3"),meter,el("p"));
    }
    const [heading,meter,detail]=summary.children;
    setText(heading,completed+" / "+total+" 知识点已完成");
    if(meter.value!==completed)meter.value=completed;
    setText(detail,"实践 "+Object.keys(s.practice).length+" / "+labTotal+" · 已复习 "+Object.keys(s.review).length+" / "+reviewTotal);
  }
  const noDue=el("p","当前没有到期题目。");
  function renderReview(){
    const s=snapshot(),container=$("cards"),dueOnly=$("due-only").checked;
    const visible=[];
    for(const n of catalog.nodes)for(const q of n.review){
      const record=s.review[q.id],show=!dueOnly||progress.due(record);
      const dueText=record?"下次复习："+new Date(record.due).toLocaleString():"尚未复习";
      const existing=reviewViews.get(q.id);
      if(existing){
        setText(existing.date,dueText);
        if(show)visible.push(existing.x);
        else if(existing.x.isConnected){
          if(existing.x.contains(document.activeElement))$("due-only").focus();
          existing.x.remove();
        }
        continue;
      }
      if(!show)continue;
      const x=card(n.title),date=el("p",dueText,"muted");x.append(el("p",q.prompt),date);
      const reveal=el("details");reveal.append(named(el("summary","回忆后查看答案"),q.prompt),el("p",q.answer,"answer"));
      const actions=el("div",undefined,"actions");
      for(const [label,correct] of [["没想起来",false],["独立答对",true]]){
        const b=button(label,()=>act(()=>store.review(q.id,correct),()=>{renderReview();renderProgress();},"due-only"));named(b,q.prompt);b.disabled=!canWrite();actions.append(b);
      }
      reveal.append(actions);x.append(reveal);reviewViews.set(q.id,{x,date});visible.push(x);
    }
    if(visible.length)noDue.remove();
    else if(!noDue.isConnected)container.append(noDue);
    let cursor=container.firstElementChild;
    for(const x of visible){
      if(x===cursor)cursor=cursor.nextElementSibling;
      else container.insertBefore(x,cursor);
    }
  }
  $("due-only").addEventListener("change",renderReview);
  $("export").disabled=!store;$("import").disabled=!canWrite();
  $("export").addEventListener("click",()=>{try{const url=URL.createObjectURL(new Blob([store.exportText()],{type:"application/json"}));const a=link("下载",url);a.download="cs-progress.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(err){notice("导出未完成："+err.message);}});
  $("import").addEventListener("change",async e=>{const f=e.target.files[0];if(!f)return;try{if(f.size>progress.maxBytes)throw Error("文件过大");const expected=store.token();const value=await f.text();await store.replace(value,expected);renderNodes();renderPractice();renderProgress();renderReview();notice("进度已导入。");}catch(err){notice("导入未完成，原进度保留："+err.message);}finally{e.target.value="";}});
  window.addEventListener("storage",e=>{if(e.storageArea!==localStorage||(e.key!==storageKey&&e.key!==null))return;try{renderNodes();renderPractice();renderProgress();renderReview();notice("进度已同步。");}catch(err){notice("无法同步本地进度："+err.message);}});
  renderRoadmap();renderNodes();renderLibrary();renderPractice();renderProgress();renderReview();
}
boot().catch(e=>notice("学习数据暂时无法加载："+e.message));
