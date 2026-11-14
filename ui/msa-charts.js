// Grafik murni: menerima angka, mengembalikan string HTML. Tanpa fetch, tanpa data bawaan.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number.isFinite(Number(v))?Math.max(0,Number(v)):0;

export function ringChart({present,total,label='hadir'}={}){
  const p=num(present),t=num(total),r=26,c=2*Math.PI*r,frac=t>0?Math.min(p/t,1):0;
  const text=`${p} dari ${t} ${label}`;
  return `<svg class="dash-ring" viewBox="0 0 64 64" role="img" aria-label="${esc(text)}"><circle cx="32" cy="32" r="${r}" fill="none" stroke="var(--ink)" stroke-width="8"/>`
    +(frac>0?`<circle cx="32" cy="32" r="${r}" fill="none" stroke="var(--accent-yellow)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(frac*c).toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 32 32)"/>`:'')
    +`<text x="32" y="36" text-anchor="middle" font-size="13" font-weight="800" fill="var(--ink)" style="font-family:var(--font-body)">${p}/${t}</text></svg>`;
}

// points: [{label,value (persen), latest?, present?, total?}]
export function barChart(points=[],{caption=''}={}){
  const pts=points.map(p=>({...p,value:Math.min(100,Math.round(num(p.value)))}));
  const bars=pts.map(p=>`<li class="dash-bar${p.latest?' is-latest':''}"><span class="dash-bar__value">${p.value}%</span><span class="dash-bar__track"><span class="dash-bar__fill" style="height:${p.value}%"></span></span><span class="dash-bar__label">${esc(p.label)}</span></li>`).join('');
  const rows=pts.map(p=>`<tr><th scope="row">${esc(p.label)}</th><td>${p.present!==undefined?esc(p.present):''}</td><td>${p.total!==undefined?esc(p.total):''}</td><td>${p.value}%</td></tr>`).join('');
  return `<div class="dash-bars" aria-hidden="true"><ol>${bars}</ol></div><table class="sr-only"><caption>${esc(caption)}</caption><thead><tr><th scope="col">Tanggal</th><th scope="col">Hadir</th><th scope="col">Total</th><th scope="col">Persen hadir</th></tr></thead><tbody>${rows}</tbody></table>`;
}
