// B-002/B-008: isolated software candidate; source fixture remains unmodified.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const signedZeroNote = {
  "source_comment": 7323807935,
  "review_comment": 7325026535,
  "target_node_id": "cs.software.specifications",
  "target_practice_id": "practice.software.specifications.clamp",
  "expected_solution": "合法时若x低于lo返回lo，高于hi返回hi，否则返回x；也可使用min(hi,max(lo,x))。排序中位数作为对照。非法输入拒绝是本实验显式契约，不是所有带前置条件函数的通用义务。",
  "append_note": "契约比较的是数学整数值（JS ===），不承诺有符号零的所有可观察行为等价。clamp(-0,0,4)分支实现可返回-0、min/max实现返回+0；Object.is可区分。若要求更强等价，需在两个实现中规范化零。"
};
function compose(base, fixture, extension, gitFixture){
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const ext=JSON.parse(JSON.stringify(extension));
 if(ext.review_comment!==7326715045||ext.source_v02_comment!==7323807935||ext.source_revision_comment!==7325707766||ext.source_v03_comment!==7325707766)throw Error("extension source binding");
 const {v02,revision,v03}=ext;
 const g=JSON.parse(JSON.stringify(gitFixture));
 const v04=g.payload;
 if(g.source_comment!==7327188269||g.review_comment!==7328341120||v04.task!=="R-014 v0.4 / R-008 v0.70"||v04.baseline.software_candidate!=="ca0395dcd342745ad9f717a5445f3b3478330270")throw Error("Git source binding");
 if(v04.status!=="candidate"||v04.schema_version!==base.schema_version||v04.baseline.catalog!=="fd1277a535cd7a21308759e47e60dba6fb726ea2"||v04.node_appends.length!==2||v04.resource_appends.length!==1||v04.route_appends.length!==0)throw Error("Git version or size");
 if(!same(v04.node_appends.map(n=>n.id),["cs.software.git-snapshots","cs.software.git-branching-merging"]))throw Error("Git node scope");
 for(const [v,count] of [[v02,2],[v03,3]]){
  if(v.status!=="candidate"||v.schema_version!==base.schema_version||v.baseline.catalog!=="fd1277a535cd7a21308759e47e60dba6fb726ea2"||v.node_appends.length!==2||v.resource_appends.length!==count||v.route_appends.length!==0)throw Error("extension version or size");
 }
 if(revision.revises_comment!==7323807935||revision.reviewer_finding!=="V-073-01"||revision.target_node_id!=="cs.software.abstract-data-types"||revision.target_practice_id!=="practice.software.abstract-data-types.small-set")throw Error("revision binding");
 const revised=v02.node_appends.find(n=>n.id===revision.target_node_id)?.practice.find(p=>p.id===revision.target_practice_id);
 if(!revised||!same(revision.field_replacements.map(x=>x.field),["prompt","completion_criteria","solution"]))throw Error("revision fields");
 for(const p of revision.field_replacements){if(!same(revised[p.field],p.expected))throw Error("revision precondition");revised[p.field]=p.replacement;}

 const need=(ok,msg)=>{if(!ok)throw Error(msg)},clone=x=>JSON.parse(JSON.stringify(x)),uniq=a=>new Set(a).size===a.length;
 const p=fixture.payload;
 need(fixture.comment===7321926465&&fixture.review_comment===7323298768&&p.baseline.catalog==="fd1277a535cd7a21308759e47e60dba6fb726ea2"&&p.status==="candidate"&&p.schema_version===base.schema_version&&base.status==="candidate","source version");
 const out=clone(base);
 need(p.node_appends.length===2&&p.resource_appends.length===2&&p.route_appends.length===1,"delta count");
 for(const [k,source] of [["nodes","node_appends"],["resources","resource_appends"],["routes","route_appends"]])out[k].push(...clone(p[source]));
 const index=(rows,prefix)=>{const m=new Map();for(const x of rows){need(x.id.startsWith(prefix)&&!m.has(x.id)&&/^[a-z][a-z0-9-]*(?:\.[a-z0-9][a-z0-9-]*)+$/.test(x.id),"ID "+x.id);m.set(x.id,x)}return m};
 for(const v of [v02,v03,v04]){
  const patch=v.research_support.route_patch_proposal,route=out.routes.find(r=>r.id===patch.route_id);
  if(patch.route_id!=="route.software.core"||!route||!same(route.node_refs,patch.expected_previous_node_refs)||!same(v.node_appends.map(n=>n.id),patch.append_node_refs))throw Error("route patch precondition");
  route.node_refs.push(...patch.append_node_refs);
  out.nodes.push(...v.node_appends);out.resources.push(...v.resource_appends);
 }
 const addedNodes=[...p.node_appends,...v02.node_appends,...v03.node_appends,...v04.node_appends],addedResources=[...p.resource_appends,...v02.resource_appends,...v03.resource_appends,...v04.resource_appends];
 const nodes=index(out.nodes,"cs."),resources=index(out.resources,"res."),routes=index(out.routes,"route.");
 // V-073 scoped teaching clarification; original research fixture remains intact.
 const target=nodes.get(signedZeroNote.target_node_id)?.practice.find(p=>p.id===signedZeroNote.target_practice_id);
 need(p.node_appends.some(n=>n.id===signedZeroNote.target_node_id)&&target?.solution===signedZeroNote.expected_solution,"signed-zero patch precondition");
 target.solution += "\n"+signedZeroNote.append_note;
 const refs=(a,m)=>need(uniq(a)&&a.every(x=>m.has(x)),"references");
 need(uniq(out.resources.map(r=>r.resolved_url||r.requested_url)),"duplicate URL");
 for(const r of addedResources)need(((r.id.startsWith("res.mit.6102.sp25.")||r.id==="res.fowler.refactoring.overview")&&r.type==="article"||r.id==="res.pro-git.2e"&&r.type==="book"&&r.resolved_url==="https://git-scm.com/book/en/v2")&&r.audio_grade==="U"&&!r.scenes.includes("audio_only"),"resource scope");
 const items=new Set();for(const n of out.nodes){for(const k of ["required","suggested","next_refs"]){refs(n[k],nodes);need(!n[k].includes(n.id),"self ref")}refs(n.resource_refs.map(r=>r.resource_id),resources);need(n.resource_refs.every(r=>["primary","supplementary"].includes(r.role)),"role");for(const k of ["practice","review"])for(const x of n[k]){need(x.id.startsWith(k+".")&&!items.has(x.id),"item ID");items.add(x.id)}}
 const active=new Set(),done=new Set();function visit(id){need(!active.has(id),"cycle");if(done.has(id))return;active.add(id);for(const a of nodes.get(id).required)visit(a);active.delete(id);done.add(id)}for(const id of nodes.keys())visit(id);
 for(const r of routes.values())refs(r.node_refs,nodes);
 const route=routes.get("route.software.core");need(route&&route.node_refs.length===8&&addedNodes.every(n=>n.id.startsWith("cs.software.")&&route.node_refs.includes(n.id)),"route scope");
 const pos=new Map(route.node_refs.map((id,i)=>[id,i]));for(const id of route.node_refs)for(const a of nodes.get(id).required)if(pos.has(a))need(pos.get(a)<pos.get(id),"route order");
 const used=new Set(addedNodes.flatMap(n=>n.resource_refs.map(r=>r.resource_id)));need(addedResources.every(r=>used.has(r.id)),"unused resource");
 return out;
}
function verify(base,fixture,extension,gitFixture){
 let checks=0;const ok=(v,m)=>{if(!v)throw Error(m);checks++},before=JSON.stringify([base,fixture,extension,gitFixture]),out=compose(base,fixture,extension,gitFixture);
 ok(out.nodes.length===43&&out.resources.length===28&&out.routes.length===6,"counts");
 ok(out.nodes.reduce((s,n)=>s+n.practice.length,0)===70&&out.nodes.reduce((s,n)=>s+n.review.length,0)===69,"item counts");
 for(const k of ["nodes","resources","routes"])ok(JSON.stringify(out[k].slice(0,base[k].length))===JSON.stringify(base[k]),"frozen prefix");
 ok(JSON.stringify(out.migrations)===JSON.stringify(base.migrations),"migrations");
 ok(JSON.stringify([base,fixture,extension,gitFixture])===before,"inputs untouched");
 const revised=out.nodes.find(n=>n.id===signedZeroNote.target_node_id).practice.find(p=>p.id===signedZeroNote.target_practice_id);
 ok(revised.solution===signedZeroNote.expected_solution+"\n"+signedZeroNote.append_note,"signed-zero note mapped exactly");
 for(const change of [f=>f.payload.node_appends[0].practice[0].solution+=" drift",f=>f.review_comment=0,f=>f.payload.status="reviewed",f=>f.payload.node_appends[0].required.push("cs.missing.node"),f=>f.payload.node_appends[0].required.push("cs.software.systematic-testing"),f=>f.payload.route_appends[0].node_refs.reverse(),f=>f.payload.resource_appends[0].scenes.push("audio_only"),f=>f.payload.resource_appends[1].resolved_url=f.payload.resource_appends[0].resolved_url,f=>f.payload.node_appends[1].practice[0].id=f.payload.node_appends[0].practice[0].id,f=>f.payload.node_appends[0].resource_refs[0].role="unknown",f=>f.payload.node_appends[1].id=f.payload.node_appends[0].id]){
 const bad=JSON.parse(JSON.stringify(fixture));change(bad);let rejected=false;try{compose(base,bad,extension,gitFixture)}catch{rejected=true}ok(rejected,"negative accepted");
 }
 ok(!revised.solution.includes("V-072")&&!revised.solution.includes("此处仅澄清"),"learner note only");
 const adt=out.nodes.find(n=>n.id===extension.revision.target_node_id).practice.find(p=>p.id===extension.revision.target_practice_id);
 for(const p of extension.revision.field_replacements)ok(JSON.stringify(adt[p.field])===JSON.stringify(p.replacement),"exact revision");
 for(const change of [e=>e.review_comment=0,e=>e.v02.status="reviewed",e=>e.revision.field_replacements[0].expected+=" drift",e=>e.v03.research_support.route_patch_proposal.expected_previous_node_refs.reverse(),e=>e.v02.node_appends[0].required.push("cs.missing.node"),e=>e.v03.resource_appends[0].scenes.push("audio_only"),e=>e.v03.node_appends[0].id=e.v02.node_appends[0].id]){
  const bad=JSON.parse(JSON.stringify(extension));change(bad);let rejected=false;try{compose(base,fixture,bad,gitFixture)}catch{rejected=true}ok(rejected,"extension negative accepted");
 }
 const book=out.resources.find(r=>r.id==="res.pro-git.2e");
 ok(JSON.stringify(book)===JSON.stringify(gitFixture.payload.resource_appends[0]),"exact Git book");
 for(const n of gitFixture.payload.node_appends)ok(JSON.stringify(out.nodes.find(x=>x.id===n.id))===JSON.stringify(n),"exact Git node");
 for(const change of [g=>g.review_comment=0,g=>g.payload.baseline.software_candidate="drift",g=>g.payload.node_appends[0].id="cs.software.fake",g=>g.payload.research_support.route_patch_proposal.expected_previous_node_refs.reverse(),g=>g.payload.resource_appends[0].type="article",g=>g.payload.resource_appends[0].scenes.push("audio_only"),g=>g.payload.node_appends[1].required.push("cs.missing.node")]){
  const bad=JSON.parse(JSON.stringify(gitFixture));change(bad);let rejected=false;try{compose(base,fixture,extension,bad)}catch{rejected=true}ok(rejected,"Git negative accepted");
 }
 return {out,checks};
}

