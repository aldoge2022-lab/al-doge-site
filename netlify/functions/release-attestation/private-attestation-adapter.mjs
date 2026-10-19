// Review package only: no handler is installed and no environment/network I/O
// occurs on import. Expected identity comes ONLY from verified signed authority,
// never from unsigned request fields or a URL/body override.
import {createHmac,timingSafeEqual} from 'node:crypto';
import {attestServerCredential} from './credential-attestation-probe.mjs';
export const SITE_ID='698d9e9f-1818-4f04-bb53-20b72a9496a5';
export const ROUTE='/.netlify/functions/release-attestation';
const AUTH_ENV='DOGE_RELEASE_ATTESTATION_SECRET';
const MAX_AGE=60;
const enc=b=>Buffer.from(b).toString('base64url');
const decode=s=>{
 if(typeof s!=='string'||!/^[A-Za-z0-9_-]+$/.test(s))throw Error('Invalid encoding');
 const b=Buffer.from(s,'base64url');if(b.toString('base64url')!==s)throw Error('Noncanonical encoding');return b;
};
function authKey(secret){const b=decode(secret);if(b.length!==32)throw Error('Independent 32-byte diagnostic key required');return b;}
function validRecord(c,now){
 return c&&Object.keys(c).sort().join(',')==='commit,deployId,expiresAt,issuedAt,method,nonce,path,scope,siteId,v'&&
  c.v===1&&c.scope==='promotion-vote-service-attestation'&&c.siteId===SITE_ID&&
  /^[a-f0-9]{24}$/.test(c.deployId)&&/^[a-f0-9]{40}$/.test(c.commit)&&
  /^[a-f0-9]{32}$/.test(c.nonce)&&c.method==='POST'&&c.path===ROUTE&&
  Number.isSafeInteger(c.issuedAt)&&Number.isSafeInteger(c.expiresAt)&&
  c.issuedAt<=now&&c.expiresAt>now&&c.expiresAt>c.issuedAt&&c.expiresAt-c.issuedAt<=MAX_AGE;
}
// Offline signer: caller must first obtain a control-plane record independently.
// No credential generation, persistence, shell command, logging or fetch here.
export function signReleaseAuthorization(record,secret,now=Math.floor(Date.now()/1000)){
 if(!validRecord(record,now))throw Error('Invalid release authorization');
 const key=authKey(secret);
 try{const payload=enc(JSON.stringify(record));return 'DOGERelease '+payload+'.'+createHmac('sha256',key).update(payload).digest('base64url');}
 finally{key.fill(0);}
}
function verifyAuthorization(header,secret,now){
 let key;
 try{
  if(typeof header!=='string'||header.length>1400||!header.startsWith('DOGERelease '))return null;
  const parts=header.slice(12).split('.');if(parts.length!==2)return null;
  key=authKey(secret);const signature=decode(parts[1]);
  const expected=createHmac('sha256',key).update(parts[0]).digest();
  if(signature.length!==expected.length||!timingSafeEqual(signature,expected))return null;
  const bytes=decode(parts[0]);if(bytes.length>900)return null;
  const claims=JSON.parse(bytes.toString('utf8'));return validRecord(claims,now)?claims:null;
 }catch{return null;}finally{key?.fill(0);}
}
const headers={
 'Content-Type':'application/json', 'Cache-Control':'no-store',
 'CDN-Cache-Control':'no-store', 'Netlify-CDN-Cache-Control':'no-store',
 'X-Content-Type-Options':'nosniff', 'Vary':'Authorization',
};
const reply=(status,payload)=>new Response(JSON.stringify(payload),{status,headers});
export function createPrivateAttestationHandler({readEnv,buildIdentity,fetchImpl,now=()=>Math.floor(Date.now()/1000)}){
 if(typeof readEnv!=='function'||typeof fetchImpl!=='function')throw Error('Explicit runtime dependencies required');
 // Freeze the reviewed build identity against subsequent mutation by a caller.
 const build=Object.freeze({deployId:buildIdentity?.deployId,commit:buildIdentity?.commit});
 return async function privateAttestation(request,context){
  try{
   const url=new URL(request.url);
   if(url.pathname!==ROUTE||url.search||request.body!==null)return reply(400,{verified:false});
   if(request.method!=='POST')return reply(405,{verified:false});
   const authority=verifyAuthorization(request.headers.get('Authorization'),readEnv(AUTH_ENV),now());
   if(!authority)return reply(401,{verified:false});
   if(context?.site?.id!==SITE_ID||context?.deploy?.context!=='production'||
     context?.deploy?.id!==authority.deployId||build.deployId!==authority.deployId||build.commit!==authority.commit)
    return reply(409,{verified:false});
   const serviceKey=readEnv('SUPABASE_SERVICE_ROLE_KEY');
   // Independence is mandatory; the diagnostic authority cannot be a database
   // credential, including an accidental duplicate of a future opaque key.
   if(serviceKey===readEnv(AUTH_ENV))return reply(503,{verified:false});
   const result=await attestServerCredential({
    env:{SUPABASE_URL:readEnv('SUPABASE_URL'),SUPABASE_SERVICE_ROLE_KEY:serviceKey},
    providerIdentity:{siteId:context.site.id,deployId:context.deploy.id,context:context.deploy.context},
    buildIdentity:build,expectedDeployId:authority.deployId,expectedCommit:authority.commit,fetchImpl,
   });
   return reply(result.checks.verified?200:503,{...result,commit:authority.commit,authorizationNonce:authority.nonce});
  }catch{
   // Never emit exception details, request headers, credentials or raw data.
   return reply(503,{verified:false});
  }
 };
}
