import {once} from 'node:events';
import {eventFixture,coreOrgA,coreOrgB} from './msa-stage9a-fixture.mjs';
import {createAdminServer} from '../../admin-server.mjs';
import {primary} from './msa-a2-4c-fixture.mjs';
export {coreOrgA,coreOrgB};

// 1G: Fase 1 acceptance fixture. Flags must be set before the services are built, so they are set first.
// New-model documents are written directly with the ADR §6 shape (trusted fixture, fictional data, test-* namespace only).
export async function authzFixture(t,{m3=true}={}){
  const wanted={ABC_MSA_AUTHZ:'1',ABC_MSA_AUTHZ_M3:m3?'1':undefined},prior={};
  for(const [key,value] of Object.entries(wanted)){prior[key]=process.env[key];if(value===undefined)delete process.env[key];else process.env[key]=value;}
  t.after(()=>{for(const [key,value] of Object.entries(prior)){if(value===undefined)delete process.env[key];else process.env[key]=value;}});
  const f=await eventFixture(t);
  if(!f.root.id.startsWith('test-'))throw Error('Fixture penerimaan hanya untuk namespace test-*.');
  // Portal server only starts for auth-pilot namespaces; the data root is already bound, so the name only satisfies that guard.
  const ns=process.env.ABC_FIRESTORE_NAMESPACE;process.env.ABC_FIRESTORE_NAMESPACE='test-auth-pilot-'+f.root.id;
  let portal;try{portal=createAdminServer({adminAuthentication:f.adminAuthentication,pairing:f.pairing,portal:true});}finally{process.env.ABC_FIRESTORE_NAMESPACE=ns;}portal.listen(0,'127.0.0.1');await once(portal,'listening');
  t.after(()=>new Promise(resolve=>{portal.close(resolve);portal.closeAllConnections();}));
  const portalBase='http://127.0.0.1:'+portal.address().port;
  const col=name=>f.root.collection(name),clock=()=>Date.now()-60000;
  const bind=async uid=>{const a=(await col('msaAccounts').doc(uid).get()).data();return {accountRevision:a.revision,identityRevision:a.identity?.revision??a.revision};};
  const orgScope=organizationId=>({type:'organization',organizationId});
  const role=async(id,label,permissions,allowedScopes=['organization'])=>{await col('msaRoles').doc(id).set({label,kind:'custom',status:'active',permissions,allowedScopes,revision:1});return id;};
  const putGrant=async(id,uid,roleId,scope,patch={})=>{await col('msaRoleGrants').doc(id).set({id,uid,roleId,scope,status:'active',revision:1,...await bind(uid),validFrom:clock(),...patch});return id;};
  const restriction=async(id,uid,permission,scope,patch={})=>{await col('msaRestrictions').doc(id).set({id,uid,permission,scope,status:'active',reason:'Pembatasan fiktif untuk uji penerimaan',revision:1,...await bind(uid),validFrom:0,...patch});return id;};
  const setStatus=(collection,id,status)=>col(collection).doc(id).update({status});
  const portalLogin=async user=>{
    const response=await fetch(portalBase+'/api/portal/login',{method:'POST',headers:{'Content-Type':'application/json',Origin:portalBase,'X-MSA-Portal':'1'},body:JSON.stringify({username:user.username,password:user.password})});
    const body=await response.json();return {response,body,cookie:(response.headers.get('set-cookie')??'').split(';')[0]};
  };
  const portalGet=(session,path,{organization,dispatch=false}={})=>fetch(portalBase+(dispatch?'/api/portal/dispatch':'')+path,{headers:{Origin:portalBase,'X-MSA-Portal':'1',Cookie:session.cookie,...(organization?{'X-MSA-Organization':organization}:{})}});
  // Owner of the fixture signs in to the portal with the legacy pilot username (A1 manager, needed by the inspector).
  const ownerLogin=()=>portalLogin({username:'stage8.owner',password:f.password});
  const inspect=async(owner,uid,organizationId)=>(await portalGet(owner,'/api/portal/access/accounts/'+uid+'/organizations/'+organizationId)).json();
  const status=async(path,token)=>(await f.request(path,undefined,token)).status;
  // Only two fictional mentors exist; later accounts are reviewed without a mentor link (login needs no link).
  let linked=0;const account=async()=>{if(linked++===0)return f.account();const u=await f.register();if((await f.review(u,{scope:primary})).status!==200)throw Error('Review fixture gagal.');return u;};
  return {...f,account,portalBase,bind,orgScope,role,putGrant,restriction,setStatus,portalLogin,portalGet,ownerLogin,inspect,status,clock};
}
