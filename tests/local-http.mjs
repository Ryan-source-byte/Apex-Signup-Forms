// Run only against a disposable local D1, started with ADMIN_PASSWORD set to the value below.
import assert from 'node:assert/strict';
const base = process.env.APEX_TEST_URL || 'http://127.0.0.1:8794';
const password = process.env.APEX_TEST_PASSWORD || 'local-test-password';
let headers = {};
async function req(path, method = 'GET', data, identity = {}, expected = 200) {
  const res = await fetch(base+path, {method,redirect:'manual',headers: {origin:base, 'Content-Type':'application/json',...identity},
    body:data ? JSON.stringify(data) : undefined});
  const text = await res.text();
  assert.equal(res.status,expected,path+' '+text.slice(0,150));
  assert.match(res.headers.get('cache-control')||'',/no-store/);
  return {res,text,body:res.headers.get('content-type')?.includes('application/json')? JSON.parse(text):null};
}
const admin=(path,method,data,code)=>req('/api/admin'+path,method,data,headers,code);
const dinner={title:'Team C Dinner',description:'Join the team for dinner and a group photo.',venue:'Lakeside Restaurant',address:'Private dining room, level 2',
  preparation:'Please arrive 10 minutes early.',startsAt:'2028-12-18T18:30',deadline:'2028-12-16T17:00',timeZone:'Australia/Perth',phoneRegion:'AU'};
const sites=['Perth CBD','Joondalup','Fremantle'];
const staff={...dinner,title:'Christmas availability',venue:'',address:'',preparation:'Choose all locations that work for you.',description:'Select the days and hours you can work during the holidays.',
  form:{kind:'availability',schedule:{from:'2028-12-24',to:'2029-01-10',sites},fields:[]}};
