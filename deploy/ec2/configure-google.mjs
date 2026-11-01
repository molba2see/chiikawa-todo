import {readFileSync}from"node:fs";import{spawn}from"node:child_process";import{homedir}from"node:os";import{join}from"node:path";
const file=process.argv[2];if(!file)throw Error("Usage: node deploy/ec2/configure-google.mjs <downloaded-client-json>");
const web=JSON.parse(readFileSync(file,"utf8").replace(/^\uFEFF/,"")).web;
const origin="https://chiikawa.54.180.143.60.sslip.io",redirect=origin+"/auth/google/callback";
if(!web||typeof web.client_id!=="string"||!web.client_id.endsWith(".apps.googleusercontent.com")||typeof web.client_secret!=="string"||!/^[A-Za-z0-9_-]{8,}$/.test(web.client_secret)||!web.redirect_uris?.includes(redirect))throw Error("웹 애플리케이션 OAuth JSON과 승인된 리디렉션 URI를 확인해 주세요.");
const input={GOOGLE_CLIENT_ID:web.client_id,GOOGLE_CLIENT_SECRET:web.client_secret,ALLOWED_GOOGLE_EMAILS:"molba2see@gmail.com"};
const update='const fs=require("node:fs");const input=JSON.parse(fs.readFileSync(0,"utf8"));const path="/etc/chiikawa.env";const previous=fs.readFileSync(path,"utf8");fs.writeFileSync("/etc/chiikawa.env.before-google",previous,{mode:0o600});const keys=Object.keys(input);const lines=previous.split(/\\r?\\n/).filter(line=>line&&!keys.some(k=>line.startsWith(k+"=")));for(const key of keys)lines.push(key+"="+input[key]);fs.writeFileSync(path,lines.join("\\n")+"\\n",{mode:0o640});';
const quote=s=>"'"+s.replaceAll("'","'\\''")+"'";
function ssh(command,body=""){return new Promise((ok,fail)=>{const p=spawn("ssh",["-i",join(homedir(),".ssh","chiikawa-todo-936270100430"),"-o","IdentitiesOnly=yes","-o","StrictHostKeyChecking=yes","ec2-user@54.180.143.60",command],{stdio:["pipe","pipe","pipe"]});let out="";p.stdout.on("data",d=>out+=d);p.stderr.on("data",d=>out+=d);p.on("exit",c=>c===0?ok(out):fail(Error(out||"SSH failed")));p.stdin.end(body)})}
await ssh("sudo /opt/chiikawa-node/bin/node -e "+quote(update),JSON.stringify(input));
await ssh("sudo systemctl restart chiikawa");
let ready=false;for(let i=0;i<10;i++){try{const config=await(await fetch(origin+"/api/auth/config")).json();if(config.provider==="google"){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,1000))}
if(!ready){await ssh("sudo cp /etc/chiikawa.env.before-google /etc/chiikawa.env; sudo systemctl restart chiikawa");throw Error("Google 활성화 확인에 실패해 이전 설정으로 복구했어요.")}
console.log("Google login enabled. Allowed account: molba2see@gmail.com");

