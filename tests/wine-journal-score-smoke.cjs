const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(process.env.WINE_JOURNAL_HTML || path.join(__dirname, '../public/wine-journal/index.html'), 'utf8');
const origin = 'http://localhost:8888';
const journalUrl = origin + '/wine-journal/';
const stub = `
export function createClient(){
 const params=new URL(location.href).searchParams;
 const mode=params.get('mode');
 const shared=mode==='shared';
 const createForSam=shared&&params.get('create')==='1';
 const editForSam=shared&&params.get('edit')==='1';
 // Synthetic backend state survives navigation in this test tab, never reaching Supabase.
 const key='wine-journal-shared-review-fixture';
 const saved=shared?JSON.parse(sessionStorage.getItem(key)||'null'):null;
 const user=mode==='guest'?null:{id:new URL(location.href).searchParams.get('actor')||'a',email:'tester@example.test'};
 const bottles=saved?.bottles||[
  {id:'none',name:'Unrated Chardonnay',grape:'Chardonnay'},
  {id:'one',name:'Lime Ridge Riesling',grape:'Riesling',vintage:2024},
  {id:'two',name:'Hillside Shiraz',grape:'Shiraz',vintage:2022},
 ];
 const notes=saved?.notes||[
  {wine_id:'none',reviewer_id:'a',score:null,notes:'Soft finish',tags:[]},
  {wine_id:'one',reviewer_id:'a',score:87,notes:'Lime peel and white flowers',tags:['Lime']},
  {wine_id:'two',reviewer_id:'a',score:91,notes:'Blackberry and pepper',tags:['Pepper']},
  {wine_id:'two',reviewer_id:'b',score:88,notes:'An earthy finish',tags:[]},
 ];
 const profiles=[{user_id:'a',display_name:'Alex'},{user_id:'b',display_name:'Sam'}];
 const ok=data=>({data,error:null});
 const fail=message=>({data:null,error:{message}});
 let attempts=0, reviewAttempts=0;
 const photos=new Set(saved?.photos||[]);
 const persist=()=>{if(shared)sessionStorage.setItem(key,JSON.stringify({bottles,notes,photos:[...photos]}));};
 window.testWrites={upload:0,wines:0,reviews:0};
 return {
  auth:{getUser:async()=>ok({user}),onAuthStateChange:()=>{}},rpc:async(name,args)=>ok(name==='wj_preview_invitation'&&/^[0-9a-f]{32}$/.test(args?.p_code||'')?[{journal_name:'Invitation journal',owner_name:'Test owner',expires_at:'2028-01-01'}]:[]),
  storage:{from:()=>({
   upload:async(path)=>{window.testWrites.upload++;if(!shared&&++attempts===1)return fail('Upload lost connection');photos.add(path);persist();return ok({});},
   createSignedUrl:async(path)=>(shared?!photos.has(path):attempts<2)?fail('Not found'):ok({signedUrl:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN1sAAAAASUVORK5CYII='})
  })},
  from(table){
   const eq={},ins={};let change=null;
   const run=()=>{
    if(change){
     const target=notes.find(n=>Object.entries(eq).every(([k,v])=>n[k]===v));
     if(shared&&(!target||(target.reviewer_id!==user?.id&&!editForSam)))return fail('Denied fixture edit');
     if(target)Object.assign(target,change);
     persist();return ok(target);
    }
    if(table==='profiles')return ok(profiles.filter(p=>Object.entries(eq).every(([k,v])=>p[k]===v)));
    if(table==='journals')return ok([{id:'public1',name:'Public test journal',visibility:'public'}]);
    if(table==='journal_members')return ok(mode==='new'?[]:eq.user_id?[{journal_id:'j',role:'owner',journals:{name:'Test journal',visibility:'private'}}]:[
     {user_id:'a',role:'owner'},{user_id:'b',role:'member',allow_member_edits:editForSam,allow_member_creation:createForSam}
    ]);
    if(table==='wines')return ok(bottles);
    if(table==='wine_reviews')return ok(notes.filter(n=>!ins.wine_id||ins.wine_id.includes(n.wine_id)));
    return ok([]);
   };
   const q={select:()=>q,eq:(k,v)=>{eq[k]=v;return q},in:(k,v)=>{ins[k]=v;return q},order:()=>q,
    insert:async row=>{
     if(table==='wines')bottles.push(row);
     if(table==='wine_reviews'){
      if(shared&&(row.reviewer_id!==user?.id&&!createForSam||notes.some(n=>n.wine_id===row.wine_id&&n.reviewer_id===row.reviewer_id)))return fail('Denied or duplicate fixture insert');
      notes.push(row);
     }
     persist();return ok(row);
    },
    update:row=>{change=row;return q},single:async()=>run(),
    upsert:async row=>{
     if(table==='wines'){window.testWrites.wines++;if(!bottles.some(w=>w.id===row.id))bottles.push(row);}
     if(table==='wine_reviews'){window.testWrites.reviews++;if(!shared&&++reviewAttempts===1)return fail('Review save interrupted');notes.push(row);}
     persist();return ok(row);
    },
    maybeSingle:async()=>ok(run().data?.[0]??null),
    then:(res,rej)=>Promise.resolve(run()).then(res,rej)};
   return q;
  }
 };
}`;
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,
  args:process.env.CHROMIUM_EXECUTABLE?['--no-sandbox','--disable-dev-shm-usage']:[]});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  await context.route('**/*',async route=>{
   const url=route.request().url();
   if(url.startsWith(journalUrl))return route.fulfill({contentType:'text/html',body:html});
   if(url.includes('@supabase/supabase-js'))return route.fulfill({contentType:'text/javascript',headers:{'access-control-allow-origin':'*'},body:stub});
   return route.abort();
  });
  const page=await context.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(journalUrl);
  const card=name=>page.locator('.card').filter({has:page.getByRole('heading',{name,exact:true})});
  const none=card('Unrated Chardonnay'), one=card('Lime Ridge Riesling'), two=card('Hillside Shiraz');
  await two.waitFor();
  assert.equal(await page.locator('#onboarding').isVisible(),false);
  assert.equal(await page.locator('#discover').isVisible(),false);
  assert.equal(await page.getByRole('button',{name:'Invite someone'}).isVisible(),false);
  await page.locator('#journalTools summary').click();
  assert.equal(await page.getByRole('button',{name:'Invite someone'}).isVisible(),true);
  await page.locator('#journalTools summary').click();
  await page.getByRole('button',{name:'Discover',exact:true}).click();
  await page.getByText('Public test journal',{exact:true}).waitFor();
  await page.getByRole('button',{name:'New or join',exact:true}).click();
  await page.locator('#onboarding').waitFor();
  assert.equal(await page.locator('#discover').isVisible(),false);
  await page.getByRole('button',{name:'New or join',exact:true}).click();
  assert.equal(await page.locator('#onboarding').isVisible(),false);
  console.log('PASS returning member lands on wines, with setup, discovery and tools still reachable');
  assert.equal((await none.locator('.score-badge').innerText()).trim(),'Not rated yet');
  console.log('PASS unrated wine has no zero score');
  assert.match(await one.locator('.score-badge').innerText(),/87\s*\/\s*100[\s\n]+Alex’s score/);
  assert.equal(await one.locator('.reviewer-scores').count(),0);
  assert.match(await two.locator('.score-badge').innerText(),/89\.5\s*\/\s*100[\s\n]+Shared average/);
  assert.deepEqual(await two.locator('.reviewer-scores li').allTextContents(),['Alex 91 / 100','Sam 88 / 100']);
  assert.equal(await two.getByRole('button',{name:/Sam’s review/}).count(),0);
  console.log('PASS single and shared scores, named breakdown and edit permissions');
  for(const width of [320,390,1024]){
   await page.setViewportSize({width,height:844});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   const hdr=await two.locator('.wine-overview').boundingBox(),score=await two.locator('.score-badge').boundingBox();
   assert.ok(score.x>=hdr.x&&score.x+score.width<=hdr.x+hdr.width+1);
  }
  await page.setViewportSize({width:390,height:844});
  if(process.env.WINE_SCORE_SCREENSHOT)await page.locator('#wineList').screenshot({path:process.env.WINE_SCORE_SCREENSHOT});
  console.log('PASS score fits at 320px, 390px and desktop');
  await two.getByRole('button',{name:'Update my review'}).click();
  await page.locator('#reviewScore').waitFor();
  assert.equal(await page.locator('#reviewScore').inputValue(),'91');
  assert.equal(await page.locator('#reviewScore').getAttribute('inputmode'),'numeric');
  await page.locator('#reviewScore').fill('95');await page.getByRole('button',{name:'Save review'}).click();
  await page.getByText('Review saved.',{exact:true}).waitFor();
  assert.match(await two.locator('.score-badge').innerText(),/91\.5/);
  console.log('PASS existing review stays editable and the average updates');
  await page.getByRole('button',{name:'+ Log a wine',exact:true}).click();
  const newScore=page.locator('#newScore');
  await newScore.waitFor();
  assert.equal(await newScore.inputValue(),'');
  assert.equal(await newScore.getAttribute('inputmode'),'numeric');
  assert.ok(await page.evaluate(()=>document.querySelector('#wineGrape').compareDocumentPosition(document.querySelector('#newScore'))&Node.DOCUMENT_POSITION_FOLLOWING));
  assert.ok(await page.evaluate(()=>document.querySelector('#winePhoto').compareDocumentPosition(document.querySelector('#wineGrape'))&Node.DOCUMENT_POSITION_FOLLOWING));
  await page.locator('#wineName').fill('New unscored bottle');
  await page.locator('#wineGrape').fill('Shiraz');
  const tags=page.locator('#newTagsButtons'),addForm=page.locator('#addForm');
  await tags.getByRole('button',{name:'Black pepper',exact:true}).click();
  assert.equal(await page.locator('#newTags').inputValue(),'Black pepper');
  await page.locator('#wineGrape').fill('Riesling');
  assert.equal(await tags.getByRole('button',{name:'Lime',exact:true}).getAttribute('aria-pressed'),'false');
  assert.equal(await tags.getByRole('button',{name:'Black pepper',exact:true}).getAttribute('aria-pressed'),'true');
  await addForm.locator('summary').click();await page.locator('#newTagsCustom').fill('Lemon sherbet');
  await addForm.getByRole('button',{name:'Save tag'}).click();
  assert.equal(await tags.getByRole('button',{name:'Lemon sherbet',exact:true}).getAttribute('aria-pressed'),'false');
  await tags.getByRole('button',{name:'Lemon sherbet',exact:true}).click();
  assert.equal(await page.locator('#newTags').inputValue(),'Black pepper, Lemon sherbet');
  console.log('PASS style-based suggestions are optional and keep selections when grape changes');
  await newScore.fill('101');await page.getByRole('button',{name:'Save wine'}).click();
  assert.equal(await card('New unscored bottle').count(),0);
  await newScore.fill('');await page.getByRole('button',{name:'Save wine'}).click();
  await page.getByText('Add a bottle photo before saving.',{exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.testWrites),{upload:0,wines:0,reviews:0});
  const fixture=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN1sAAAAASUVORK5CYII=','base64');
  assert.equal(await page.locator('#wineCamera').getAttribute('capture'),'environment');
  await page.locator('#winePhoto').setInputFiles({name:'bottle.png',mimeType:'image/png',buffer:fixture});
  await page.locator('#bottlePhotoPreview').waitFor();
  await page.locator('#newNotes').fill('Saved after retry');
  await page.getByRole('button',{name:'Save wine'}).click();
  await page.getByText('Upload lost connection',{exact:false}).waitFor();
  assert.equal(await page.locator('#newNotes').inputValue(),'Saved after retry');
  assert.equal(await page.locator('#bottlePhotoPreview').isVisible(),true);
  assert.deepEqual(await page.evaluate(()=>window.testWrites),{upload:1,wines:0,reviews:0});
  console.log('PASS required photo blocks no-photo saves, and failed upload keeps the draft');
  await page.getByRole('button',{name:'Retry save'}).click();
  await page.getByText('Your bottle is saved, but the review didn’t save.',{exact:false}).waitFor();
  assert.equal(await page.locator('#newNotes').inputValue(),'Saved after retry');
  assert.deepEqual(await page.evaluate(()=>window.testWrites),{upload:2,wines:1,reviews:1});
  await page.getByRole('button',{name:'Retry save'}).click();
  const newCard=card('New unscored bottle');
  await newCard.getByText('Not rated yet').waitFor();
  await newCard.getByText('Saved after retry').waitFor();
  assert.deepEqual(await page.evaluate(()=>window.testWrites),{upload:2,wines:1,reviews:2});
  assert.equal(await newCard.count(),1);
  assert.deepEqual(errors,[]);
  console.log('PASS retry saves only the review, without duplicate wine or photo uploads');
  await page.reload();await page.getByRole('button',{name:'+ Log a wine',exact:true}).click();
  await page.locator('#newTagsButtons').getByRole('button',{name:'Lemon sherbet',exact:true}).waitFor();
  await page.goto(journalUrl+'?actor=b');
  await page.getByRole('button',{name:'+ Log a wine',exact:true}).click();
  assert.equal(await page.locator('#newTagsButtons').getByRole('button',{name:'Lemon sherbet',exact:true}).count(),0);
  await page.goto(journalUrl);
  await page.getByRole('button',{name:'+ Log a wine',exact:true}).click();
  await page.locator('#newTagsButtons').getByRole('button',{name:'Lemon sherbet',exact:true}).click();
  await page.locator('#newTagsButtons').getByRole('button',{name:'Remove Lemon sherbet from My notes'}).click();
  assert.equal(await page.locator('#newTags').inputValue(),'Lemon sherbet');
  assert.equal(await page.locator('#newTagsButtons').getByRole('button',{name:'Remove Lemon sherbet from My notes'}).count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS custom tags survive reload, are scoped to the account, and removal preserves the review');
  await page.goto(journalUrl+'?mode=new#invite=0123456789abcdef0123456789abcdef');
  await page.locator('#acceptInvite').waitFor();
  assert.equal(await page.locator('#onboarding').isVisible(),true);
  assert.equal(await page.locator('#journal').isVisible(),false);
  await page.goto(journalUrl+'?mode=guest');
  await page.locator('#auth').waitFor();
  await page.locator('#discover').waitFor();
  assert.equal(await page.getByRole('button',{name:'+ Log a wine',exact:true}).isVisible(),false);
  assert.deepEqual(errors,[]);
  console.log('PASS first-time setup, pending invitations and guest browsing remain available');
  const sharedUrl=(create,edit)=>journalUrl+'?mode=shared&create='+Number(create)+'&edit='+Number(edit);
  const bottle=card('Shared review fixture');
  const addSam=bottle.getByRole('button',{name:'Add Sam’s review',exact:true});
  const editSam=bottle.getByRole('button',{name:'Update Sam’s review',exact:true});
  const saveSam=async(button,score,previous)=>{
   await button.click();
   const field=page.locator('#reviewScore');
   await field.waitFor();
   assert.equal(await field.inputValue(),previous);
   await field.fill(String(score));
   await page.getByRole('button',{name:'Save review',exact:true}).click();
   await page.getByText('Review saved.',{exact:true}).waitFor();
  };
  const assertShared=async(score,mean)=>{
   await bottle.locator('.reviewer-scores li').nth(1).waitFor();
   assert.deepEqual(await bottle.locator('.reviewer-scores li').allTextContents(),['Alex 91 / 100','Sam '+score+' / 100']);
   assert.equal((await bottle.locator('.score-badge').innerText()).replace(/\s+/g,' ').trim(), mean+' / 100 Shared average');
   const photo=bottle.getByRole('img',{name:'Wine bottle'});
   await photo.scrollIntoViewIfNeeded();
   await page.waitForFunction(img=>img.complete&&img.naturalWidth>0,await photo.elementHandle());
   assert.equal(await bottle.count(),1);
  };
  // Edit permission alone must not let Alex create Sam’s review.
  await page.goto(sharedUrl(false,true));
  await page.getByRole('button',{name:'+ Log a wine',exact:true}).click();
  await page.locator('#wineName').fill('Shared review fixture');
  await page.locator('#wineGrape').fill('Shiraz');
  await page.locator('#newScore').fill('91');
  await page.locator('#winePhoto').setInputFiles({name:'bottle.png',mimeType:'image/png',buffer:fixture});
  await page.getByRole('button',{name:'Save wine',exact:true}).click();
  await bottle.waitFor();
  assert.equal(await addSam.count(),0);
  assert.deepEqual(await page.evaluate(()=>window.testWrites),{upload:1,wines:1,reviews:1});
  // Create permission suffices to add Sam’s score, but cannot edit it.
  await page.goto(sharedUrl(true,false));
  await saveSam(addSam,88,'');
  await assertShared(88,89.5);
  assert.equal(await editSam.count(),0);
  assert.equal(await page.evaluate(()=>window.testWrites.upload),0);
  await page.reload();
  await assertShared(88,89.5);
  assert.equal(await editSam.count(),0);
  console.log('PASS shared-review create opt-in preserves the photo and both scores on reload');
  // Edit permission alone can update Sam’s existing review without changing Alex’s.
  await page.goto(sharedUrl(false,true));
  await saveSam(editSam,90,'88');
  await assertShared(90,90.5);
  assert.equal(await page.evaluate(()=>window.testWrites.upload),0);
  await page.goto(sharedUrl(false,false));
  await assertShared(90,90.5);
  assert.equal(await addSam.count(),0);
  assert.equal(await editSam.count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS shared-review edit opt-in updates only the selected reviewer; opted-out actions stay hidden');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});