function addBuild(base, buildFixture){
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),need=(ok,msg)=>{if(!ok)throw Error(msg)};
 const p=buildFixture.payload;
 need(buildFixture.source_comment===7330018317&&buildFixture.review_comment===7330945593&&p.task==="R-014 v0.5 / R-008 v0.71"&&p.baseline.software_candidate==="9e7f0bc7ccd64a9abcb79846fe44089611a2ad60"&&p.baseline.catalog==="fd1277a535cd7a21308759e47e60dba6fb726ea2","build source binding");
 need(p.status==="candidate"&&p.schema_version===base.schema_version&&p.node_appends.length===2&&p.resource_appends.length===3&&p.route_appends.length===0,"build scope");
 need(same(p.node_appends.map(n=>n.id),["cs.software.build-systems","cs.software.package-management"]),"build node IDs");
 need(same(p.resource_appends.map(r=>r.id),["res.mit.missing-semester.2020.metaprogramming","res.npm.v10.ci","res.npm.v10.package-lock"]),"build resource IDs");
 const urls=["https://missing.csail.mit.edu/2020/metaprogramming/","https://docs.npmjs.com/cli/v10/commands/npm-ci/","https://docs.npmjs.com/cli/v10/configuring-npm/package-lock-json/"];
 need(p.resource_appends.every((r,i)=>r.type==="article"&&r.resolved_url===urls[i]&&r.audio_grade==="U"&&!r.scenes.includes("audio_only")),"build resource evidence");
 const out=JSON.parse(JSON.stringify(base)),patch=p.research_support.route_patch_proposal,route=out.routes.find(r=>r.id===patch.route_id);
 need(patch.route_id==="route.software.core"&&route&&same(route.node_refs,patch.expected_previous_node_refs)&&same(p.node_appends.map(n=>n.id),patch.append_node_refs),"build route precondition");
 route.node_refs.push(...patch.append_node_refs);
 out.nodes.push(...JSON.parse(JSON.stringify(p.node_appends)));out.resources.push(...JSON.parse(JSON.stringify(p.resource_appends)));
 const nodes=new Map(out.nodes.map(n=>[n.id,n])),resources=new Map(out.resources.map(r=>[r.id,r]));
 need(nodes.size===out.nodes.length&&resources.size===out.resources.length&&new Set(out.resources.map(r=>r.resolved_url||r.requested_url)).size===out.resources.length,"duplicate node/resource/URL");
 const refs=(a,m)=>need(new Set(a).size===a.length&&a.every(id=>m.has(id)),"build references");
 const ids=new Set();
 for(const n of out.nodes){
  for(const k of ["required","suggested","next_refs"]){refs(n[k],nodes);need(!n[k].includes(n.id),"self ref")}
  refs(n.resource_refs.map(r=>r.resource_id),resources);need(n.resource_refs.every(r=>["primary","supplementary"].includes(r.role)),"resource role");
  for(const k of ["practice","review"])for(const x of n[k]){need(x.id.startsWith(k+".")&&!ids.has(x.id),"duplicate item");ids.add(x.id)}
 }
 const active=new Set(),done=new Set();function visit(id){need(!active.has(id),"required cycle");if(done.has(id))return;active.add(id);for(const a of nodes.get(id).required)visit(a);active.delete(id);done.add(id)}for(const id of nodes.keys())visit(id);
 for(const r of out.routes)refs(r.node_refs,nodes);
 const pos=new Map(route.node_refs.map((id,i)=>[id,i]));for(const id of route.node_refs)for(const a of nodes.get(id).required)if(pos.has(a))need(pos.get(a)<pos.get(id),"build route order");
 const used=new Set(p.node_appends.flatMap(n=>n.resource_refs.map(r=>r.resource_id)));need(p.resource_appends.every(r=>used.has(r.id)),"unused build resource");
 return out;
}
function verifyBuild(base, fixture){
 let checks=0;const ok=(v,m)=>{if(!v)throw Error(m);checks++},before=JSON.stringify([base,fixture]),out=addBuild(base,fixture);
 ok(out.nodes.length===45&&out.resources.length===31&&out.routes.length===6,"build counts");
 ok(out.nodes.reduce((s,n)=>s+n.practice.length,0)===72&&out.nodes.reduce((s,n)=>s+n.review.length,0)===71,"build items");
 for(const k of ["nodes","resources"])ok(JSON.stringify(out[k].slice(0,base[k].length))===JSON.stringify(base[k]),"frozen prefix");
 ok(JSON.stringify(out.migrations)===JSON.stringify(base.migrations),"migrations");
 ok(JSON.stringify([base,fixture])===before,"inputs untouched");
 for(const n of fixture.payload.node_appends)ok(JSON.stringify(out.nodes.find(x=>x.id===n.id))===JSON.stringify(n),"exact build node");
 for(const r of fixture.payload.resource_appends)ok(JSON.stringify(out.resources.find(x=>x.id===r.id))===JSON.stringify(r),"exact build resource");
 for(const change of [f=>f.review_comment=0,f=>f.payload.status="reviewed",f=>f.payload.baseline.software_candidate="drift",f=>f.payload.node_appends[0].required.push("cs.missing.node"),f=>{f.payload.node_appends[0].required.push(f.payload.node_appends[1].id);f.payload.node_appends[1].required.push(f.payload.node_appends[0].id)},f=>f.payload.resource_appends[0].scenes.push("audio_only"),f=>f.payload.resource_appends[1].resolved_url=f.payload.resource_appends[0].resolved_url,f=>f.payload.research_support.route_patch_proposal.expected_previous_node_refs.reverse(),f=>f.payload.node_appends[1].practice[0].id=f.payload.node_appends[0].practice[0].id,f=>f.payload.node_appends[0].resource_refs[0].role="unknown"]){
  const bad=JSON.parse(JSON.stringify(fixture));change(bad);let rejected=false;try{addBuild(base,bad)}catch{rejected=true}ok(rejected,"build negative accepted");
 }
 return {out,checks};
}

const raw=readFileSync(new URL('../learn/computer-science/studio/catalog.json',import.meta.url));
const fixture=JSON.parse(readFileSync(new URL('./fixtures/cs-software-research-v01.json',import.meta.url),'utf8'));
if(createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex')!==fixture.payload.baseline.catalog)throw Error('frozen mismatch');
const extension=JSON.parse(readFileSync(new URL('./fixtures/cs-software-research-v02-v03.json',import.meta.url),'utf8'));
const gitFixture=JSON.parse(readFileSync(new URL('./fixtures/cs-software-research-v04.json',import.meta.url),'utf8'));
const {out,checks}=verify(JSON.parse(raw),fixture,extension,gitFixture);
const buildFixture=JSON.parse(readFileSync(new URL('./fixtures/cs-software-research-v05.json',import.meta.url),'utf8'));
const built=verifyBuild(out,buildFixture);
console.error('software candidate assertions: '+(checks+built.checks)+' passed');
console.log(JSON.stringify(built.out,null,2));
