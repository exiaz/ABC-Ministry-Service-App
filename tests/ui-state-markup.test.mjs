// Intentional exceptions are msa-portal.js #portal-schedule .msa-empty (coupled to tests/msa-portal-browser.mjs:43), msa-events.js dashboard .msa-empty (styled in msa-intake.css), and msa-assignments.js .asg-empty sub-list text.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const MIGRATED=['msa-accounts.js','msa-devices.js','msa-dashboard.js','msa-users.js','msa-core.js','msa-access.js'];

test('Migrated pages use shared UI state markup',()=>{
  for(const file of MIGRATED){
    const src=readFileSync(new URL('../'+file,import.meta.url),'utf8');
    assert.ok(src.includes('ui-state'), file+' uses .ui-state');
    assert.doesNotMatch(src,/class="msa-empty"/, file+' must not render bare .msa-empty states');
    if(file==='msa-access.js')assert.match(src,/ui-spinner/);
  }
});
