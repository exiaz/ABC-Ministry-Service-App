// Intentional exceptions are msa-portal.js #portal-schedule .msa-empty (coupled to tests/msa-portal-browser.mjs:43), msa-events.js dashboard .msa-empty (styled in msa-intake.css), and msa-assignments.js .asg-empty sub-list text.
// Static guard: each migrated page keeps the shared .ui-state markup. alert = renders an error state (role alert + ui-state--error); busy = renders a spinner loading state.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const PAGES={'msa-accounts.js':{alert:true},'msa-devices.js':{alert:true},'msa-dashboard.js':{alert:true,busy:true},'msa-users.js':{alert:true,busy:true},'msa-core.js':{},'msa-access.js':{alert:true,busy:true},'msa-roles.js':{alert:true}};

test('Migrated pages keep shared UI state markup',()=>{
  for(const [file,need] of Object.entries(PAGES)){
    const src=readFileSync(new URL('../'+file,import.meta.url),'utf8');
    assert.ok(src.includes('ui-state__text'), file+' renders .ui-state with .ui-state__text');
    assert.ok(!src.includes('msa-empty'), file+' must not mention the bare .msa-empty state in any form');
    if(need.alert){
      assert.ok(src.includes('ui-state--error'), file+' keeps ui-state--error for error states');
      assert.ok(/alert\?'alert':'status'/.test(src), file+' keeps role alert for error states');
    }
    if(need.busy)assert.ok(src.includes('ui-spinner'), file+' keeps the spinner loading state');
  }
});
