/* Aggregate activity for al-doge.it. No identifiers, storage or form data. */
(() => {
  const page = document.currentScript?.dataset.page;
  if (!['home','menu','vote','booking'].includes(page) || navigator.globalPrivacyControl === true || navigator.doNotTrack === '1') return;
  const tags = {google:'google',facebook:'facebook',instagram:'instagram',qr:'qr'};
  function source() {
    try {
      const current = new URL(location.href);
      const tag = current.searchParams.get('utm_source')?.toLowerCase();
      if (tag && Object.hasOwn(tags,tag)) return tags[tag];
      if (!document.referrer) return 'direct_or_unknown';
      const host = new URL(document.referrer).hostname.toLowerCase();
      if (host === location.hostname || host === 'al-doge.it' || host === 'www.al-doge.it') return null;
      if (host === 'google.it' || host === 'www.google.it' || host === 'google.com' || host.endsWith('.google.com')) return 'google';
      if (host === 'facebook.com' || host.endsWith('.facebook.com')) return 'facebook';
      if (host === 'instagram.com' || host.endsWith('.instagram.com')) return 'instagram';
      return 'other';
    } catch { return 'direct_or_unknown'; }
  }
  function count(event,channel) {
    const url = '/.netlify/functions/site-metric?event='+encodeURIComponent(event)+'&page='+encodeURIComponent(page)+(channel?'&source='+encodeURIComponent(channel):'');
    try { fetch(url,{method:'POST',keepalive:true,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'}).catch(()=>{}); } catch {}
  }
  count('page_open');
  const channel=source(); if(channel) count('landing',channel);
  document.addEventListener('click',e=>{
    if(!e.isTrusted) return;
    const a=e.target.closest?.('a[href]');
    if(a){
      const href=a.getAttribute('href')||'';
      if(href.startsWith('tel:')) return count(a.closest('.home-teglia')?'call_teglia':'call');
      try{
        const u=new URL(href,location.href);
        if(u.hostname==='maps.app.goo.gl'||(u.hostname==='www.google.com'&&u.pathname.startsWith('/maps'))) return count('directions');
        if(u.origin===location.origin && /^\/promozioni-voto(?:\.html)?\/?$/.test(u.pathname)) return count('open_vote');
      }catch{}
    }
    if(page==='vote'&&e.target.closest?.('button.vote')) count('vote_click');
  },true);
  if(page==='menu'){
    let searched=false;
    document.getElementById('search')?.addEventListener('input',e=>{
      if(!searched && e.isTrusted && e.target.value.trim().length>0){searched=true;count('menu_search');}
    });
  }
  if(page==='booking'){
    document.addEventListener('aldoge-booking-outcome',e=>{
      if(e.detail==='sent') count('booking_sent');
      if(e.detail==='error') count('booking_error');
    });
  }
})();