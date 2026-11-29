import {progress} from "./fixtures/cs-studio/progress.mjs";
function suite(api) {
  const catalog={schema_version:"0.2.0",nodes:[{id:"cs.fixture.one",practice:[{id:"practice.fixture.one"}],review:[{id:"review.fixture.one"}]}],migrations:{"cs.fixture.old":"cs.fixture.one","practice.fixture.retired":null}};
  const disk=new Map(),storage={getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v)};
  let n=0;
  function eq(a,b){if(JSON.stringify(a)!==JSON.stringify(b))throw Error("Mismatch: "+JSON.stringify(a)+" != "+JSON.stringify(b));n++;}
  function rejects(fn){let thrown=false;try{fn()}catch(e){thrown=true}eq(thrown,true);}
  const store=api.open(storage,"test",catalog);
  eq(store.snapshot(),api.empty());
  store.node("cs.fixture.one","learning");
  store.practice("practice.fixture.one");
  store.review("review.fixture.one",true,1000);
  eq(store.snapshot().review["review.fixture.one"],{level:1,due:86401000,attempts:1});
  eq(api.due(store.snapshot().review["review.fixture.one"],86400999),false);
  eq(api.due(store.snapshot().review["review.fixture.one"],86401000),true);
  store.review("review.fixture.one",true,86401000);
  eq(store.snapshot().review["review.fixture.one"].due,345601000);
  store.review("review.fixture.one",false,345601000);
  eq(store.snapshot().review["review.fixture.one"],{level:0,due:345601000,attempts:3});
  eq(api.open(storage,"test",catalog).snapshot(),store.snapshot());
  const saved=store.exportText(),before=disk.get("test");
  for(const raw of ["{",JSON.stringify({...api.empty(),version:2}),JSON.stringify({...api.empty(),nodes:{"cs.unknown":{status:"completed"}}}),JSON.stringify({...api.empty(),review:{"review.fixture.one":{level:4,due:-1,attempts:1}}}),JSON.stringify({...api.empty(),nodes:{"cs.fixture.old":{status:"learning"},"cs.fixture.one":{status:"completed"}}})]){
    rejects(()=>store.replace(raw));eq(store.exportText(),saved);eq(disk.get("test"),before);
  }
  const migrated=api.empty();migrated.nodes["cs.fixture.old"]={status:"completed"};migrated.practice["practice.fixture.retired"]={completed:true};
  store.replace(JSON.stringify(migrated));
  eq(store.snapshot().nodes,{"cs.fixture.one":{status:"completed"}});
  eq(store.snapshot().retired,{"practice.fixture.retired":{kind:"practice",record:{completed:true}}});
  eq(api.open(storage,"test",catalog).snapshot(),store.snapshot());
  const frozen=store.exportText();storage.setItem=()=>{throw Error("quota")};rejects(()=>store.node("cs.fixture.one","learning"));eq(store.exportText(),frozen);
  rejects(()=>api.normalize(api.empty(),{...catalog,migrations:{"cs.fixture.old":"practice.fixture.one"}}));
  rejects(()=>api.open({getItem:()=>"{",setItem:()=>{throw Error("must not write")}},"bad",catalog));
  return n;
}
console.log("progress assertions passed:",suite(progress));
