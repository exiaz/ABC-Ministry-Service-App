import {fail} from './msa-accounts.mjs';

// Paket 3, user decision 18 Dec 2026: purchases record which fund paid for them (a grant names its program and year).
// Donated goods keep acquisitionSource 'donated' with a donor category; 'donasi' here means bought with donated money.
export const FUNDING_SOURCES=['hibah','operasional','donasi'];
export const fundingEnabled=()=>process.env.ABC_MSA_INVENTORY_FUNDING==='1';
const jakartaYear=at=>Number(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric'}).format(at));

export function validFunding(funding,at=Date.now()){
  if(!funding||typeof funding!=='object'||Array.isArray(funding)||!FUNDING_SOURCES.includes(funding.source))return false;
  const keys=Object.keys(funding).sort().join();
  if(funding.source!=='hibah')return keys==='source';
  const {grantName,grantYear}=funding;
  return keys==='grantName,grantYear,source'&&typeof grantName==='string'&&grantName.trim()===grantName&&grantName.length>0&&grantName.length<=80&&
    !/[\p{Cc}\p{Cf}\p{Cs}]/u.test(grantName)&&Number.isSafeInteger(grantYear)&&grantYear>=2000&&grantYear<=jakartaYear(at);
}

// Fingerprint part: absent funding adds nothing (requests sent before Paket 3 replay unchanged); fixed key order.
export const fundingKey=value=>Object.hasOwn(value,'funding')?[[value.funding?.source,value.funding?.grantName,value.funding?.grantYear]]:[];

// Rejects funding when the flag is off or the value is malformed; the message is shown to the user.
export function checkFunding(value,allowed){
  if(!Object.hasOwn(value,'funding'))return;
  if(!fundingEnabled()||!allowed||!validFunding(value.funding))fail(400,'Sumber dana hanya untuk pembelian dan harus Hibah (dengan nama program dan tahun), Operasional atau Donasi.');
}
