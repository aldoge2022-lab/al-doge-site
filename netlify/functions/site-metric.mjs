const eventsByPage = {
  home: new Set(['landing','call','call_teglia','directions','open_vote']),
  menu: new Set(['landing','call','directions','open_vote','menu_search']),
  vote: new Set(['landing','call','vote_click']),
  booking: new Set(['landing','call','booking_sent','booking_error'])
};
const sources = new Set(['google','facebook','instagram','qr','direct_or_unknown','other']);
const origins = new Set(['https://al-doge.it','https://www.al-doge.it']);
const reply = (status) => new Response(null,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export default async function (request) {
  if(request.method!=='POST') return reply(405);
  const url = new URL(request.url);
  const origin=request.headers.get('origin');
  if(!origins.has(origin)||(request.headers.get('sec-fetch-site') ?? 'same-origin')!=='same-origin') return reply(403);
  const keys=Array.from(url.searchParams.keys());
  if(new Set(keys).size!==keys.length || keys.some(k=>!['event','page','source'].includes(k))) return reply(400);
  const page=url.searchParams.get('page'), event=url.searchParams.get('event'), source=url.searchParams.get('source');
  if(!Object.hasOwn(eventsByPage,page)||!eventsByPage[page].has(event)) return reply(400);
  if(event==='landing'?!sources.has(source):source!==null) return reply(400);
  // No application log, database write, identifier, cookie or raw form contents.
  // Aggregate successful requests by the fixed event/page/source values in hosting statistics.
  return reply(204);
}