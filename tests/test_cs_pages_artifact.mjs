import assert from "node:assert/strict";
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,symlinkSync} from "node:fs";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {required,checkPaths,inspectArtifact} from "../scripts/check_cs_pages_artifact.mjs";
assert.deepEqual(checkPaths(required),[]);
assert.equal(checkPaths(required.slice(1)).length,1);
for(const p of ["tests/fixtures/cs-studio/index.html","scripts/validate_cs_catalog.py","docs/cs-learning/catalog-contract.md","other/cs-studio/index.html"])assert.equal(checkPaths([...required,p]).length,1);
assert.deepEqual(checkPaths([...required,"docs/public.html","assets/test.css"]),[]);
const root=mkdtempSync(join(tmpdir(),"cs-pages-"));
function put(p,s=""){const f=join(root,p);mkdirSync(dirname(f),{recursive:true});writeFileSync(f,s);}
try {
  for(const p of required)put(p);
  assert.deepEqual(inspectArtifact(root),{fileCount:required.length,errors:[]});
  put("relocated/catalog.json",JSON.stringify({schema_version:"0.2.0",status:"candidate"}));
  assert(inspectArtifact(root).errors.includes("Unreviewed catalog: relocated/catalog.json"));
  put("relocated/catalog.json",JSON.stringify({schema_version:"0.2.0",status:"reviewed"}));
  assert.deepEqual(inspectArtifact(root).errors,[]);
  put("relocated/catalog.json","broken");
  assert(inspectArtifact(root).errors.includes("Unreadable catalog JSON: relocated/catalog.json"));
  rmSync(join(root,"relocated"),{recursive:true});
  symlinkSync(join(root,"index.html"),join(root,"linked.html"));
  assert(inspectArtifact(root).errors.includes("Unexpected symlink: linked.html"));
  rmSync(join(root,"linked.html"));
  const studio="learn/computer-science/studio/";
  for(const p of ["index.html","catalog.json","studio.mjs","studio.css","progress.mjs"])put(studio+p,p==="catalog.json"?JSON.stringify({schema_version:"0.2.0",status:"candidate"}):"");
  assert(inspectArtifact(root).errors.includes("Unreviewed catalog: "+studio+"catalog.json"));
  assert.deepEqual(inspectArtifact(root,{candidate:true}).errors,[]);
  put("relocated/catalog.json",JSON.stringify({schema_version:"0.2.0",status:"candidate"}));
  assert(inspectArtifact(root,{candidate:true}).errors.includes("Unreviewed catalog: relocated/catalog.json"));
  rmSync(join(root,"relocated"),{recursive:true});
  put(studio+"catalog.json",JSON.stringify({schema_version:"0.2.0",status:"fixture"}));
  assert(inspectArtifact(root,{candidate:true}).errors.includes("Unreviewed catalog: "+studio+"catalog.json"));
  rmSync(join(root,studio,"studio.mjs"));
  assert(inspectArtifact(root,{candidate:true}).errors.includes("Missing candidate route file: "+studio+"studio.mjs"));
  put("tests/fixtures/cs-studio/index.html");
  assert(inspectArtifact(root).errors.includes("Unexpected development artifact: tests/fixtures/cs-studio/index.html"));
} finally {rmSync(root,{recursive:true,force:true});}
console.log("18 isolation guard assertions PASS");
