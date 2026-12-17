const { chromium } = require('playwright');
const fs = require('node:fs');
const pathModule = require('node:path');
const assert = require('node:assert/strict');
const html=fs.readFileSync(process.env.WINE_JOURNAL_HTML || pathModule.join(__dirname,'../public/wine-journal/index.html'),'utf8');
const origin='http://wine-journal.test', path='/wine-journal/';
const code='00112233445566778899aabbccddeeff';
const stub=`
export function createClient(){
 const mode=localStorage.getItem('mode')||'guest';
 const user=mode==='existing'?{id:'user1',email:'existing@example.test'}:
  mode==='new'?{id:'user2',email:'new@example.test',user_metadata:{full_name:'New Member'}}:null;
 let activeUser=user;
 const response=data=>({data,error:null});
 return {
  auth:{getUser:async()=>response({user:activeUser}),onAuthStateChange:()=>{},
   signInWithOAuth:async arg=>{window.calls.push(['oauth',arg]);return localStorage.getItem('fail')?{error:{message:'Unsupported provider'}}:response({});},
   signInWithPassword:async arg=>{window.calls.push(['password',arg.email]);activeUser={id:'user1',email:arg.email};return response({});}
  },
  rpc:async(name, args)=>{window.calls.push([name,args]);return response(name==='wj_preview_invitation'&&args.p_code.length===32?[{journal_name:'Shared test journal',owner_name:'Test Owner',expires_at:'2027-02-01'}]:[]);},
  from(table){
   const filters={};
   const data=()=>table==='journal_members'&&(activeUser?.id==='user1')?(filters.user_id?
    [{journal_id:'j1',role:'owner',journals:{name:'Existing cellar',visibility:'private'}}]:[{user_id:'user1',role:'owner'}]):
    table==='wines'?[{id:'w1',name:'Existing Shiraz'}]:
    table==='wine_reviews'?[{wine_id:'w1',reviewer_id:'user1',score:89,notes:'Existing review'}]:
    table==='profiles'?[{user_id:'user1',display_name:'Existing reviewer'}]:[];
   const q={select:()=>q,eq:(k,v)=>{filters[k]=v;return q},in:()=>q,order:()=>q,
    maybeSingle:async()=>response(mode==='new'?null:data()[0]||null),
    then:(res,rej)=>Promise.resolve(response(data())).then(res,rej)};
   return q;
  }
 };
}
`;
(async()=>{const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:process.env.CHROMIUM_EXECUTABLE?['--no-sandbox','--disable-dev-shm-usage']:[]});try{
 async function run(label, {enabled=true,mode='guest',suffix='',fail=false,savedInvite=''}={}, cb){
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await context.route('**/*',async route=>{
   const url=route.request().url();
   if(url.startsWith(origin+path)) return route.fulfill({contentType:'text/html',body:enabled?html.replace('const GOOGLE_SIGN_IN_ENABLED=false;','const GOOGLE_SIGN_IN_ENABLED=true;'):html});
   if(url.includes('@supabase/supabase-js')) return route.fulfill({contentType:'text/javascript',headers:{'access-control-allow-origin':'*'},body:stub});
   return route.abort();
  });
  await context.addInitScript(({mode,fail,origin,savedInvite})=>{if(location.origin===origin){localStorage.setItem('mode',mode);if(fail)localStorage.setItem('fail','1');if(savedInvite)localStorage.setItem('winePendingInvite',savedInvite);window.calls=[];}},{mode,fail,origin,savedInvite});
  const page=await context.newPage();const errors=[];page.on('pageerror',x=>errors.push(x.message));
  await page.goto(origin+path+suffix);await page.waitForFunction(()=>document.querySelector('#message').textContent!=='Checking your session…');
  await cb(page,context); assert.deepEqual(errors,[]);await context.close();console.log('PASS',label);
 }
 await run('disabled by default; email sign-in remains available',{enabled:false},async p=>{
  assert.equal(await p.locator('#continueGoogle').isVisible(),false);
  await p.locator('#email').fill('existing@example.test');await p.locator('#password').fill('example-password');
  await p.locator('#authSubmit').click();await p.getByText('Existing review',{exact:true}).waitFor();
 });
 await run('one button works from sign-up view and preserves invitation',{suffix:'#invite='+code},async p=>{
  await p.locator('#toggleAuth').click();await p.getByRole('button',{name:'Continue with Google'}).click();
  const result=await p.evaluate(()=>({calls:window.calls,invite:localStorage.getItem('winePendingInvite')}));
  assert.equal(result.invite,code);
  assert.deepEqual(result.calls.find(a=>a[0]==='oauth'),['oauth',{provider:'google',options:{redirectTo:origin+path}}]);
  assert.equal(await p.locator('#authSubmit').isDisabled(),true);
 });
 await run('failed provider request restores email and Google retry',{fail:true},async p=>{
  await p.locator('#continueGoogle').click();
  await p.getByText('Google sign-in isn’t available yet.',{exact:false}).waitFor();
  assert.equal(await p.locator('#authSubmit').isEnabled(),true);
  assert.equal(await p.locator('#continueGoogle').isEnabled(),true);
 });
 await run('cancelled Google flow keeps email login available',{suffix:'#error=access_denied&error_code=access_denied&error_description=cancelled'},async p=>{
  await p.getByText('Google sign-in wasn’t completed.',{exact:false}).waitFor();
  assert.equal(new URL(p.url()).hash,'');assert.equal(await p.locator('#authSubmit').isEnabled(),true);
 });
 await run('new Google user gets onboarding and sees a saved invite',{mode:'new',savedInvite:code},async p=>{
  await p.locator('#onboarding').waitFor();await p.locator('#acceptInvite').waitFor();
  const calls=await p.evaluate(()=>window.calls);
  assert.deepEqual(calls.find(x=>x[0]==='wj_save_profile'),['wj_save_profile',{p_display_name:'New Member'}]);
 });
 await run('linked existing user sees their existing journal and review',{mode:'existing'},async p=>{
  await p.getByText('Existing review',{exact:true}).waitFor();
  assert.equal(await p.locator('#journalPicker').inputValue(),'j1');
  assert.equal((await p.evaluate(()=>window.calls)).some(x=>x[0]==='wj_save_profile'),false);
 });
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
