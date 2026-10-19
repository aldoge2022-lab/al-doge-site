// Private diagnostic; suppress only this credential-bearing outbound trace.
import {context} from '@opentelemetry/api';
import {suppressTracing,isTracingSuppressed} from '@opentelemetry/core';
import {AsyncLocalStorageContextManager} from '@opentelemetry/context-async-hooks';
import {createPrivateAttestationHandler} from './private-attestation-adapter.mjs';
import buildIdentity from './attestation-build-identity.json' with {type:'json'};
function fetchWithoutTracing(...args){
 let suppressed=suppressTracing(context.active());
 if(!context.with(suppressed,()=>isTracingSuppressed(context.active()))){
  // With tracing off the SDK may not have installed an async context manager.
  // Register one only in this diagnostic Lambda; never disable an existing one.
  const manager=new AsyncLocalStorageContextManager().enable();
  if(!context.setGlobalContextManager(manager)){manager.disable();throw Error('Tracing suppression unavailable');}
  suppressed=suppressTracing(context.active());
 }
 return context.with(suppressed,()=>{
  if(!isTracingSuppressed(context.active()))throw Error('Tracing suppression unavailable');
  return globalThis.fetch(...args);
 });
}
export default async function handler(request,providerContext){
 const readEnv=name=>process.env[name];
 return createPrivateAttestationHandler({readEnv,buildIdentity,fetchImpl:fetchWithoutTracing})(request,providerContext);
}
