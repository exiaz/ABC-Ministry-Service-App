import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {buildMsaTemplate} from './backend/msa-sheet-templates.mjs';

// Usage: node generate-msa-templates.mjs OUTPUT_DIRECTORY
const directory=process.argv[2];
if(!directory||process.argv.length!==3)throw Error('Gunakan: node generate-msa-templates.mjs DIREKTORI_KELUARAN');
await mkdir(resolve(directory),{recursive:true});
for(const kind of ['planning','history','attendance']){
  const path=resolve(directory,`msa-${kind}-v2.xlsx`);
  await writeFile(path,new Uint8Array(await buildMsaTemplate(kind).arrayBuffer()),{flag:'wx'});
  console.log(path);
}
