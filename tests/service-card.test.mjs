import assert from 'node:assert/strict';
import test from 'node:test';
import {serviceCardHtml} from '../msa-session.js';

test('a service card names the year only when it is not this one, and never prints an empty hour',()=>{
  const year=new Date(Date.now()+7*3600000).getUTCFullYear(),card=patch=>serviceCardHtml({name:'Pelayanan Fiktif',startDate:year+'-06-15',startTime:'09:00',timezone:'Asia/Makassar',venue:'Aula',status:'published',...patch});
  assert.match(card({}),/, 15 Juni · 09:00 WITA</);
  assert.match(card({startDate:year+1+'-01-01'}),new RegExp(', 1 Januari '+(year+1)+' · 09:00 WITA<'));
  assert.match(card({startTime:null}),/, 15 Juni · jam belum dicatat</);
});
