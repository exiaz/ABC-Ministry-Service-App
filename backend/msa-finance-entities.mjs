import {fail} from './msa-accounts.mjs';

// Paket 2, user decision 18 Dec 2026: MSA runs as one organization, but money stays split per legal entity,
// because ABC Movement and Yayasan ABC have separate legal and tax duties. Behind ABC_MSA_FINANCE_ENTITIES.
export const LEGAL_ENTITIES=['abc-movement','yayasan-abc'];
export const entitiesEnabled=()=>process.env.ABC_MSA_FINANCE_ENTITIES==='1';

// Flag off: the field is refused. Flag on: required where `required`, otherwise optional; always one of LEGAL_ENTITIES.
export function checkEntity(value,required){
  const sent=Object.hasOwn(value,'legalEntity');
  if(!entitiesEnabled()){if(sent)fail(400,'Pemisahan keuangan per badan hukum belum aktif.');return;}
  if((sent||required)&&!LEGAL_ENTITIES.includes(value.legalEntity))fail(400,'Pilih badan hukum: ABC Movement atau Yayasan ABC.');
}
// Fingerprint part: absent adds nothing, so requests sent before Paket 2 replay unchanged.
export const entityKey=value=>Object.hasOwn(value,'legalEntity')?[value.legalEntity]:[];
export const storedEntityValid=row=>row.legalEntity===undefined||LEGAL_ENTITIES.includes(row.legalEntity);
// Report bucket of one row; rows recorded before Paket 2 count as unrecorded.
export const entityOf=row=>LEGAL_ENTITIES.includes(row.legalEntity)?row.legalEntity:'unrecorded';
