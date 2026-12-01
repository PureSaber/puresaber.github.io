// B-002/B-008: isolated software candidate; source fixture remains unmodified.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const signedZeroNote = {
  "source_comment": 7323807935,
  "review_comment": 7325026535,
  "target_node_id": "cs.software.specifications",
  "target_practice_id": "practice.software.specifications.clamp",
  "expected_solution": "合法时若x低于lo返回lo，高于hi返回hi，否则返回x；也可使用min(hi,max(lo,x))。排序中位数作为对照。非法输入拒绝是本实验显式契约，不是所有带前置条件函数的通用义务。",
  "append_note": "V-072 P3：契约比较的是数学整数值（JS ===），不承诺有符号零的所有可观察行为等价。clamp(-0,0,4)分支实现可返回-0、min/max实现返回+0；Object.is可区分。若要求更强等价，需在两个实现中规范化零。此处仅澄清，不改既有代码。"
};
function compose(base, fixture){
 const need=(ok,msg)=>{if(!ok)throw Error(msg)},clone=x=>JSON.parse(JSON.stringify(x)),uniq=a=>new Set(a).size===a.length;
 const p=fixture.payload;
 need(fixture.comment===7321926465&&fixture.review_comment===7323298768&&p.baseline.catalog==="fd1277a535cd7a21308759e47e60dba6fb726ea2"&&p.status==="candidate"&&p.schema_version===base.schema_version&&base.status==="candidate","source version");
 const out=clone(base);
 need(p.node_appends.length===2&&p.resource_appends.length===2&&p.route_appends.length===1,"delta count");
 for(const [k,source] of [["nodes","node_appends"],["resources","resource_appends"],["routes","route_appends"]])out[k].push(...clone(p[source]));
 const index=(rows,prefix)=>{const m=new Map();for(const x of rows){need(x.id.startsWith(prefix)&&!m.has(x.id)&&/^[a-z][a-z0-9-]*(?:\.[a-z0-9][a-z0-9-]*)+$/.test(x.id),"ID "+x.id);m.set(x.id,x)}return m};
 const nodes=index(out.nodes,"cs."),resources=index(out.resources,"res."),routes=index(out.routes,"route.");
 // V-073 scoped teaching clarification; original research fixture remains intact.
 const target=nodes.get(signedZeroNote.target_node_id)?.practice.find(p=>p.id===signedZeroNote.target_practice_id);
 need(p.node_appends.some(n=>n.id===signedZeroNote.target_node_id)&&target?.solution===signedZeroNote.expected_solution,"signed-zero patch precondition");
 target.solution += "\n"+signedZeroNote.append_note;
 const refs=(a,m)=>need(uniq(a)&&a.every(x=>m.has(x)),"references");
 need(uniq(out.resources.map(r=>r.resolved_url||r.requested_url)),"duplicate URL");
 for(const r of p.resource_appends)need(r.id.startsWith("res.mit.6102.sp25.")&&r.type==="article"&&r.audio_grade==="U"&&!r.scenes.includes("audio_only"),"resource scope");
 const items=new Set();for(const n of out.nodes){for(const k of ["required","suggested","next_refs"]){refs(n[k],nodes);need(!n[k].includes(n.id),"self ref")}refs(n.resource_refs.map(r=>r.resource_id),resources);need(n.resource_refs.every(r=>["primary","supplementary"].includes(r.role)),"role");for(const k of ["practice","review"])for(const x of n[k]){need(x.id.startsWith(k+".")&&!items.has(x.id),"item ID");items.add(x.id)}}
 const active=new Set(),done=new Set();function visit(id){need(!active.has(id),"cycle");if(done.has(id))return;active.add(id);for(const a of nodes.get(id).required)visit(a);active.delete(id);done.add(id)}for(const id of nodes.keys())visit(id);
 for(const r of routes.values())refs(r.node_refs,nodes);
 const route=routes.get("route.software.core");need(route&&route.node_refs.length===2&&p.node_appends.every(n=>n.id.startsWith("cs.software.")&&route.node_refs.includes(n.id)),"route scope");
 const pos=new Map(route.node_refs.map((id,i)=>[id,i]));for(const id of route.node_refs)for(const a of nodes.get(id).required)if(pos.has(a))need(pos.get(a)<pos.get(id),"route order");
 const used=new Set(p.node_appends.flatMap(n=>n.resource_refs.map(r=>r.resource_id)));need(p.resource_appends.every(r=>used.has(r.id)),"unused resource");
 return out;
}
function verify(base,fixture){
 let checks=0;const ok=(v,m)=>{if(!v)throw Error(m);checks++},before=JSON.stringify([base,fixture]),out=compose(base,fixture);
 ok(out.nodes.length===37&&out.resources.length===22&&out.routes.length===6,"counts");
 ok(out.nodes.reduce((s,n)=>s+n.practice.length,0)===64&&out.nodes.reduce((s,n)=>s+n.review.length,0)===63,"item counts");
 for(const k of ["nodes","resources","routes"])ok(JSON.stringify(out[k].slice(0,base[k].length))===JSON.stringify(base[k]),"frozen prefix");
 ok(JSON.stringify(out.migrations)===JSON.stringify(base.migrations),"migrations");
 ok(JSON.stringify([base,fixture])===before,"inputs untouched");
 const revised=out.nodes.find(n=>n.id===signedZeroNote.target_node_id).practice.find(p=>p.id===signedZeroNote.target_practice_id);
 ok(revised.solution===signedZeroNote.expected_solution+"\n"+signedZeroNote.append_note,"signed-zero note mapped exactly");
 for(const change of [f=>f.payload.node_appends[0].practice[0].solution+=" drift",f=>f.review_comment=0,f=>f.payload.status="reviewed",f=>f.payload.node_appends[0].required.push("cs.missing.node"),f=>f.payload.node_appends[0].required.push("cs.software.systematic-testing"),f=>f.payload.route_appends[0].node_refs.reverse(),f=>f.payload.resource_appends[0].scenes.push("audio_only"),f=>f.payload.resource_appends[1].resolved_url=f.payload.resource_appends[0].resolved_url,f=>f.payload.node_appends[1].practice[0].id=f.payload.node_appends[0].practice[0].id,f=>f.payload.node_appends[0].resource_refs[0].role="unknown",f=>f.payload.node_appends[1].id=f.payload.node_appends[0].id]){
 const bad=JSON.parse(JSON.stringify(fixture));change(bad);let rejected=false;try{compose(base,bad)}catch{rejected=true}ok(rejected,"negative accepted");
 }
 return {out,checks};
}
const raw=readFileSync(new URL('../learn/computer-science/studio/catalog.json',import.meta.url));
const fixture=JSON.parse(readFileSync(new URL('./fixtures/cs-software-research-v01.json',import.meta.url),'utf8'));
if(createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex')!==fixture.payload.baseline.catalog)throw Error('frozen mismatch');
const {out,checks}=verify(JSON.parse(raw),fixture);
console.error('software candidate assertions: '+checks+' passed');
console.log(JSON.stringify(out,null,2));
