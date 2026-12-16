import {execFileSync} from "node:child_process";
import {copyFile,readFile,writeFile,readdir,stat} from "node:fs/promises";
import {fileURLToPath} from "node:url";

process.chdir(fileURLToPath(new URL("../../",import.meta.url)));
const run = (cmd,args,env=process.env) => execFileSync(cmd,args,{stdio:"inherit",env});
run(process.execPath,["deploy/cloudflare/sources.mjs"]);
run(process.execPath,["--test","deploy/cloudflare/router.test.mjs","deploy/cloudflare/watch.test.mjs","deploy/cloudflare/private-router.test.mjs"]);
run("npm",["ci","--prefix","apps/api"]);
run("npm",["run","typecheck","--prefix","apps/api"]);
const env = {...process.env};
for (const k of Object.keys(env)) {
  if (/^(VITE_|SUPABASE_|NETLIFY_|KAREO_|CLOUDFLARE_)/.test(k)) delete env[k];
}
const commit = execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
if (!/^[a-f0-9]{40}$/.test(commit)) throw Error("Expected Git checkout");
Object.assign(env,{
  KAREO_RELEASE_SCOPE:"public-resources", VITE_KAREO_API_MODE:"real",
  VITE_KAREO_REQUIRE_SESSION_TOKEN:"true", VITE_KAREO_ENABLE_DEMO:"false",
  VITE_KAREO_PUBLIC_ANALYSIS:"true", CONTEXT:"production", COMMIT_REF:commit,
  BRANCH:process.env.WORKERS_CI_BRANCH || "cloudflare-preview",
});
run(process.execPath,["scripts/build-site.mjs"],env);
run(process.execPath,["deploy/cloudflare/private-check.mjs"],env);
await copyFile("deploy/cloudflare/_headers","dist/_headers");
const marker=JSON.parse(await readFile("dist/kareo-version.json","utf8"));
marker.commitSource="Cloudflare Git checkout";
marker.context="cloudflare-public-preview";
await writeFile("dist/kareo-version.json",JSON.stringify(marker,null,2)+"\n");
const scope=JSON.parse(await readFile("dist/kareo-public-version.json","utf8"));
if(scope.cloudPersonalCollection!==false || scope.formalConsentActivated!==false ||
   scope.publicReadApi!=="real" || scope.demo!==false) throw Error("Invalid publication scope");
for (const path of await readdir("dist",{recursive:true})) {
  if (/(^|\/)(\.env|__acceptance|bodies[.-])|\.map$/.test(path)) throw Error("Unexpected private artifact");
  if ((await stat("dist/"+path)).size>25*1024*1024) throw Error("Oversize asset: "+path);
}
