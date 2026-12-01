// B-002/B-008: isolated database candidate; never writes production files.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
function assemble(base,delta){
 const require=(v,m)=>{if(!v)throw Error(m)};
 require(base.status==="candidate"&&delta.status==="candidate"&&base.schema_version===delta.schema_version,"candidate/schema");
 const c=JSON.parse(JSON.stringify(base));
 for(const key of ["nodes","resources","routes"])c[key].push(...JSON.parse(JSON.stringify(delta[key])));
 const index=(rows,prefix)=>{const map=new Map();for(const x of rows){require(x.id.startsWith(prefix)&&/^[a-z][a-z0-9-]*(?:\.[a-z0-9][a-z0-9-]*)+$/.test(x.id),"ID");require(!map.has(x.id),"duplicate ID "+x.id);map.set(x.id,x)}return map};
 const n=index(c.nodes,"cs."),r=index(c.resources,"res."),routes=index(c.routes,"route.");
 const unique=xs=>new Set(xs).size===xs.length;
 const refs=(xs,target)=>{require(unique(xs)&&xs.every(x=>target.has(x)),"invalid refs")};
 const urls=c.resources.map(x=>x.resolved_url||x.requested_url);
 require(unique(urls),"duplicate resource URL");
 const types="course_container video audio book article documentation exercise paper".split(" ");
 for(const x of c.resources){
  require(types.includes(x.type),"resource type");
  require(!x.scenes.includes("audio_only")||x.audio_grade==="A","audio evidence");
 }
 const itemIds=new Set();
 for(const x of n.values()){
  for(const key of ["required","suggested","next_refs"]){refs(x[key],n);require(!x[key].includes(x.id),"self ref")}
  refs(x.resource_refs.map(y=>y.resource_id),r);
  require(x.resource_refs.every(y=>["primary","supplementary"].includes(y.role)),"teaching role");
  for(const kind of ["practice","review"])for(const item of x[kind]){
   require(item.id.startsWith(kind+".")&&!itemIds.has(item.id),"learning ID");
   require(item.sources.length&&item.sources.every(s=>s.startsWith("https://")),"learning sources");itemIds.add(item.id);
  }
 }
 const visiting=new Set(),done=new Set();
 function visit(id){require(!visiting.has(id),"hard prerequisite cycle");if(done.has(id))return;visiting.add(id);for(const p of n.get(id).required)visit(p);visiting.delete(id);done.add(id)}
 for(const id of n.keys())visit(id);
 for(const x of routes.values())refs(x.node_refs,n);
 // A route may depend on nodes outside its own scope, but its internal hard prerequisites must come first.
 for(const x of delta.routes){const positions=new Map(x.node_refs.map((id,i)=>[id,i]));for(const id of x.node_refs)for(const p of n.get(id).required)if(positions.has(p))require(positions.get(p)<positions.get(id),"route prerequisite order")}
 const used=new Set(delta.nodes.flatMap(x=>x.resource_refs.map(y=>y.resource_id)));
 require(delta.resources.every(x=>used.has(x.id)),"unused added resource");
 return c;
}
function verify(base,delta){
 let checks=0;const ok=(v,m)=>{if(!v)throw Error(m);checks++};
 const before=JSON.stringify(base),dBefore=JSON.stringify(delta),c=assemble(base,delta);
 const count=(x,k)=>x.nodes.reduce((a,n)=>a+n[k].length,0);
 ok(base.nodes.length===35&&base.resources.length===20&&base.routes.length===5,"frozen counts");
 ok(delta.nodes.length===11&&delta.resources.length===16&&delta.routes.length===1,"delta counts");
 ok(c.nodes.length===46&&c.resources.length===36&&c.routes.length===6,"assembled counts");
 ok(count(c,"practice")===73&&count(c,"review")===72,"item counts");
 ok(JSON.stringify(base)===before&&JSON.stringify(delta)===dBefore,"inputs unchanged");
 for(const key of ["nodes","resources","routes"])ok(JSON.stringify(c[key].slice(0,base[key].length))===JSON.stringify(base[key]),"frozen prefix");
 ok(c.status==="candidate"&&JSON.stringify(c.migrations)===JSON.stringify(base.migrations),"status/migrations");
 ok(delta.nodes.every(n=>n.id.startsWith("cs.database.")),"scope");
 ok(delta.resources.every(r=>!r.scenes.includes("audio_only")&&r.audio_grade==="U"),"audio");
 ok(delta.routes[0].node_refs.length===11,"route");
 for(const change of [
  d=>d.nodes.push(d.nodes[0]),
  d=>d.resources.push({...d.resources[0],id:"res.test.duplicate-url"}),
  d=>d.nodes[0].required.push("cs.missing.node"),
  d=>d.nodes[0].required.push(d.nodes[1].id),
  d=>d.nodes[0].resource_refs[0].role="unsupported",
  d=>d.resources[0].type="lecture_notes",
  d=>d.resources[0].scenes.push("audio_only"),
  d=>d.nodes[1].practice[0].id=d.nodes[0].practice[0].id,
  d=>d.routes[0].node_refs.reverse(),
  d=>d.status="reviewed",
  d=>d.resources.push({...d.resources[0],id:"res.test.unused",requested_url:"https://example.com/unused",resolved_url:null})
 ]){const bad=JSON.parse(dBefore);change(bad);let rejected=false;try{assemble(base,bad)}catch{rejected=true}ok(rejected,"negative accepted")}
 return {catalog:c,checks};
}

