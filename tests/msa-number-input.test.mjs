import assert from 'node:assert/strict';
import test from 'node:test';
import {readNumber,uiNumber} from '../msa-session.js';

test('amounts typed the Indonesian way keep their thousands',()=>{
  for(const [text,value] of [['150.000',150000],['150000',150000],['1.500.000',1500000],['Rp 150.000',150000],['Rp150.000,00',150000],['150,000',150000],[' 7 ',7],['0',0]])assert.equal(readNumber(text),value,text);
  // Never guess: a wrong amount must be refused, not shortened.
  for(const text of ['1.5','2,5','1.50','15.00','150.0000','0.500','1.500,000','-5','2e3','','abc'])assert.ok(Number.isNaN(readNumber(text)),text);
  assert.match(uiNumber('a','b',{value:1250000}),/ value="1\.250\.000"/);
  assert.match(uiNumber('a','b',{min:0,value:0,required:false}),/data-number="0" value="0"/);
  assert.match(uiNumber('a','b',{max:50}),/data-number="1" data-max="50" required/);
});
