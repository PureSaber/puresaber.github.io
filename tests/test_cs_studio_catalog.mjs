import {readFileSync,existsSync} from "node:fs";
const root=new URL("../learn/computer-science/studio/",import.meta.url);
const catalog=JSON.parse(readFileSync(new URL("catalog.json",root),"utf8"));
const studio=readFileSync(new URL("studio.mjs",root),"utf8");
const args=process.argv.slice(2);
if(args.length && (args.length!==1 || args[0]!=="--reviewed-rehearsal"))throw Error("Unknown catalog test argument");
const count=check(catalog,studio,file=>existsSync(new URL(file,root)),args.length?"reviewed":"candidate");
console.log(count+" catalog integration checks PASS");
function check(catalog,studio,exists,expectedStatus){
  let count=0;
  const ok=(condition,label)=>{if(!condition)throw Error(label);count++;};
  const unique=(items,label)=>ok(new Set(items).size===items.length,label);
  const nodes=new Map(catalog.nodes.map(n=>[n.id,n])),res=new Map(catalog.resources.map(r=>[r.id,r]));
  unique(catalog.nodes.map(n=>n.id),"node IDs");
  unique(catalog.resources.map(r=>r.id),"resource IDs");
  unique(catalog.routes.map(r=>r.id),"route IDs");
  unique(catalog.resources.map(r=>r.resolved_url||r.requested_url),"canonical resource URL");
  unique(catalog.nodes.flatMap(n=>[...n.practice,...n.review].map(p=>p.id)),"learning item IDs");
  const labFiles=JSON.parse(studio.match(/const labFiles=(\{[^\n]+\});/)[1]);
  const livePractice=new Set(catalog.nodes.flatMap(n=>n.practice.map(p=>p.id)));
  for(const [id,file] of Object.entries(labFiles)){ok(livePractice.has(id),"mapped practice "+id);ok(exists(file),"lab exists "+file);}
  for(const n of catalog.nodes){
    ok(n.objectives.length&&n.concepts.length,"node content "+n.id);
    ok([...n.required,...n.suggested,...n.next_refs].every(id=>nodes.has(id)&&id!==n.id),"node refs "+n.id);
    ok(n.resource_refs.every(r=>res.has(r.resource_id)),"resource refs "+n.id);
    for(const p of n.practice)ok(labFiles[p.id]&&exists(labFiles[p.id]),"runnable practice "+p.id);
  }
  ok(Object.values(labFiles).every(file=>/\.(?:py|js)$/.test(file)),"supported lab extensions");
  ok(studio.includes('endsWith(".js")?"JavaScript":"Python"'),"language-specific download label");
  for(const id of ["practice.digital-logic.nand-xor","practice.net.layering.tags","practice.net.reliability.stopwait","practice.net.tcp.cumulative-ack","practice.net.forwarding.longest-prefix"])ok(labFiles[id]==="lab-foundations-v012.js","foundation lab mapping "+id);
  for(const id of ["review.net.layering.tags","review.net.reliability.stopwait","review.net.tcp.cumulative-ack","review.net.forwarding.longest-prefix"])ok(catalog.nodes.some(n=>n.review.some(q=>q.id===id)),"foundation review "+id);
  ok(catalog.nodes.find(n=>n.id==="cs.digital-logic.gates").review.some(q=>q.id==="review.digital-logic.gates"),"original gate review retained");
  const visited=new Set(),active=new Set();
  function visit(id){if(active.has(id))throw Error("hard cycle "+id);if(visited.has(id))return;active.add(id);for(const p of nodes.get(id).required)visit(p);active.delete(id);visited.add(id);}
  for(const id of nodes.keys())visit(id);
  ok(visited.size===nodes.size,"hard DAG");
  for(const r of catalog.routes){const order=new Map(r.node_refs.map((id,i)=>[id,i]));unique(r.node_refs,"route unique "+r.id);ok(r.node_refs.every(id=>nodes.has(id)&&nodes.get(id).required.every(p=>order.has(p)&&order.get(p)<order.get(id))),"route topo "+r.id);}
  ok(catalog.resources.every(r=>!r.scenes.includes("audio_only")||r.audio_grade==="A"),"A-only");
  ok(catalog.resources.filter(r=>r.id.startsWith("res.ietf.")||r.id=== "res.dordal.networks.2.0.11").every(r=>r.audio_grade==="U"),"network source audio U");
  // V-017-01: the public exercise gives concrete input, not the expected output.
  const practiceById=new Map(catalog.nodes.flatMap(n=>n.practice.map(p=>[p.id,p])));
  for(const [id,input,answer] of [
    ["practice.net.layering.tags","[0,255]","[3,2,1,65]"],
    ["practice.net.reliability.stopwait","首个ACK丢失","[0,0,1]"],
    ["practice.net.tcp.cumulative-ack","(107,H)","ABCDEFGH"],
    ["practice.net.forwarding.longest-prefix","192.0.2.130/32","A、B、C、B、D"],
    ["practice.net.layering.demux","(UDP,8000,[])","[[1,2],[],[4]]"],
    ["practice.net.forwarding.ttl","TTL=4","A,B,A,B/到期/0"]
  ]){
    const p=practiceById.get(id);
    ok(p&&p.prompt.includes(input),"self-contained prompt "+id);
    ok(![p.prompt,...p.completion_criteria].join(" ").includes(answer),"answer not shown in prompt or criteria "+id);
    ok(p.solution.includes(answer),"answer retained "+id);
  }
  for(const id of ["practice.net.layering.demux","practice.net.forwarding.ttl"])ok(labFiles[id]==="lab-systems-v013.js","systems lab mapping "+id);
  ok(studio.includes('reveal.append(named(el("summary","核对答案与验证脚本"),p.title),el("p",p.solution,"answer"))'),"answer inside details");
  ok(studio.includes('run.download=labFiles[p.id];reveal.append(run)'),"script inside details");
  for(const [id,file] of [["practice.arch.encoding.addi-roundtrip","lab-systems-v011.py"],["practice.os.paging.translate","lab-systems-v011.py"],["practice.os.files.redo-crash","lab-systems-v011.py"],["practice.net.routing.spf","lab-systems-v013.js"]])ok(labFiles[id]===file,"system lab "+id);
  for(const [id,req] of [["cs.digital-logic.representation",[]],["cs.programming.control",[]],["cs.programming.bits",["cs.programming.control","cs.digital-logic.representation"]],["cs.arch.isa",["cs.digital-logic.representation"]],["cs.arch.encoding",["cs.arch.isa","cs.programming.bits"]],["cs.os.address-space",["cs.digital-logic.representation"]],["cs.os.paging",["cs.os.address-space"]],["cs.os.files",[]],["cs.net.routing",["cs.net.forwarding"]]])ok(JSON.stringify(nodes.get(id).required)===JSON.stringify(req),"research prerequisites "+id);
  for(const id of ["cs.arch.encoding","cs.os.paging","cs.os.files","cs.net.routing"])ok(nodes.get(id).practice.length&&nodes.get(id).review.length,"integrated practice and review "+id);
  for(const id of ["res.ostep.v1-10","res.cs50x.2026.w1"])ok(res.get(id).audio_grade==="U"&&!res.get(id).scenes.includes("audio_only"),"source audio U "+id);
  // V-019: reviewed TLB trace and CPU datapath/edge integration.
  for(const [id,req] of [["cs.arch.datapath",["cs.arch.isa","cs.digital-logic.combinational"]],["cs.arch.single-cycle",["cs.arch.datapath","cs.digital-logic.sequential","cs.digital-logic.timing"]]]) {
    ok(JSON.stringify(nodes.get(id).required)===JSON.stringify(req),"architecture hard prerequisites "+id);
    ok(nodes.get(id).practice.length===1&&nodes.get(id).review.length===1,"architecture learning items "+id);
    for(const p of req)ok(nodes.get(p).next_refs.includes(id),"architecture next link "+p+" "+id);
  }
  for(const id of ["practice.os.paging.tlb-lru","practice.arch.datapath.alu-add-sub","practice.arch.single-cycle.edge-commit"])ok(labFiles[id]==="lab-arch-tlb-v015.js","v015 lab mapping "+id);
  const tlb=practiceById.get("practice.os.paging.tlb-lru");
  ok(tlb.prompt.includes("序列三")&&tlb.solution.includes("LRU→MRU")&&tlb.solution.includes("累计1,2"),"TLB complete trace");
  ok(!tlb.prompt.includes("12288,12289")&&!tlb.completion_criteria.join(" ").includes("查表6次"),"TLB answer separated");
  ok(nodes.get("cs.os.paging").review.some(q=>q.id==="review.os.paging.tlb-miss"),"TLB review");
  for(const [id,next] of [["cs.net.layering",["cs.net.reliability","cs.net.forwarding"]],["cs.net.reliability",["cs.net.tcp"]],["cs.net.tcp",["cs.net.congestion"]]])ok(JSON.stringify(nodes.get(id).next_refs)===JSON.stringify(next),"network next navigation "+id);
  ok(res.get("res.cs50x.2026.w1").resolved_url==="https://cs50.harvard.edu/x/weeks/1/","CS50 resolved URL");
  // V-020: all current candidate nodes have active practice and review coverage.
  for(const n of catalog.nodes)ok(n.practice.length>0&&n.review.length>0,"learning coverage "+n.id);
  for(const [nodeId,practiceId,reviewId] of [["cs.digital-logic.representation","practice.representation.fixed-width","review.representation.signed"],["cs.programming.control","practice.control.even-sum","review.control.empty-loop"],["cs.programming.bits","practice.bits.flags","review.bits.clear"],["cs.arch.isa","practice.isa.register-trace","review.isa.zero"],["cs.os.address-space","practice.address-space.relocation","review.address-space.same-va"]]){
    const n=nodes.get(nodeId);
    ok(n.practice.some(p=>p.id===practiceId)&&n.review.some(q=>q.id===reviewId),"v016 item ownership "+nodeId);
    ok(labFiles[practiceId]==="lab-foundations-v016.js","v016 lab mapping "+practiceId);
  }
  ok(practiceById.get("practice.control.even-sum").completion_criteria.includes("正确处理 n=0 边界")&&!practiceById.get("practice.control.even-sum").completion_criteria.join(" ").includes("循环零次"),"V-020-01 control no answer cue");
  ok(practiceById.get("practice.isa.register-trace").completion_criteria.includes("区分源寄存器和目标寄存器，解释 x0 写入行为")&&!practiceById.get("practice.isa.register-trace").completion_criteria.join(" ").includes("x0 保持0"),"V-020-01 ISA no answer cue");
  // V-021: reviewed pipeline, cache and Linux persistence increment.
  for(const [nodeId,practiceId,reviewId,file] of [
    ["cs.arch.pipeline","practice.arch.pipeline.ex-schedule","review.arch.pipeline.load-use","lab-arch-v017.js"],
    ["cs.arch.cache","practice.arch.cache.direct-trace","review.arch.cache.same-index","lab-arch-v017.js"],
    ["cs.os.files","practice.os.files.sync-replace","review.os.files.directory-sync","lab-file-sync-v017.py"]
  ]){
    const n=nodes.get(nodeId);
    ok(n.practice.some(p=>p.id===practiceId)&&n.review.some(q=>q.id===reviewId),"v017 item ownership "+nodeId);
    ok(labFiles[practiceId]===file,"v017 mapping "+practiceId);
  }
  ok(JSON.stringify(nodes.get("cs.arch.pipeline").required)===JSON.stringify(["cs.arch.single-cycle"]),"pipeline hard edge");
  ok(JSON.stringify(nodes.get("cs.arch.cache").required)===JSON.stringify(["cs.digital-logic.representation"]),"cache hard edge");
  ok(nodes.get("cs.arch.single-cycle").next_refs.includes("cs.arch.pipeline")&&nodes.get("cs.digital-logic.representation").next_refs.includes("cs.arch.cache"),"v017 navigation");
  ok(practiceById.get("practice.arch.pipeline.ex-schedule").solution.includes("不构成同一程序的加速比"),"V-021-01 comparison scope");
  ok(practiceById.get("practice.os.files.sync-replace").solution.includes("不注入断电"),"sync experiment scope");
  ok(nodes.get("cs.os.files").practice.some(p=>p.id==="practice.os.files.redo-crash"),"retain redo lab");
  ok(res.get("res.berkeley.cs61c.notes").audio_grade==="U","v017 audio U");
  // V-022: reviewed process, scheduling and concurrency increment.
  for(const [nodeId,req,practiceId,reviewId] of [
    ["cs.os.process",[],"practice.os.process.state-trace","review.os.process.blocked"],
    ["cs.os.scheduling",["cs.os.process"],"practice.os.scheduling.fcfs-rr","review.os.scheduling.metrics"],
    ["cs.os.concurrency",["cs.os.process"],"practice.os.concurrency.interleavings","review.os.concurrency.lock-scope"]
  ]){
    const n=nodes.get(nodeId);
    ok(JSON.stringify(n.required)===JSON.stringify(req),"v018 hard edge "+nodeId);
    ok(n.practice.some(p=>p.id===practiceId)&&n.review.some(q=>q.id===reviewId),"v018 item ownership "+nodeId);
    ok(labFiles[practiceId]==="lab-os-v018.js","v018 lab mapping "+practiceId);
  }
  ok(JSON.stringify(nodes.get("cs.os.process").next_refs)===JSON.stringify(["cs.os.scheduling","cs.os.concurrency"]),"process next navigation");
  ok(nodes.get("cs.os.concurrency").suggested.includes("cs.os.address-space"),"concurrency recommended address space");
  ok(practiceById.get("practice.os.concurrency.interleavings").solution.includes("不是随机概率分布"),"interleaving scope");
  ok(practiceById.get("practice.os.scheduling.fcfs-rr").solution.includes("不是对所有负载的保证"),"scheduling scope");
  ok(res.get("res.ostep.v1-10").evidence.includes("R-008 v0.18 / V-022"),"v018 OSTEP evidence");
  // V-023: scoped DNS segment and reviewed control/synchronization practice.
  for(const [nodeId,practiceId,reviewId,file] of [["cs.arch.pipeline","practice.arch.pipeline.branch-flush","review.arch.pipeline.branch-flush","lab-control-sync-v019.js"],["cs.os.process","practice.os.process.fork-wait","review.os.process.fork-wait","lab-process-v019.py"],["cs.os.concurrency","practice.os.concurrency.condition-recheck","review.os.concurrency.condition-recheck","lab-control-sync-v019.js"],["cs.os.concurrency","practice.os.concurrency.deadlock-order","review.os.concurrency.deadlock-order","lab-control-sync-v019.js"]]){
    const n=nodes.get(nodeId);
    ok(n.practice.some(p=>p.id===practiceId)&&n.review.some(q=>q.id===reviewId),"v019 item ownership "+practiceId);
    ok(labFiles[practiceId]===file,"v019 lab mapping "+practiceId);
  }
  const dns=res.get("res.peterman.dns.2026-10-19");
  ok(dns.audio_grade==="U"&&!dns.scenes.includes("audio_only")&&dns.scenes.includes("focused_reading")&&dns.duration_minutes===3.9,"V-046-01 DNS transcript eligibility");
  ok(dns.title.includes("16:33–20:27")&&dns.observed_version.includes("16:33–20:27")&&dns.recommendation.includes("指定时间段的访谈转录"),"DNS segment scope");
  ok(dns.recommendation.includes("TTL是可缓存时长，不保证权威记录在此期间不变"),"V-023-01 TTL wording");
  ok(dns.audio_evidence.includes("不是实际音轨播放核验")&&dns.evidence.includes("playback not tested")&&dns.audio_evidence.includes("原A级"),"DNS evidence scope");
  ok(nodes.get("cs.net.dns").resource_refs.some(r=>r.resource_id===dns.id&&r.role==="supplementary"),"DNS supplemental");
  ok(catalog.resources.filter(r=>r.scenes.includes("audio_only")).length===0,"scoped audio catalog");
  ok(studio.includes('if(scene==="audio_only"&&!(r.audio_grade==="A"&&r.scenes.includes(scene)))'),"strict audio filter");
  ok(res.get("res.ostep.v1-10").evidence.includes("VERSION 1.20")&&res.get("res.ostep.v1-10").audio_grade==="U","OSTEP chapter version evidence");

  // V-024-01: reviewed policy labs and matching objectives.
  for(const [nodeId,practiceId,reviewId,terms] of [
    ["cs.os.scheduling","practice.os.scheduling.mlfq-two-level","review.os.scheduling.mlfq-accounting",["MLFQ","累计 CPU 配额","优先级提升"]],
    ["cs.os.paging","practice.os.paging.frame-replacement","review.os.paging.fifo-lru-hit",["物理页框","驻留集","缺页","FIFO","LRU","栈性质"]]
  ]){
    const n=nodes.get(nodeId);
    ok(n.practice.some(p=>p.id===practiceId)&&n.review.some(q=>q.id===reviewId),"v020 item ownership "+nodeId);
    ok(labFiles[practiceId]==="lab-os-policy-v020.js","v020 lab mapping "+nodeId);
    for(const term of terms)ok(n.concepts.includes(term),"v024 concept "+term);
    ok(n.objectives.length>=3&&n.objectives.some(o=>o.includes(terms[0])),"v024 learning objective "+nodeId);
    ok(n.next_notes.some(s=>s.includes(nodeId.endsWith("paging")?"第22章":"第8章")),"v024 chapter navigation "+nodeId);
  }
  ok(nodes.get("cs.os.paging").objectives.some(o=>o.includes("TLB 未命中")&&o.includes("权限异常")),"v024 distinguish faults and TLB");
  ok(nodes.get("cs.os.scheduling").objectives.some(o=>o.includes("累计配额")&&o.includes("主动让出")),"v024 accounting objective");
  ok(practiceById.get("practice.os.paging.frame-replacement").solution.includes("本例不展示异常"),"page model scope");
  ok(practiceById.get("practice.os.scheduling.mlfq-two-level").solution.includes("没有实现提升"),"MLFQ model scope");
  ok(res.get("res.ostep.v1-10").evidence.includes("R-008 v0.20")&&res.get("res.ostep.v1-10").audio_grade==="U","policy chapter evidence");

  // V-025-01: real API practice, revised criteria, and chapter navigation.
  for(const [nodeId,practiceId,reviewId,terms,chapter,forbidden] of [
    ["cs.os.process","practice.os.process.exec-image","review.os.process.exec-image",["execve","PID","argv"],"第5章",["hello","new","17","unreachable"]],
    ["cs.os.concurrency","practice.os.concurrency.condition-live","review.os.concurrency.condition-live",["条件变量","共享谓词","重新获取锁"],"第30章",["42","列表为空","仍等待"]]
  ]){
    const n=nodes.get(nodeId),p=practiceById.get(practiceId);
    ok(n.practice.some(x=>x.id===practiceId)&&n.review.some(q=>q.id===reviewId),"v021 ownership "+nodeId);
    ok(labFiles[practiceId]==="lab-os-api-v021.py","v021 mapping "+nodeId);
    ok(terms.every(x=>n.concepts.includes(x)),"v021 concepts "+nodeId);
    ok(n.objectives.some(o=>o.includes(terms[0])),"v021 objectives "+nodeId);
    ok(n.next_notes.some(o=>o.includes(chapter)),"v021 chapter "+nodeId);
    ok(forbidden.every(x=>!p.completion_criteria.join(" ").includes(x)),"V-025-01 criteria "+nodeId);
    ok(p.solution.length>0&&p.sources.some(x=>x.startsWith("https://docs.python.org/3.13/")),"v021 API source "+nodeId);
  }
  ok(res.get("res.ostep.v1-10").evidence.includes("R-008 v0.21 / V-025"),"v021 evidence");

  // V-026 / V-026-01: reviewed paging and HTTP models, with explicit scope.
  for(const [nodeId,practiceId,reviewId,terms,chapter] of [
    ["cs.os.paging","practice.os.paging.dirty-writeback","review.os.paging.dirty-writeback",["present bit","后备存储","脏位","写回"],"第21章"],
    ["cs.net.http","practice.net.http.chunked-body","review.net.http.chunked-end",["Transfer-Encoding","chunked","CRLF","终止块"],"RFC 9112"]
  ]){
    const n=nodes.get(nodeId);
    ok(n.practice.some(p=>p.id===practiceId)&&n.review.some(q=>q.id===reviewId),"v022 ownership "+nodeId);
    ok(labFiles[practiceId]==="lab-vm-http-v022.js","v022 mapping "+nodeId);
    ok(terms.every(t=>n.concepts.includes(t)),"v022 concepts "+nodeId);
    ok(n.next_notes.some(s=>s.includes(chapter)),"v022 reading "+nodeId);
  }
  ok(nodes.get("cs.os.paging").objectives.some(o=>o.includes("脏页写回")&&o.includes("重新读取")),"paging learning objective");
  ok(nodes.get("cs.net.http").objectives.some(o=>o.includes("十六进制长度")&&o.includes("终止空行")),"chunked learning objective");
  ok(nodes.get("cs.net.http").next_notes.some(o=>o.includes("Content-Length 与 chunked"))&&!nodes.get("cs.net.http").next_notes.some(o=>o.includes("普通有长度响应体")),"V-026-01 current scope");
  ok(practiceById.get("practice.net.http.chunked-body").solution.includes("该标签只表示脚本拒绝处理")&&practiceById.get("practice.net.http.chunked-body").solution.includes("合法语法的 trailer"),"V-026-01 distinction");
  ok(res.get("res.ostep.v1-10").evidence.includes("R-008 v0.22")&&res.get("res.ietf.rfc9112").evidence.includes("V-026-01"),"v022 evidence");
  // V-027: reviewed Clock and COW models, preserve existing prerequisites.
  for(const [nodeId,practiceId,reviewId,terms,chapter] of [
    ["cs.os.paging","practice.os.paging.clock","review.os.paging.clock-bit",["Clock","引用位","second chance"],"§22.8"],
    ["cs.os.process","practice.os.process.cow-page","review.os.process.cow-isolation",["写时复制（COW）","写保护故障","物理页引用计数"],"MIT 6.1810"]
  ]){
    const n=nodes.get(nodeId);
    ok(n.practice.some(p=>p.id===practiceId)&&n.review.some(q=>q.id===reviewId),"v023 ownership "+nodeId);
    ok(labFiles[practiceId]==="lab-os-v023.js","v023 mapping "+nodeId);
    ok(terms.every(t=>n.concepts.includes(t)),"v023 concepts "+nodeId);
    ok(n.next_notes.some(s=>s.includes(chapter)),"v023 reading "+nodeId);
  }
  ok(nodes.get("cs.os.paging").objectives.some(o=>o.includes("Clock")&&o.includes("精确LRU")),"Clock objective");
  ok(nodes.get("cs.os.process").objectives.some(o=>o.includes("写时复制")&&o.includes("引用数")),"COW objective");
  ok(nodes.get("cs.os.process").next_notes.some(o=>o.includes("建议先完成分页节点的页表基础，再学习写时复制")&&o.includes("MIT 6.1810")),"COW recommended reading");
  ok(practiceById.get("practice.os.process.cow-page").solution.includes("原本只读页不能借COW变可写"),"COW original read-only distinction");
  ok(practiceById.get("practice.os.paging.clock").solution.includes("非精确访问时间顺序"),"Clock approximation");
  ok(res.get("res.ostep.v1-10").evidence.includes("R-008 v0.23")&&res.get("res.ostep.v1-10").audio_grade==="U","v023 evidence");
  // V-028: real file API and HTTP persistence, learner-facing COW navigation.
  for(const [nodeId,practiceId,reviewId,terms,chapter] of [
    ["cs.os.files","practice.os.files.shared-offset","review.os.files.shared-offset",["文件描述符","打开文件描述（open file description）","dup","lseek"],"第39章"],
    ["cs.net.http","practice.net.http.persistent-live","review.net.http.persistence",["持久连接","Connection: close","连接复用","完整消费响应体"],"§9.3"]
  ]){
    const n=nodes.get(nodeId);
    ok(n.practice.some(p=>p.id===practiceId)&&n.review.some(q=>q.id===reviewId),"v024 ownership "+nodeId);
    ok(labFiles[practiceId]==="lab-files-http-v024.py","v024 mapping "+nodeId);
    ok(terms.every(x=>n.concepts.includes(x)),"v024 concepts "+nodeId);
    ok(n.next_notes.some(s=>s.includes(chapter)),"v024 chapter "+nodeId);
  }
  ok(nodes.get("cs.os.files").objectives.some(o=>o.includes("共享和独立偏移")),"file API objective");
  ok(nodes.get("cs.net.http").objectives.some(o=>o.includes("TCP连接次数")),"HTTP persistence objective");
  ok(practiceById.get("practice.os.files.shared-offset").solution.includes("偏移有两份"),"file offset semantics");
  ok(practiceById.get("practice.net.http.persistent-live").solution.includes("无流水线"),"HTTP scope");
  ok(JSON.stringify(nodes.get("cs.os.process").required)==="[]"&&JSON.stringify(nodes.get("cs.os.process").suggested)==="[]","V-028-01 process edges unchanged");
  ok(!nodes.get("cs.os.process").next_notes.some(s=>s.includes("不新增硬边")),"V-028-01 learner wording");
  ok(res.get("res.ostep.v1-10").evidence.includes("R-008 v0.24")&&res.get("res.ietf.rfc9112").evidence.includes("R-008 v0.24"),"v024 evidence");
  // V-029: real link lifecycle and bounded inode addressing.
  const fileNode=nodes.get("cs.os.files");
  for(const id of ["inode-links","indirect-blocks"]){
    const p=practiceById.get("practice.os.files."+id);
    ok(fileNode.practice.some(x=>x.id===p?.id)&&fileNode.review.some(x=>x.id==="review.os.files."+id),"v025 ownership "+id);
    ok(labFiles[p.id]==="lab-files-v025.py","v025 download "+id);
    ok(p.sources.every(x=>x.startsWith("https://")),"v025 sources "+id);
  }
  ok(["inode","目录项","硬链接","符号链接","链接计数","数据块","直接指针","一级间接指针","文件长度与寻址容量"].every(t=>fileNode.concepts.includes(t)),"v025 file concepts");
  ok(fileNode.objectives.some(o=>o.includes("inode 身份"))&&fileNode.objectives.some(o=>o.includes("寻址容量")),"v025 objectives");
  ok(fileNode.next_notes.some(s=>s.includes("第40章")&&s.includes("file-implementation.pdf")),"v025 chapter");
  ok(practiceById.get("practice.os.files.inode-links").solution.includes("不测实际磁盘空间回收时间"),"link lifecycle scope");
  ok(practiceById.get("practice.os.files.indirect-blocks").solution.includes("不是 ext4 真实格式"),"inode model scope");
  ok(fileNode.review.find(q=>q.id==="review.os.files.indirect-blocks").answer.includes("1216"),"inode review capacity");
  ok(res.get("res.ostep.v1-10").evidence.includes("R-008 v0.25")&&res.get("res.ostep.v1-10").audio_grade==="U","v025 evidence");
  // V-030: verified TCP framing, a single RFC resource shared by two nodes.
  const tcp=nodes.get("cs.net.tcp"), rel=nodes.get("cs.net.reliability"), rfc=res.get("res.ietf.rfc9293");
  ok(tcp.practice.some(p=>p.id==="practice.net.tcp.framing-half-close")&&tcp.review.some(q=>q.id==="review.net.tcp.framing-half-close"),"v026 TCP ownership");
  ok(labFiles["practice.net.tcp.framing-half-close"]==="lab-tcp-v026.py","v026 TCP download");
  ok(["应用层长度前缀","短读与循环读取","零长度应用记录","有序流结束（EOF）","半关闭（SHUT_WR）"].every(t=>tcp.concepts.includes(t)),"v026 TCP concepts");
  ok(tcp.objectives.some(o=>o.includes("半关闭后的反向通信")),"v026 TCP objective");
  ok(tcp.next_notes.some(o=>o.includes("RFC 9293")&&o.includes("HTTP消息分帧")),"v026 reading");
  ok(practiceById.get("practice.net.tcp.framing-half-close").solution.includes("不代表观测到的TCP报文边界"),"v026 short read scope");
  ok(rfc.audio_grade==="U"&&!rfc.scenes.includes("audio_only")&&rfc.duration_minutes===null,"v026 RFC audio and unknown duration");
  ok([tcp,rel].every(n=>n.resource_refs.some(r=>r.resource_id===rfc.id&&r.role==="supplementary")&&n.resource_refs.some(r=>r.resource_id==="res.stanford.cs144.2026fall"&&r.role==="primary")),"v026 shared RFC and main course");
  ok(catalog.resources.filter(r=>r.resolved_url===rfc.resolved_url).length===1,"v026 canonical RFC");
  ok(JSON.stringify(tcp.required)===JSON.stringify(["cs.net.reliability"])&&tcp.suggested.length===0,"v026 unchanged prerequisites");

  // V-031: reviewed IPv4 models; corrected CIDR source awaits independent re-review.
  const fwd=nodes.get("cs.net.forwarding");
  for(const id of ["cidr-subnet","icmp-feedback"]){
    const pid="practice.net.forwarding."+id;
    ok(fwd.practice.some(p=>p.id===pid)&&fwd.review.some(q=>q.id==="review.net.forwarding."+id),"v027 ownership "+id);
    ok(labFiles[pid]==="lab-ipv4-v027.py","v027 download "+id);
  }
  ok(fwd.next_notes.some(s=>s.includes("16–31")&&s.includes("32–63")),"V-031-01 explicit erratum");
  for(const v of [...fwd.practice,...fwd.review])ok(!v.sources.includes("https://intronetworks.cs.luc.edu/current2/ComputerNetworks/ipv4.html"),"V-031-01 precise source "+v.id);
  ok(practiceById.get("practice.net.forwarding.cidr-subnet").sources.includes("https://www.rfc-editor.org/rfc/rfc3021.html#section-2.1"),"point-to-point source");
  for(const id of ["res.ietf.rfc4632","res.ietf.rfc1812"]){
    ok(res.get(id).audio_grade==="U"&&res.get(id).duration_minutes===null,"v027 resource "+id);
    ok(fwd.resource_refs.some(r=>r.resource_id===id&&r.role==="supplementary"),"v027 reference "+id);
  }
  ok(JSON.stringify(fwd.required)===JSON.stringify(["cs.net.layering"])&&fwd.suggested.length===0,"v027 edges unchanged");
  // V-032 / V-032-01: reviewed IPv6 ND model and learner-facing title.
  const nd=nodes.get("cs.net.link"), ndRes=res.get("res.ietf.rfc4861");
  ok(nd.title==="数据链路层与邻居发现（ARP / ND）","v028 title");
  ok(nd.next_notes[0]==="先学习以太网帧与交换机，再比较 IPv4 ARP 和 IPv6 邻居发现的地址解析过程。","v028 updated reading");
  ok(nd.next_notes.some(s=>s.includes("不由本机IPv6地址自动推出")),"v028 preserve new note");
  ok(nd.practice.some(p=>p.id==="practice.net.link.ipv6-ndp")&&nd.review.some(q=>q.id==="review.net.link.ipv6-ndp"),"v028 items");
  ok(labFiles["practice.net.link.ipv6-ndp"]==="lab-ndp-v028.py","v028 download");
  ok(nd.objectives.some(o=>o.includes("请求节点组播地址"))&&nd.concepts.includes("solicited-node multicast"),"v028 teaching");
  ok(ndRes.audio_grade==="U"&&!ndRes.scenes.includes("audio_only")&&ndRes.duration_minutes===null,"v028 audio");
  ok(nd.resource_refs.some(r=>r.resource_id===ndRes.id&&r.role==="supplementary")&&nd.resource_refs.some(r=>r.resource_id==="res.ietf.rfc826"&&r.role==="primary"),"v028 resources");
  ok(JSON.stringify(nd.required)===JSON.stringify(["cs.net.layering"])&&JSON.stringify(nd.suggested)===JSON.stringify(["cs.net.forwarding"]),"v028 prerequisites unchanged");
  ok(practiceById.get("practice.net.link.ipv6-ndp").solution.includes("不模拟实际NA、NUD、DAD、RA"),"v028 scope");
  // V-033: reviewed MTU model and scoped RFC resource.
  const mtu=practiceById.get("practice.net.forwarding.mtu-pmtud"), mtuRes=res.get("res.ietf.rfc8201");
  ok(fwd.practice.includes(mtu)&&fwd.review.some(q=>q.id==="review.net.forwarding.mtu-pmtud"),"v029 ownership");
  ok(labFiles[mtu.id]==="lab-mtu-v029.py","v029 download");
  ok(fwd.objectives.some(o=>o.includes("PMTU估计"))&&["IPv4 DF/MF","IPv6源分片","路径MTU发现（PMTUD）"].every(t=>fwd.concepts.includes(t)),"v029 teaching");
  ok(fwd.next_notes.some(s=>s.includes("RFC8201")),"v029 reading");
  ok(mtu.solution.includes("无真实发包")&&mtu.solution.includes("低于1280的报告应丢弃"),"v029 scope");
  ok(mtuRes.audio_grade==="U"&&mtuRes.duration_minutes===null&&!mtuRes.scenes.includes("audio_only"),"v029 audio");
  ok(fwd.resource_refs.some(r=>r.resource_id===mtuRes.id&&r.role==="supplementary")&&fwd.resource_refs.some(r=>r.resource_id==="res.stanford.cs144.2026fall"&&r.role==="primary"),"v029 resource roles");
  // V-034: reviewed classic TCP congestion control model.
  const cc=nodes.get("cs.net.congestion"), ccRes=res.get("res.ietf.rfc5681");
  const ccPractice=practiceById.get("practice.net.congestion.slow-start-timeout");
  ok(cc.practice.includes(ccPractice)&&cc.review.some(q=>q.id==="review.net.congestion.slow-start-timeout"),"v030 ownership");
  ok(labFiles[ccPractice.id]==="lab-congestion-v030.py","v030 download");
  ok(cc.objectives.some(o=>o.includes("FlightSize"))&&["SMSS","慢启动","拥塞避免","重传超时（RTO）"].every(t=>cc.concepts.includes(t)),"v030 teaching");
  ok(cc.next_notes.some(s=>s.includes("RFC5681 §2、§3.1")),"v030 reading");
  ok(ccPractice.solution.includes("原窗口预算")&&ccPractice.solution.includes("超时后若仍有4000未确认")&&ccPractice.solution.includes("不是现代默认"),"v030 distinct budgets and scope");
  ok(cc.resource_refs.some(r=>r.resource_id===ccRes.id)&&ccRes.audio_grade==="U"&&!ccRes.scenes.includes("audio_only"),"v030 existing resource");
  ok(ccRes.recommendation.includes("首次")===false&&ccRes.recommendation.includes("超时响应"),"v030 recommendation");
  ok(JSON.stringify(cc.required)===JSON.stringify(["cs.net.tcp"])&&cc.suggested.length===0,"v030 prerequisites");
  // V-035 programming foundations and narrow V-035-01 corrections.
  ok(JSON.stringify(catalog.routes.find(r=>r.id==="route.programming.core").node_refs)===JSON.stringify(["cs.programming.control","cs.programming.functions","cs.programming.collections","cs.programming.recursion","cs.programming.complexity"]),"v031 route");
  for(const [id,required,pid,qid] of [["cs.programming.functions",["cs.programming.control"],"practice.programming.functions.fare","review.programming.functions.return"],["cs.programming.collections",["cs.programming.control"],"practice.programming.collections.frequency","review.programming.collections.choice"],["cs.programming.recursion",["cs.programming.functions"],"practice.programming.recursion.triangular","review.programming.recursion.base"],["cs.programming.complexity",["cs.programming.control"],"practice.programming.complexity.count","review.programming.complexity.bounds"]]){
    const n=nodes.get(id);
    ok(JSON.stringify(n.required)===JSON.stringify(required),"v031 hard edge "+id);
    ok(n.practice.some(p=>p.id===pid)&&n.review.some(q=>q.id===qid),"v031 items "+id);
    ok(labFiles[pid]==="lab-programming-v031.js","v031 lab "+id);
  }
  ok(JSON.stringify(nodes.get("cs.programming.control").next_refs)===JSON.stringify(["cs.programming.bits","cs.programming.functions","cs.programming.collections","cs.programming.complexity"]),"v031 navigation");
  ok(nodes.get("cs.programming.collections").title==="列表、集合与映射","V-035-01 title");
  ok(res.get("res.mit.6006.2020.rec01").authors===null&&res.get("res.mit.6006.2020.rec01").evidence.includes("课程教师"),"V-035-01 author");
  ok(nodes.get("cs.programming.recursion").review.find(q=>q.id==="review.programming.recursion.base").sources.includes("https://docs.python.org/3.13/library/exceptions.html#RecursionError"),"V-035-01 source");
  for(const id of ["res.python.tutorial.3-13","res.cs50x.2026.w3.notes","res.mit.6006.2020.rec01"])ok(res.get(id).audio_grade==="U"&&!res.get(id).scenes.includes("audio_only"),"v031 audio "+id);
  for(const id of ["practice.programming.recursion.triangular","review.programming.recursion.base"]){
    const item=catalog.nodes.flatMap(n=>[...n.practice,...n.review]).find(p=>p.id===id);
    ok(item.sources.includes("https://composingprograms.com/pages/17-recursive-functions.html")&&!item.sources.includes("https://cs50.harvard.edu/x/notes/3/#recursion"),"V-045-01 source "+id);
  }
  ok(catalog.status===expectedStatus,"expected catalog lifecycle status");
  return count;
}
