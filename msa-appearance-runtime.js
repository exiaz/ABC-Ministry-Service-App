// Client-side runtime applying published Appearance Editor tokens (5C).
// Strictly opt-in: if the endpoint returns 404 or is unreachable, built-in Pil tokens stay unchanged.
// Display-only: never modifies authorization, never injects HTML, applies only allowlisted CSS custom properties.
const HEX=/^#[0-9a-f]{6}$/;
const THEMES={
  'pil-abc':{surfaceSoft:'#f6f6f6',accentYellow:'#f8ed32'},
  hangat:{surfaceSoft:'#faf6f0',accentYellow:'#f5de50'},
  tenang:{surfaceSoft:'#f2f6fa',accentYellow:'#f8ed32'}
};
const FONTS={
  'baloo-nunito':{display:'"Baloo 2","Nunito Sans",system-ui,sans-serif',body:'"Nunito Sans",system-ui,sans-serif'},
  'nunito-clean':{display:'"Nunito Sans",system-ui,sans-serif',body:'"Nunito Sans",system-ui,sans-serif'},
  'system-sans':{display:'system-ui,"Segoe UI",sans-serif',body:'system-ui,"Segoe UI",sans-serif'}
};
const darken=hex=>'#'+[1,3,5].map(i=>Math.max(0,Math.min(255,Math.round(parseInt(hex.slice(i,i+2),16)*0.82))).toString(16).padStart(2,'0')).join('');

let cachedConfig=null,loadPromise=null;

export function applyAppearanceConfig(config,target=document.documentElement){
  if(!config||typeof config!=='object')return;
  const targets=[target,document.body].filter(Boolean);
  const set=(k,v)=>{for(const el of targets)el.style.setProperty(k,v);};
  const theme=THEMES[config.theme];
  if(theme){set('--surface-soft',theme.surfaceSoft);set('--accent-yellow',theme.accentYellow);}
  if(typeof config.primaryColor==='string'&&HEX.test(config.primaryColor)){
    set('--primary',config.primaryColor);set('--primary-hover',darken(config.primaryColor));
  }
  if(typeof config.accentTextColor==='string'&&HEX.test(config.accentTextColor)){
    set('--accent-3-text',config.accentTextColor);set('--focus-ring',config.accentTextColor);
  }
  const font=FONTS[config.font];
  if(font){set('--font-display',font.display);set('--font-body',font.body);}
  if(target===document.documentElement){
    const brandImg=document.querySelector('#portal-brand .brand-logo, #msa-navigation .brand-logo');
    if(brandImg)brandImg.hidden=config.logoMode==='text-only';
    const brandCopy=document.querySelector('#portal-brand .brand-copy, #msa-navigation .brand-copy');
    if(brandCopy&&typeof config.brandTitle==='string'&&config.brandTitle.trim()){
      brandCopy.textContent=config.brandSubtitle?config.brandTitle+' · '+config.brandSubtitle:config.brandTitle;
    }
    const kicker=document.querySelector('.msa-welcome-kicker');
    if(kicker&&typeof config.welcomeKicker==='string'&&config.welcomeKicker.trim())kicker.textContent=config.welcomeKicker;
    const headline=document.querySelector('#welcome-title');
    if(headline&&typeof config.welcomeHeadline==='string'&&config.welcomeHeadline.trim())headline.textContent=config.welcomeHeadline;
    const lead=document.querySelector('#portal-welcome .ui-auth__lead');
    if(lead&&typeof config.welcomeLead==='string'&&config.welcomeLead.trim())lead.textContent=config.welcomeLead;
  }
}

export function applyWidgetVisibility(config){
  const w=config?.widgets;
  if(!w||typeof w!=='object')return;
  const map={today:'portal-today',tasks:'portal-tasks',leader:'portal-leader',services:'portal-services',organization:'portal-org'};
  for(const [key,id] of Object.entries(map)){
    const el=document.getElementById(id);
    if(el&&w[key]===false)el.hidden=true;
  }
}

export function getPublishedAppearance(){return cachedConfig;}

export async function loadPublishedAppearance(){
  if(cachedConfig)return cachedConfig;
  if(!loadPromise){
    loadPromise=(async()=>{
      try{
        const r=await fetch('/appearance/published',{cache:'no-store',signal:AbortSignal.timeout(5000)});
        if(!r.ok)return null;
        const data=await r.json();
        if(!data||typeof data.config!=='object')return null;
        cachedConfig=data.config;
        applyAppearanceConfig(cachedConfig);
        return cachedConfig;
      }catch{return null;}
    })();
  }
  return loadPromise;
}