const survey={...dinner,title:'Uniform request',form:{kind:'custom',fields:[{id:'size',type:'single',label:'Size',required:true,options:['S','M','L']}]}};
const example={name:'Example Guest',phone:'0491570006',note:'Vegetarian'};
for(const path of ['/api/admin/session','/api/admin/events','/api/admin/backup']){
  await req(path,'GET',null,{},401);
  await req(path,'GET',null,{cookie:'apex_admin=9999999999.forged'},401);
}
await req('/api/admin/login','POST',{password:'wrong-password-guess'},{},401);
await req('/api/admin/login','POST',{password},{origin:'https://other.invalid'},403);
const signedIn=await req('/api/admin/login','POST',{password});
const sessionCookie=signedIn.res.headers.get('set-cookie');
assert.match(sessionCookie,/HttpOnly/i);assert.match(sessionCookie,/Secure/i);
headers={cookie:sessionCookie.split(';')[0]};
assert.equal((await admin('/session')).body.defaults.phoneRegion,'AU');
assert.match((await req('/')).text,/Team C events/);
assert.match((await req('/privacy')).text,/private cookie/);
console.log('Home, privacy, password sign-in and forged session denial passed.');
const add=async data=>(await admin('/events','POST',data,201)).body.event.id;
const ids=[];
try {
 const id=await add(dinner);ids.push(id);
 const route='/events/'+id, invite='/e/'+id, post='/api'+route+'/register', card=invite+'/complete';
 assert.match((await req(invite)).text,/Team C Dinner/);
 await req(post,'POST',example,{origin:'https://other.invalid'},403);
 const submit=await req(post,'POST',example,{},201);
 const cookie=submit.res.headers.get('set-cookie');
 assert.match(cookie,/HttpOnly/i);assert.match(cookie,/Secure/i);
 const visitor={cookie:cookie.split(';')[0]};
 const detail=async()=>(await admin(route)).body;
 const row=(await detail()).registrations[0];
 assert.equal(row.name,example.name);
 assert.doesNotMatch((await req(card)).text,/Example Guest/);
 assert.match((await req(card,'GET',null,visitor)).text,/Example Guest/);
 await req(post,'POST',{...example,phone:'+61 491 570 006'},{},409);
 await req(card+'/cancel','POST',{registrationId:row.id},{},404);
 await req(card+'/cancel','POST',{registrationId:row.id},visitor);
 const again=await req(post,'POST',example,{},201);
 const row2=(await detail()).registrations[0];
 await req(card+'/cancel','POST',{registrationId:row.id},{cookie:again.res.headers.get('set-cookie').split(';')[0]},404);
 await admin(route+'/registrations/'+row2.id,'PUT',{...example,name:'Updated Guest'});
 assert.equal((await detail()).registrations[0].name,'Updated Guest');
 await admin(route+'/close','POST',{});
 await req(post,'POST',{...example,phone:'0491570007'},{},409);
 console.log('RSVP, duplicate number, private receipt, cancellation, re-entry, stale card, editing and closure passed.');
 const work=await add(staff);ids.push(work);
 const days=[{date:'2028-12-24',start:'08:00',end:'16:00',sites},{date:'2029-01-10',start:'09:00',end:'12:30',sites:[sites[2]]}];
 await req('/api/events/'+work+'/register','POST',{...example,response:{days:[{...days[0],sites:[]}]}},{},400);
 await req('/api/events/'+work+'/register','POST',{...example,response:{days}}, {},201);
 assert.deepEqual((await admin('/events/'+work)).body.registrations[0].response.days,days);
 const single={...staff,preparation:'Select the days you can work.',form:{...staff.form,
   schedule:{...staff.form.schedule,sites:['Mandurah'],teamCHours:true}}};
 const fixed=await add(single);ids.push(fixed);
 const endpoint='/api/events/'+fixed+'/register';
 const firstDay={date:days[0].date,start:'08:00',end:'17:00'};
 const shortDay={...days[1],sites:[]};
 await req(endpoint,'POST',{...example,response:{days:[{...firstDay,sites:['Cockburn Central']}]}},{},400);
 const result=await req(endpoint,'POST',{...example,response:{days:[firstDay,shortDay]}},{},201);
 const saved=(await admin('/events/'+fixed)).body.registrations[0].response.days;
 assert.deepEqual(saved,[{...firstDay,sites:['Mandurah'],lunch:true},{...shortDay,sites:['Mandurah'],lunch:false}]);
 const receipt=await req('/e/'+fixed+'/complete','GET',null,{cookie:result.res.headers.get('set-cookie').split(';')[0]});
 assert.match(receipt.text,/Mandurah/);
 console.log('Fixed location, custom shift, receipt, invalid location and multi-location checks passed.');
 const form=await add(survey);ids.push(form);
 await req('/api/events/'+form+'/register','POST',example,{},400);
 await req('/api/events/'+form+'/register','POST',{...example,response:{answers:{size:'M'}}},{},201);
 const backup=(await admin('/backup')).body;
 assert.equal(backup.format,'team-c-sites/v1');
 assert.doesNotMatch(JSON.stringify(backup),/receipt_hash|token_hash/i);
 await admin('/backup','POST',backup,409);
 console.log('Work availability, custom form, required questions and backup permissions passed.');
 if(backup.events.length===ids.length){
   for(const eventId of ids)await admin('/events/'+eventId,'DELETE');
   assert.equal((await admin('/events')).body.events.length,0);
   await admin('/backup','POST',backup);
   assert.equal((await admin('/backup')).body.registrations.length,5);
   assert.deepEqual((await admin('/events/'+fixed)).body.registrations[0].response.days,saved);
   assert.deepEqual((await admin('/events/'+work)).body.registrations[0].response.days,days);
   console.log('Delete, restore and post-restore site choices passed.');
 }
 if(process.argv.includes('--preview')){
   const preview=await add(dinner);const calendar=await add(staff);
   const mandurah=await add(single);
   console.log('Preview links',base+'/e/'+preview,base+'/e/'+calendar,base+'/e/'+mandurah);
 }
 if(process.argv.includes('--rate')){
   const testId=await add(dinner);ids.push(testId);
   const endpoint='/api/events/'+testId+'/register';
   let limited=false;
   for(let i=0;i<241;i++){
     const res=await fetch(base+endpoint,{method:'POST',headers:{origin:base,'Content-Type':'application/json'},body:'{}'});
     await res.text();
     if(res.status===429){assert(i>=120);limited=true;break;}
     assert.equal(res.status,400);
   }
   assert(limited);
   console.log('Per-event burst limit passed.');
 }
} finally {
 for(const eventId of ids)await admin('/events/'+eventId,'DELETE').catch(()=>{});
}

