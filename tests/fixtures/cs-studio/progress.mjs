// B-007: isolated, versioned progress model. No network or account.
function progressAPI() {
  const kinds = {nodes:"cs.", practice:"practice.", review:"review."};
  const intervals = [1,3,7,14,30];
  const day = 86400000;
  const own = (obj,key) => Object.prototype.hasOwnProperty.call(obj,key);
  const plain = x => x !== null && typeof x === "object" && !Array.isArray(x) && (Object.getPrototypeOf(x)===Object.prototype || Object.getPrototypeOf(x)===null);
  const idOk = (id,prefix) => typeof id==="string" && id.startsWith(prefix) && /^[a-z][a-z0-9-]*(\.[a-z0-9-]+)+$/.test(id);
  function check(ok,message) { if (!ok) throw new Error(message); }
  function exact(x,keys) { return plain(x) && Object.keys(x).length===keys.length && keys.every(k=>own(x,k)); }
  function empty() { return {version:1,nodes:{},practice:{},review:{},retired:{}}; }
  function record(kind,v) {
    if(kind==="nodes"){check(exact(v,["status"]) && ["learning","completed"].includes(v.status),"Invalid node status");return {status:v.status};}
    if(kind==="practice"){check(exact(v,["completed"]) && v.completed===true,"Invalid practice status");return {completed:true};}
    check(exact(v,["level","due","attempts"]) && Number.isInteger(v.level) && v.level>=0 && v.level<=intervals.length && Number.isSafeInteger(v.due) && v.due>=0 && Number.isSafeInteger(v.attempts) && v.attempts>=1 && v.attempts>=v.level,"Invalid review record");
    return {level:v.level,due:v.due,attempts:v.attempts};
  }
  function index(catalog) {
    check(catalog && catalog.schema_version==="0.2.0" && Array.isArray(catalog.nodes) && plain(catalog.migrations),"Unsupported catalog");
    const sets={nodes:new Set(),practice:new Set(),review:new Set()};
    for(const n of catalog.nodes){
      for(const [kind,items] of [["nodes",[n]],["practice",n.practice],["review",n.review]]){
        check(Array.isArray(items),"Invalid learning items");
        for(const item of items){check(item && idOk(item.id,kinds[kind])&&!sets[kind].has(item.id),"Invalid or duplicate catalog ID");sets[kind].add(item.id);}
      }
    }
    for(const [id,target] of Object.entries(catalog.migrations)){
      const kind=Object.keys(kinds).find(k=>idOk(id,kinds[k]));
      if(!kind) { check(/^(res|route)\.[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(id),"Invalid migration ID");continue; }
      check(!sets[kind].has(id) && (target===null || (idOk(target,kinds[kind])&&sets[kind].has(target))),"Invalid progress migration");
    }
    return sets;
  }
  function normalize(value,catalog) {
    check(exact(value,["version","nodes","practice","review","retired"])&&value.version===1,"Unsupported progress format");
    const live=index(catalog),out=empty(),m=catalog.migrations;
    check(plain(value.retired),"Invalid retired records");
    for(const [id,entry] of Object.entries(value.retired)){
      const kind=Object.keys(kinds).find(k=>idOk(id,kinds[k]));
      check(kind&&exact(entry,["kind","record"])&&entry.kind===kind&&!live[kind].has(id),"Invalid retired entry");
      out.retired[id]={kind,record:record(kind,entry.record)};
    }
    for(const kind of Object.keys(kinds)){
      check(plain(value[kind]),"Invalid progress collection");
      for(const [id,v] of Object.entries(value[kind])){
        check(idOk(id,kinds[kind])&&!own(out.retired,id),"Invalid or duplicate progress ID");
        const clean=record(kind,v);
        const target=live[kind].has(id)?id:own(m,id)?m[id]:undefined;
        check(target!==undefined,"Unknown progress ID: "+id);
        if(target===null){out.retired[id]={kind,record:clean};continue;}
        check(!own(out[kind],target),"Migration collision: "+target);
        out[kind][target]=clean;
      }
    }
    return out;
  }
  function importText(text,catalog) {
    check(typeof text==="string"&&text.length<=2000000,"Invalid or oversized progress file");
    return normalize(JSON.parse(text),catalog);
  }
  function open(storage,key,catalog) {
    let current=empty();
    const initial=storage.getItem(key);
    if(initial!==null)current=importText(initial,catalog);
    function save(next){
      const clean=normalize(next,catalog);
      storage.setItem(key,JSON.stringify(clean));
      current=clean;
      return snapshot();
    }
    function snapshot(){return JSON.parse(JSON.stringify(current));}
    return {snapshot,exportText:()=>JSON.stringify(current,null,2),replace:text=>save(importText(text,catalog)),
      node(id,status){const next=snapshot();next.nodes[id]={status};return save(next);},
      practice(id){const next=snapshot();next.practice[id]={completed:true};return save(next);},
      review(id,recalled,now=Date.now()){
        check(typeof recalled==="boolean"&&Number.isSafeInteger(now)&&now>=0&&now<=Number.MAX_SAFE_INTEGER-30*day,"Invalid review input");
        const next=snapshot(),prior=next.review[id];
        const level=recalled?Math.min((prior?.level||0)+1,intervals.length):0;
        next.review[id]={level,due:now+(level?intervals[level-1]:0)*day,attempts:(prior?.attempts||0)+1};
        return save(next);
      }
    };
  }
  function due(record,now=Date.now()){return !record || record.due<=now;}
  return {empty,normalize,importText,open,due};
}
export const progress = progressAPI();
