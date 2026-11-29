import {readFileSync,existsSync} from "node:fs";
const root=new URL("./fixtures/cs-studio/",import.meta.url);
const catalog=JSON.parse(readFileSync(new URL("catalog.json",root),"utf8"));
const studio=readFileSync(new URL("studio.mjs",root),"utf8");
const count=check(catalog,studio,file=>existsSync(new URL(file,root)));
console.log(count+" catalog integration checks PASS");
function check(catalog,studio,exists){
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
  ok(catalog.status==="candidate","candidate only");
  return count;
}
