import {randomBytes,createHash,createPublicKey,verify as verifySignature} from "node:crypto";

const AUTH_URL="https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL="https://oauth2.googleapis.com/token";
const KEYS_URL="https://www.googleapis.com/oauth2/v3/certs";
const fail=()=>{throw new Error("Google 로그인 정보를 확인하지 못했어요. 다시 로그인해 주세요.")};
const parse=part=>JSON.parse(Buffer.from(part,"base64url").toString("utf8"));

export function createGoogleAuth({clientId,clientSecret,allowedEmails,origin,fetchImpl=fetch,now=()=>Math.floor(Date.now()/1000)}){
 const allowed=new Set(allowedEmails.map(v=>v.trim().toLowerCase()).filter(Boolean));
 if(!clientId||!clientSecret||!allowed.size)throw Error("Google OAuth 설정이 필요해요.");
 const redirectUri=new URL("/auth/google/callback",origin).href;
 let cachedKeys=[],keysExpire=0;
 async function keys(force=false){
  if(!force&&keysExpire>now())return cachedKeys;
  const r=await fetchImpl(KEYS_URL,{signal:AbortSignal.timeout(10000)});
  if(!r.ok)fail();
  const b=await r.json();if(!Array.isArray(b.keys))fail();
  cachedKeys=b.keys;const maxAge=Number(r.headers.get("cache-control")?.match(/max-age=(\d+)/)?.[1]||300);
  keysExpire=now()+Math.min(maxAge,86400);return cachedKeys;
 }
 async function validateIdToken(token,nonce){
  if(typeof token!=="string"||token.length>20000)fail();
  const parts=token.split(".");if(parts.length!==3)fail();
  let header,claims;try{header=parse(parts[0]);claims=parse(parts[1])}catch{fail()}
  if(header.alg!=="RS256"||typeof header.kid!=="string")fail();
  let key=(await keys()).find(k=>k.kid===header.kid&&k.kty==="RSA");
  if(!key)key=(await keys(true)).find(k=>k.kid===header.kid&&k.kty==="RSA");
  if(!key)fail();
  const valid=verifySignature("RSA-SHA256",Buffer.from(parts[0]+"."+parts[1]),createPublicKey({key,format:"jwk"}),Buffer.from(parts[2],"base64url"));
  const audience=Array.isArray(claims.aud)?claims.aud:[claims.aud];
  if(!valid||!["https://accounts.google.com","accounts.google.com"].includes(claims.iss)||!audience.includes(clientId)||(claims.azp&&claims.azp!==clientId)||(audience.length>1&&claims.azp!==clientId)||!Number.isFinite(claims.exp)||claims.exp<=now()||!Number.isFinite(claims.iat)||claims.iat>now()+60||claims.nonce!==nonce||typeof claims.sub!=="string"||!claims.sub||claims.sub.length>255)fail();
  if(claims.email_verified!==true||typeof claims.email!=="string"||!allowed.has(claims.email.toLowerCase())){const e=Error("허용된 Google 계정으로 로그인해 주세요.");e.code="account_not_allowed";throw e}
  return {sub:claims.sub,email:claims.email.toLowerCase()};
 }
 return {
  start(){
   const state=randomBytes(24).toString("hex"),nonce=randomBytes(24).toString("hex"),verifier=randomBytes(32).toString("base64url");
   const transaction={purpose:"google-state",sub:"google-login",state,nonce,verifier,exp:now()+300};
   const url=new URL(AUTH_URL);for(const [k,v]of Object.entries({client_id:clientId,redirect_uri:redirectUri,response_type:"code",scope:"openid email",state,nonce,code_challenge:createHash("sha256").update(verifier).digest("base64url"),code_challenge_method:"S256",prompt:"select_account"}))url.searchParams.set(k,v);
   return {url:url.href,transaction};
  },
  async complete(params,transaction){
   if(!transaction||transaction.purpose!=="google-state"||transaction.exp<=now()||transaction.exp>now()+300||params.get("state")!==transaction.state||typeof transaction.verifier!=="string"||typeof transaction.nonce!=="string")fail();
   if(params.has("error")){const e=Error("Google 로그인이 취소됐어요.");e.code="cancelled";throw e}
   const code=params.get("code");if(!code||code.length>4096)fail();
   const r=await fetchImpl(TOKEN_URL,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,code,grant_type:"authorization_code",redirect_uri:redirectUri,code_verifier:transaction.verifier}),signal:AbortSignal.timeout(10000)});
   if(!r.ok)fail();const token=await r.json();
   return validateIdToken(token.id_token,transaction.nonce);
  },
  validateIdToken
 };
}

