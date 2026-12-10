// Replacement for the EXISTING al-doge-site function, not an extra C1 function.
// Activation, migration and the website release require separate approval.
const eventsByPage={home:new Set(['page_open','landing','call','call_teglia','directions','open_vote']),menu:new Set(['page_open','landing','call','directions','open_vote','menu_search']),vote:new Set(['page_open','landing','call','vote_click']),booking:new Set(['page_open','landing','call','booking_sent','booking_error'])};
const sources=new Set(['google','facebook','instagram','qr','direct_or_unknown','other']);
const origins=new Set(['https://al-doge.it','https://www.al-doge.it']);
const backend='https://nrqvembxxdvltfmqsibf.supabase.co',site='698d9e9f-1818-4f04-bb53-20b72a9496a5';
const reply=status=>new Response(null,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export function createMetricHandler({env=process.env,upstream=fetch}={}){
  return async function(request,context){
    if(request.method!=='POST')return reply(405);
    const url=new URL(request.url),origin=request.headers.get('origin');
    if(!origins.has(origin)||(request.headers.get('sec-fetch-site')??'same-origin')!=='same-origin')return reply(403);
    const keys=Array.from(url.searchParams.keys());
    if(new Set(keys).size!==keys.length||keys.some(k=>!['event','page','source'].includes(k)))return reply(400);
    const page=url.searchParams.get('page'),event=url.searchParams.get('event'),source=url.searchParams.get('source');
    if(!Object.hasOwn(eventsByPage,page)||!eventsByPage[page].has(event))return reply(400);
    if(event==='landing'?!sources.has(source):source!==null)return reply(400);
    if(env.DOGE_SITE_ACTIVITY_CAPTURE!=='enabled-v1')return reply(204);
    // Deploy previews must never contribute to production statistics.
    if(context?.site?.id!==site||context?.deploy?.context!=='production')return reply(503);
    if(env.SUPABASE_URL!==backend||!env.SUPABASE_SERVICE_ROLE_KEY||!/^[a-f0-9]{24}$/.test(context.deploy.id))return reply(503);
    try{
      const response=await upstream(backend+'/rest/v1/rpc/record_doge_website_activity_v1',{method:'POST',headers:{'Content-Type':'application/json',apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY},body:JSON.stringify({p_page:page,p_event:event,p_deploy_id:context.deploy.id}),signal:AbortSignal.timeout(4000),redirect:'error'});
      if(!response.ok||await response.text()!=='true')return reply(503);
      return reply(204);
    }catch{return reply(503);} // No retry, raw error, credential, identifier or form contents in logs.
  };
}
export default createMetricHandler();
export const config={rateLimit:{action:'rate_limit',aggregateBy:['domain','ip'],windowSize:60,windowLimit:120}};
