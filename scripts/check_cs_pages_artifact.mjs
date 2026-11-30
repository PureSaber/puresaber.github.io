// V-030-01: validate actual output of a non-deploying Pages build.
import {lstatSync,readdirSync,readFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";

export const required = ["index.html","learn/index.html","learn/computer-science/index.html","assets/sections.css","mobile/index.html"];
export function checkPaths(paths) {
  const files=new Set(paths);
  const errors=required.filter(p=>!files.has(p)).map(p=>"Missing existing page/asset: "+p);
  for(const path of files){
    const parts=path.split("/");
    if(parts[0]==="tests"||parts[0]==="scripts"||path==="docs/cs-learning"||path.startsWith("docs/cs-learning/")||parts.includes("cs-studio"))
      errors.push("Unexpected development artifact: "+path);
  }
  return errors.sort();
}
export const studioPath="learn/computer-science/studio/";
export function inspectArtifact(root,{candidate=false}={}){
  const paths=[],errors=[];
  if(!lstatSync(root).isDirectory())throw Error("Build output must be a real directory");
  function walk(dir,relative){
    for(const name of readdirSync(dir)){
      const full=join(dir,name),path=relative?relative+"/"+name:name,stat=lstatSync(full);
      if(stat.isSymbolicLink()){errors.push("Unexpected symlink: "+path);continue;}
      if(stat.isDirectory()){walk(full,path);continue;}
      if(!stat.isFile()){errors.push("Unexpected special file: "+path);continue;}
      paths.push(path);
      if(name==="catalog.json"){
        let data;
        try{data=JSON.parse(readFileSync(full,"utf8"));}
        catch{errors.push("Unreadable catalog JSON: "+path);continue;}
        if(data&&typeof data==="object"&&"schema_version" in data&&["candidate","fixture"].includes(data.status)&&!(candidate&&path===studioPath+"catalog.json"&&data.status==="candidate"))
          errors.push("Unreviewed catalog: "+path);
      }
    }
  }
  walk(root,"");
  if(candidate){
    for(const name of ["index.html","catalog.json","studio.mjs","studio.css","progress.mjs"]){
      if(!paths.includes(studioPath+name))errors.push("Missing candidate route file: "+studioPath+name);
    }
  }
  return {fileCount:paths.length,errors:[...errors,...checkPaths(paths)].sort()};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  if(process.argv.length!==3&&!(process.argv.length===4&&process.argv[3]==="--candidate")){console.error("Usage: node scripts/check_cs_pages_artifact.mjs BUILD_OUTPUT [--candidate]");process.exitCode=2;}
  else {
    try{
      const result=inspectArtifact(process.argv[2],{candidate:process.argv[3]==="--candidate"});
      console.log(JSON.stringify(result,null,2));
      if(result.errors.length)process.exitCode=1;
    }catch(error){console.error(error.message);process.exitCode=1;}
  }
}
