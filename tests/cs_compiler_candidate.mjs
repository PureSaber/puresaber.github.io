// B-002/B-008: compose isolated reviewed-teaching compiler candidate. No production writes.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
function compose(base,fixture){
 const need=(v,m)=>{if(!v)throw Error(m)},clone=v=>JSON.parse(JSON.stringify(v)),unique=a=>new Set(a).size===a.length;
 need(base.status==="candidate"&&base.schema_version==="0.2.0","frozen candidate");
 need(fixture.base_catalog_blob==="fd1277a535cd7a21308759e47e60dba6fb726ea2","base version");
 const out=clone(base),delta={nodes:[],resources:[],routes:[]},mapping=[];
 const expected=[7299231003,7300275218,7301384555,7302393056,7303597837,7304819567,7306150432,7307702906,7307862144,7309190491,7310687366,7312025170,7313615043,7315213459,7316990318,7318833586,7320190564];
 const reviews=[7300082485,7300978578,7302088358,7303236718,7304440833,7305675532,7307162458,7308520573,7310140505,7311544978,7313078734,7314893475,7314893475,7316286338,7319608700,7319608700,7321288504];
 need(JSON.stringify(fixture.deliveries.map(x=>x.comment))===JSON.stringify(expected)&&JSON.stringify(fixture.deliveries.map(x=>x.review_comment))===JSON.stringify(reviews),"reviewed source order");
 for(const {payload:p,comment} of fixture.deliveries){
  need(p.status==="candidate"&&p.schema_version===base.schema_version&&p.baseline.catalog===fixture.base_catalog_blob,"source version");
  for(const raw of p.resource_appends){
   const r=clone(raw);
   if(r.type==="lecture_notes"){mapping.push([comment,r.id,"type","lecture_notes","article"]);r.type="article"}
   if(r.type==="official_documentation"){mapping.push([comment,r.id,"type","official_documentation","documentation"]);r.type="documentation"}
   if(Array.isArray(r.authors)&&r.authors.length===0){mapping.push([comment,r.id,"authors",[],null]);r.authors=null}
   delta.resources.push(r);
  }
  for(const raw of p.node_appends){
   const n=clone(raw);
   for(const link of n.resource_refs)if(link.role==="supporting"){mapping.push([comment,n.id,link.resource_id,"supporting","supplementary"]);link.role="supplementary"}
   if(n.id==="cs.compiler.recursive-descent"&&n.suggested.includes("cs.algorithms.bst")&&!base.nodes.some(x=>x.id==="cs.algorithms.bst")){
    n.suggested=n.suggested.filter(x=>x!=="cs.algorithms.bst");n.next_notes.push("辅助知识：二叉搜索树（非必需）。");mapping.push([comment,n.id,"suggested","cs.algorithms.bst","next_notes"]);
   }
   delta.nodes.push(n);
  }
  delta.routes.push(...clone(p.route_appends));
  const rp=p.research_support.route_patch_proposal;
  if(rp){const route=delta.routes.find(x=>x.id===rp.route_id);need(route&&JSON.stringify(route.node_refs)===JSON.stringify(rp.expected_previous_node_refs),"route patch version");need(unique([...route.node_refs,...rp.append_node_refs]),"duplicate route patch");route.node_refs.push(...rp.append_node_refs)}
  for(const np of p.research_support.node_next_patch_proposal||[]){
   const n=delta.nodes.find(x=>x.id===np.node_id);need(n&&unique([...n.next_refs,...np.append_next_refs]),"node patch scope/duplicate");n.next_refs.push(...np.append_next_refs)
  }
 }
 const vm=fixture.bytecode_revision;
 need(vm?.comment===7318767381&&vm.review_comment===7319608700&&vm.payload.expected_source_comment===7316990318&&vm.payload.baseline.catalog===fixture.base_catalog_blob&&vm.payload.status==="candidate"&&vm.payload.schema_version===base.schema_version&&vm.payload.operation==="replace_original_lab_source_only"&&JSON.stringify(vm.payload.practice_ids)===JSON.stringify(["practice.compiler.bytecode-vm.model","practice.compiler.bytecode-verification.model"])&&["node_appends","resource_appends","route_appends"].every(k=>vm.payload[k].length===0),"VM revision provenance/scope");
 const correction=fixture.recommendation_revision;
 need(correction?.comment===7313553681&&correction.payload.source_comment===7310687366&&correction.payload.review_comment===7313078734&&correction.payload.baseline.catalog===fixture.base_catalog_blob&&correction.payload.status==="candidate"&&correction.payload.schema_version===base.schema_version,"revision provenance");
 const patches=correction.payload.resource_patch_proposal;
 need(JSON.stringify(patches.map(p=>p.resource_id))===JSON.stringify(["res.cornell.cs4120.2022sp.tiles","res.cornell.cs4120.2022sp.regalloc"]),"revision scope");
 for(const p of patches){
  const r=delta.resources.find(x=>x.id===p.resource_id);
  need(r&&r.recommendation===p.expected_recommendation&&typeof p.replacement_recommendation==="string"&&p.replacement_recommendation.startsWith(p.expected_recommendation+" "),"recommendation precondition");
  mapping.push([correction.comment,r.id,"recommendation",r.recommendation,p.replacement_recommendation]);r.recommendation=p.replacement_recommendation;
 }
 need(delta.nodes.length===35&&delta.resources.length===38&&delta.routes.length===1,"delta counts");
 delta.routes[0].title="编译原理：从源代码到运行时";
 for(const k of ["nodes","resources","routes"])out[k].push(...delta[k]);
 const idx=(rows,prefix)=>{const m=new Map();for(const x of rows){need(typeof x.id==="string"&&x.id.startsWith(prefix)&&/^[a-z][a-z0-9-]*(?:\.[a-z0-9][a-z0-9-]*)+$/.test(x.id)&&!m.has(x.id),"duplicate or invalid ID "+x.id);m.set(x.id,x)}return m};
 const nodes=idx(out.nodes,"cs."),resources=idx(out.resources,"res.");idx(out.routes,"route.");
 const refs=(a,m)=>need(Array.isArray(a)&&unique(a)&&a.every(x=>m.has(x)),"invalid references");
 need(unique(out.resources.map(r=>r.resolved_url||r.requested_url)),"duplicate URL");
 const types=new Set("course_container video audio book article documentation exercise paper".split(" "));
 for(const r of delta.resources){need(types.has(r.type)&&r.audio_grade==="U"&&!r.scenes.includes("audio_only"),"resource enum/audio")}
 const items=new Set();for(const n of out.nodes){
  for(const k of ["required","suggested","next_refs"]){refs(n[k],nodes);need(!n[k].includes(n.id),"self reference")}
  refs(n.resource_refs.map(x=>x.resource_id),resources);need(n.resource_refs.every(x=>["primary","supplementary"].includes(x.role)),"role");
  for(const k of ["practice","review"])for(const x of n[k]){need(x.id.startsWith(k+".")&&!items.has(x.id)&&x.sources.length&&x.sources.every(s=>s.startsWith("https://")),"learning item");items.add(x.id)}
 }
 const active=new Set(),done=new Set();function visit(id){need(!active.has(id),"prerequisite cycle");if(done.has(id))return;active.add(id);for(const p of nodes.get(id).required)visit(p);active.delete(id);done.add(id)}
 for(const id of nodes.keys())visit(id);
 for(const r of out.routes)refs(r.node_refs,nodes);
 const route=delta.routes[0],pos=new Map(route.node_refs.map((x,i)=>[x,i]));
 need(route.id==="route.compiler.core"&&route.node_refs.length===35&&delta.nodes.every(n=>n.id.startsWith("cs.compiler.")&&pos.has(n.id)),"route coverage");
 for(const id of route.node_refs)for(const p of nodes.get(id).required)if(pos.has(p))need(pos.get(p)<pos.get(id),"route order");
 const used=new Set(delta.nodes.flatMap(n=>n.resource_refs.map(x=>x.resource_id)));need(delta.resources.every(r=>used.has(r.id)),"unused added resource");
 return {catalog:out,mapping};
}
function verify(base,fixture){
 let checks=0;const ok=(v,m)=>{if(!v)throw Error(m);checks++};const before=JSON.stringify([base,fixture]),{catalog,mapping}=compose(base,fixture);
 ok(catalog.nodes.length===70&&catalog.resources.length===58&&catalog.routes.length===6,"catalog count");
 ok(catalog.nodes.reduce((a,n)=>a+n.practice.length,0)===97&&catalog.nodes.reduce((a,n)=>a+n.review.length,0)===96,"learning count");
 for(const k of ["nodes","resources","routes"])ok(JSON.stringify(catalog[k].slice(0,base[k].length))===JSON.stringify(base[k]),"frozen prefix");
 ok(JSON.stringify(catalog.migrations)===JSON.stringify(base.migrations),"migrations unchanged");
 ok(JSON.stringify([base,fixture])===before,"inputs unchanged");
 ok(mapping.filter(m=>m[2]==="suggested").length===1,"missing optional mapping");
 ok(mapping.filter(m=>m[2]==="recommendation").length===2,"both visible corrections");
 for(const p of fixture.recommendation_revision.payload.resource_patch_proposal)ok(catalog.resources.find(r=>r.id===p.resource_id).recommendation===p.replacement_recommendation,"visible correction");
 ok(mapping.filter(m=>m[2]==="type"&&m[3]==="official_documentation").length===2,"official docs mapped");
 for(const change of [
  f=>f.bytecode_revision.comment=0,
  f=>f.bytecode_revision.payload.practice_ids.pop(),
  f=>f.bytecode_revision.payload.node_appends.push({id:"cs.compiler.bytecode-vm"}),
  f=>f.deliveries.at(-1).payload.research_support.route_patch_proposal.expected_previous_node_refs.pop(),
  f=>f.recommendation_revision.payload.resource_patch_proposal[0].expected_recommendation="stale",
  f=>f.recommendation_revision.payload.resource_patch_proposal[0].resource_id="res.missing.resource",
  f=>f.recommendation_revision.payload.resource_patch_proposal.pop(),
  f=>f.recommendation_revision.comment=0,
  f=>f.base_catalog_blob="wrong",
  f=>f.deliveries.reverse(),
  f=>f.deliveries[0].review_comment=0,
  f=>f.deliveries[0].payload.status="reviewed",
  f=>f.deliveries[1].payload.research_support.route_patch_proposal.expected_previous_node_refs.pop(),
  f=>f.deliveries[1].payload.research_support.node_next_patch_proposal[0].node_id="cs.programming.control",
  f=>f.deliveries[0].payload.node_appends[0].required.push("cs.missing.node"),
  f=>f.deliveries[0].payload.node_appends[0].required.push("cs.compiler.lexical-analysis"),
  f=>f.deliveries[0].payload.resource_appends[0].scenes.push("audio_only"),
  f=>f.deliveries[0].payload.resource_appends[1].resolved_url=f.deliveries[0].payload.resource_appends[0].resolved_url||f.deliveries[0].payload.resource_appends[0].requested_url,
  f=>f.deliveries[0].payload.node_appends[1].practice[0].id=f.deliveries[0].payload.node_appends[0].practice[0].id,
  f=>f.deliveries[0].payload.node_appends[0].resource_refs[0].role="unknown",
  f=>f.deliveries[0].payload.resource_appends[0].type="unknown",
  f=>f.deliveries[0].payload.node_appends[1].id=f.deliveries[0].payload.node_appends[0].id
 ]){
  const bad=JSON.parse(JSON.stringify(fixture));change(bad);let rejected=false;try{compose(base,bad)}catch{rejected=true}ok(rejected,"negative accepted");
 }
 return {catalog,mapping,checks};
}
const raw=readFileSync(new URL('../learn/computer-science/studio/catalog.json',import.meta.url));
const fixture=JSON.parse(readFileSync(new URL('./fixtures/cs-compiler-research-v01-v09.json',import.meta.url),'utf8'));
fixture.deliveries.push(JSON.parse(readFileSync(new URL('./fixtures/cs-compiler-research-v10.json',import.meta.url),'utf8')));
fixture.deliveries.push(JSON.parse(readFileSync(new URL('./fixtures/cs-compiler-research-v11.json',import.meta.url),'utf8')));
fixture.deliveries.push(JSON.parse(readFileSync(new URL('./fixtures/cs-compiler-research-v12.json',import.meta.url),'utf8')));
fixture.deliveries.push(JSON.parse(readFileSync(new URL('./fixtures/cs-compiler-research-v13.json',import.meta.url),'utf8')));
fixture.deliveries.push(JSON.parse(readFileSync(new URL('./fixtures/cs-compiler-research-v14.json',import.meta.url),'utf8')));
fixture.deliveries.push(JSON.parse(readFileSync(new URL('./fixtures/cs-compiler-research-v15.json',import.meta.url),'utf8')));
fixture.deliveries.push(JSON.parse(readFileSync(new URL('./fixtures/cs-compiler-research-v16.json',import.meta.url),'utf8')));
fixture.deliveries.push(JSON.parse(readFileSync(new URL('./fixtures/cs-compiler-research-v17.json',import.meta.url),'utf8')));
fixture.bytecode_revision=JSON.parse(readFileSync(new URL('./fixtures/cs-compiler-research-v15-r1.json',import.meta.url),'utf8'));
fixture.recommendation_revision=JSON.parse(readFileSync(new URL('./fixtures/cs-compiler-research-v11-r1.json',import.meta.url),'utf8'));
const hash=createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex');
if(hash!==fixture.base_catalog_blob)throw Error('frozen catalog mismatch');
const {catalog,mapping,checks}=verify(JSON.parse(raw),fixture);
console.error('compiler candidate assertions: '+checks+' passed; mapping '+JSON.stringify(mapping));
console.log(JSON.stringify(catalog,null,2));