function extendDelta(original,extension){
 const need=(v,m)=>{if(!v)throw Error(m)};
 need(extension.status==="candidate"&&extension.schema_version===original.schema_version&&extension.base_catalog_blob===original.base_catalog_blob,"extension version");
 const out=JSON.parse(JSON.stringify(original));
 for(const a of extension.amendments){
  need(["recommendation","evidence"].includes(a.field),"amendment field");
  const r=out.resources.find(x=>x.id===a.resource_id);
  need(r&&r[a.field]===a.expected&&typeof a.replacement==="string"&&a.replacement.trim(),"amendment version");
  r[a.field]=a.replacement;
 }
 out.nodes.push(...JSON.parse(JSON.stringify(extension.nodes)));
 out.resources.push(...JSON.parse(JSON.stringify(extension.resources)));
 for(const p of extension.route_patches){
  const route=out.routes.find(x=>x.id===p.route_id);
  need(route&&JSON.stringify(route.node_refs)===JSON.stringify(p.expected_node_refs),"route patch version");
  route.node_refs.push(...p.append_node_refs);
 }
 out.routes[0].title="数据库系统：从关系模型到查询执行";
 return out;
}
function verifyExtension(base,original,extension){
 const before=JSON.stringify([base,original,extension]);let checks=0;
 const ok=(v,m)=>{if(!v)throw Error(m);checks++};
 const delta=extendDelta(original,extension),catalog=assemble(base,delta);
 ok(extension.nodes.length===7&&extension.resources.length===11,"extension counts");
 ok(delta.nodes.length===18&&delta.resources.length===27&&delta.routes[0].node_refs.length===18,"delta counts");
 ok(catalog.nodes.length===53&&catalog.resources.length===47&&catalog.routes.length===6,"catalog counts");
 ok(catalog.nodes.reduce((a,n)=>a+n.practice.length,0)===80&&catalog.nodes.reduce((a,n)=>a+n.review.length,0)===79,"learning item counts");
 for(const key of ["nodes","resources","routes"])ok(JSON.stringify(catalog[key].slice(0,base[key].length))===JSON.stringify(base[key]),"frozen prefix");
 ok(JSON.stringify([base,original,extension])===before,"inputs unchanged");
 ok(delta.resources.every(r=>r.audio_grade==="U"&&!r.scenes.includes("audio_only")),"audio");
 ok(delta.nodes.every(n=>n.id.startsWith("cs.database.")),"scope");
 for(const a of extension.amendments)ok(delta.resources.find(x=>x.id===a.resource_id)[a.field]===a.replacement,"amendment applied");
 ok(delta.nodes.flatMap(n=>n.practice).find(p=>p.id==="practice.database.locking.wait-graph").solution.includes("不降级"),"lock correction");
 for(const change of [
   e=>e.route_patches[0].expected_node_refs.pop(),
   e=>e.amendments[0].expected="wrong version",
   e=>e.amendments[0].field="id",
   e=>e.nodes.push(e.nodes[0]),
   e=>e.resources[0].scenes.push("audio_only"),
   e=>e.base_catalog_blob="wrong"
 ]){const bad=JSON.parse(JSON.stringify(extension));change(bad);let rejected=false;try{assemble(base,extendDelta(original,bad))}catch{rejected=true}ok(rejected,"negative accepted")}
 return {catalog,checks};
}

const raw=readFileSync(new URL('../learn/computer-science/studio/catalog.json',import.meta.url));
const delta=JSON.parse(readFileSync(new URL('./fixtures/cs-database-candidate-v01-v04.json',import.meta.url),'utf8'));
const hash=createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex');
if(hash!==delta.base_catalog_blob)throw Error('frozen catalog version mismatch');
const base=JSON.parse(raw);
const first=verify(base,delta);
const extension=JSON.parse(readFileSync(new URL('./fixtures/cs-database-candidate-v05-v07.json',import.meta.url),'utf8'));
const {catalog,checks}=verifyExtension(base,delta,extension);
console.error('candidate integration checks: '+(first.checks+checks)+' passed');
console.log(JSON.stringify(catalog,null,2));
