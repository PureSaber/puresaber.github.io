import {progress} from "../learn/computer-science/studio/progress.mjs";
async function suite(api) {
  const catalog={schema_version:"0.2.0",nodes:[
    {id:"cs.fixture.one",practice:[{id:"practice.fixture.one"}],review:[{id:"review.fixture.one"}]},
    {id:"cs.fixture.two",practice:[{id:"practice.fixture.two"}],review:[{id:"review.fixture.two"}]}
  ],migrations:{"cs.fixture.old":"cs.fixture.one","practice.fixture.retired":null}};
  const disk=new Map(),storage={getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v)};
  const tails=new Map();
  const locks={request(name,options,fn){
    if(options.mode!=="exclusive")throw Error("Expected exclusive lock");
    const result=(tails.get(name)||Promise.resolve()).then(fn);
    tails.set(name,result.catch(()=>{}));return result;
  }};
  let n=0;
  function eq(a,b){if(JSON.stringify(a)!==JSON.stringify(b))throw Error("Mismatch: "+JSON.stringify(a)+" != "+JSON.stringify(b));n++;}
  async function rejects(fn){let thrown=false;try{await fn()}catch(e){thrown=true}eq(thrown,true);}
  const store=api.open(storage,"test",catalog,locks);
  const peer=api.open(storage,"test",catalog,locks);
  eq(store.snapshot(),api.empty());
  await store.node("cs.fixture.one","learning");
  await store.practice("practice.fixture.one");
  await store.review("review.fixture.one",true,1000);
  eq(store.snapshot().review["review.fixture.one"],{level:1,due:86401000,attempts:1});
  eq(api.due(store.snapshot().review["review.fixture.one"],86400999),false);
  eq(api.due(store.snapshot().review["review.fixture.one"],86401000),true);
  await store.review("review.fixture.one",true,86401000);
  eq(store.snapshot().review["review.fixture.one"].due,345601000);
  await store.review("review.fixture.one",false,345601000);
  eq(store.snapshot().review["review.fixture.one"],{level:0,due:345601000,attempts:3});
  eq(peer.snapshot(),store.snapshot());
  const saved=store.exportText(),before=disk.get("test");
  for(const raw of ["{",JSON.stringify({...api.empty(),version:2}),JSON.stringify({...api.empty(),nodes:{"cs.unknown":{status:"completed"}}}),JSON.stringify({...api.empty(),review:{"review.fixture.one":{level:4,due:-1,attempts:1}}}),JSON.stringify({...api.empty(),nodes:{"cs.fixture.old":{status:"learning"},"cs.fixture.one":{status:"completed"}}}),JSON.stringify({...api.empty(),review:{"review.fixture.one":{level:1,due:Number.MAX_SAFE_INTEGER,attempts:1}}})]){
    await rejects(()=>store.replace(raw));eq(store.exportText(),saved);eq(disk.get("test"),before);
  }
  const migrated=api.empty();migrated.nodes["cs.fixture.old"]={status:"completed"};migrated.practice["practice.fixture.retired"]={completed:true};
  await store.replace(JSON.stringify(migrated));
  eq(store.snapshot().nodes,{"cs.fixture.one":{status:"completed"}});
  eq(store.snapshot().retired,{"practice.fixture.retired":{kind:"practice",record:{completed:true}}});
  eq(peer.snapshot(),store.snapshot());
  // Two separate instances, overlapping operations in the same storage and lock domain.
  await Promise.all([store.node("cs.fixture.one","learning"),peer.node("cs.fixture.two","completed"),store.practice("practice.fixture.one"),peer.practice("practice.fixture.two"),store.review("review.fixture.one",true,1000),peer.review("review.fixture.two",true,2000)]);
  const both=api.open(storage,"test",catalog,locks).snapshot();
  eq(both.nodes,{"cs.fixture.one":{status:"learning"},"cs.fixture.two":{status:"completed"}});
  eq(Object.keys(both.practice).length,2);eq(Object.keys(both.review).length,2);
  // Same record: ordered explicit status/mark wins; recall attempts are accumulated.
  await Promise.all([store.node("cs.fixture.one","completed"),peer.node("cs.fixture.one","")]);
  eq(store.snapshot().nodes,{"cs.fixture.two":{status:"completed"}});
  await Promise.all([store.practice("practice.fixture.one",true),peer.practice("practice.fixture.one",false)]);
  eq(store.snapshot().practice,{"practice.fixture.two":{completed:true}});
  await Promise.all([store.review("review.fixture.one",true,1000),peer.review("review.fixture.one",false,1000)]);
  eq(store.snapshot().review["review.fixture.one"],{level:0,due:1000,attempts:3});
  await rejects(()=>store.node("cs.fixture.unknown",""));await rejects(()=>store.practice("practice.fixture.unknown",false));
  const stale=store.token();
  await peer.node("cs.fixture.one","completed");
  const current=store.exportText(),rawCurrent=disk.get("test");
  await rejects(()=>store.replace(JSON.stringify(api.empty()),stale));eq(store.exportText(),current);eq(disk.get("test"),rawCurrent);
  await store.replace(JSON.stringify(api.empty()),store.token());eq(peer.snapshot(),api.empty());
  // A replacement queued behind a write with an older baseline must fail.
  const queued=store.token();
  const write=peer.node("cs.fixture.two","learning");
  await rejects(()=>store.replace(JSON.stringify(api.empty()),queued));await write;
  eq(store.snapshot().nodes,{"cs.fixture.two":{status:"learning"}});
  // TimeClip boundary: exact last valid date accepted; overflow leaves disk unchanged.
  const max=8640000000000000,day=86400000;
  await store.review("review.fixture.one",true,max-day);
  eq(store.snapshot().review["review.fixture.one"].due,max);
  eq(Number.isNaN(new Date(max).getTime()),false);
  const frozen=store.exportText(),frozenRaw=disk.get("test");
  await rejects(()=>peer.review("review.fixture.one",true,max));
  await rejects(()=>peer.review("review.fixture.one",false,max+1));
  eq(store.exportText(),frozen);eq(disk.get("test"),frozenRaw);
  const readOnly=api.open(storage,"test",catalog);
  eq(readOnly.writable,false);eq(readOnly.exportText(),frozen);
  await rejects(()=>readOnly.node("cs.fixture.one","completed"));eq(disk.get("test"),frozenRaw);
  const set=storage.setItem;storage.setItem=()=>{throw Error("quota")};
  await rejects(()=>store.node("cs.fixture.one","learning"));eq(store.exportText(),frozen);eq(disk.get("test"),frozenRaw);
  storage.setItem=set;
  await store.node("cs.fixture.one","learning");eq(peer.snapshot().nodes["cs.fixture.one"].status,"learning");
  await rejects(()=>api.normalize(api.empty(),{...catalog,migrations:{"cs.fixture.old":"practice.fixture.one"}}));
  await rejects(()=>api.open({getItem:()=>"{",setItem:()=>{throw Error("must not write")}},"bad",catalog,locks));
  // V-015-01: exact UTF-8 budget shared by file, storage and compact export.
  const limit=api.maxBytes;
  const makeNear=(size)=>{
    const value=api.empty(),entry={kind:"nodes",record:{status:"completed"}};
    value.retired["cs.retired.a"]=entry;
    const delta=size-JSON.stringify(value).length;
    delete value.retired["cs.retired.a"];
    value.retired["cs.retired.a"+"x".repeat(delta)]=entry;
    return JSON.stringify(value);
  };
  const boundary=makeNear(limit);
  eq(boundary.length,limit);
  await store.replace(boundary);
  eq(store.exportText()===boundary,true);
  eq(api.open(storage,"test",catalog,locks).exportText()===boundary,true);
  await peer.replace(store.exportText());eq(disk.get("test")===boundary,true);
  await rejects(()=>store.node("cs.fixture.one","completed"));eq(disk.get("test")===boundary,true);
  await rejects(()=>store.practice("practice.fixture.one"));eq(disk.get("test")===boundary,true);
  await rejects(()=>store.review("review.fixture.one",true,1000));eq(disk.get("test")===boundary,true);
  await rejects(()=>store.replace(boundary+" "));eq(disk.get("test")===boundary,true);
  // Many valid short retired IDs, not just an unusually long identifier.
  const many=api.empty();
  for(let i=0;i<22000;i++)many.retired["cs.retired."+i.toString(36)]={kind:"nodes",record:{status:"completed"}};
  const remain=limit-10-JSON.stringify(many).length;
  const padding=api.empty();padding.retired["cs.retired.a"]={kind:"nodes",record:{status:"completed"}};
  const overhead=JSON.stringify(padding).length-JSON.stringify(api.empty()).length+1;
  many.retired["cs.retired.a"+"x".repeat(remain-overhead)]={kind:"nodes",record:{status:"completed"}};
  const manyRaw=JSON.stringify(many);
  eq(manyRaw.length,limit-10);
  await store.replace(manyRaw);
  await rejects(()=>peer.node("cs.fixture.one","completed"));eq(disk.get("test")===manyRaw,true);
  // Migration into the archive adds wrapper fields; preflight normalized size too.
  const old="cs.fixture.old";
  const retiring={...catalog,migrations:{...catalog.migrations,[old]:null}};
  const migration=JSON.parse(makeNear(limit-100));
  migration.nodes[old]={status:"completed"};
  const migrateRaw=JSON.stringify(migration);
  const migratedRaw=JSON.stringify(api.normalize(migration,retiring));
  const extra=limit-migrateRaw.length;
  const oldKey=Object.keys(migration.retired)[0],entry=migration.retired[oldKey];
  delete migration.retired[oldKey];migration.retired[oldKey+"x".repeat(extra)]=entry;
  const tooLargeAfterMigration=JSON.stringify(migration);
  eq(tooLargeAfterMigration.length,limit);eq(migratedRaw.length>migrateRaw.length,true);
  const migrationStore=api.open(storage,"migration",retiring,locks);
  await migrationStore.node("cs.fixture.one","learning");
  const migrationBefore=migrationStore.token();
  await rejects(()=>migrationStore.replace(tooLargeAfterMigration));
  eq(migrationStore.token()===migrationBefore,true);
  await migrationStore.replace(migrateRaw);
  eq(migrationStore.snapshot().retired[old],{kind:"nodes",record:{status:"completed"}});
  await migrationStore.replace(migrationStore.exportText());
  eq(migrationStore.snapshot().retired[old].record.status,"completed");
  // Unicode whitespace is invalid JSON; Unicode inside a valid record is invalid ID.
  // A valid JSON object with an overwritten Unicode property still must obey input byte budget.
  const small=JSON.stringify(api.empty());
  const unicode='{"nodes":{"ignored":"'+"😀".repeat(500000)+'"},'+small.slice(1);
  eq(unicode.length<limit,true);
  await rejects(()=>store.replace(unicode));eq(disk.get("test")===manyRaw,true);
  await store.replace(small);eq(store.snapshot(),api.empty());
  return n;
}
console.log("progress assertions passed:",await suite(progress));
