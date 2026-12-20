import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('角色隔离、餐单、冲突与重启恢复',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'town-'));
  let child, origin;
  async function start(){
    child=spawn(process.execPath,['server/main.mjs'],{env:{...process.env,GAME_DB:join(dir,'test.sqlite'),GAME_PORT:'33219'}});
    origin=String((await once(child.stdout,'data'))[0]).trim();
  }
  async function stop(){const done=once(child,'exit');child.kill();await done}
  async function act(action,s={},status=200){
    const r=await fetch(origin+'/api/action',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({...s,action})});
    assert.equal(r.status,status);
    return r.json();
  }
  try{
    await start();
    const make=()=>act('create',{name:'小满',avatar:'👧🏻'},201);
    let a=await make(), b=await make();
    await act('eat',a,409);
    assert.equal(a.coins,12);
    a=await act('pick',a);
    await act('pick',a,409);
    a=await act('sell',a);
    await act('sell',a,409);
    for(const action of ['bun','ride','check','return','water','sleep','pick'])a=await act(action,a);
    assert.equal(a.coins,13);
    assert.equal(a.buns,1);
    assert.equal(a.day,2);
    assert.ok(a.checked&&a.water&&a.greens);
    a=await act('pawn',a);
    assert.equal(a.coins,18);
    await act('pawn',a,409);
    a=await act('redeem',a);
    await act('redeem',a,409);
    a=await act('rouge',a);
    a=await act('mint',a);
    assert.deepEqual([a.coins,a.rouge,a.mint],[8,1,1]);
    await act('report',a,409);
    for(const action of ['study','borrow','inspect','report']){
      a=await act(action,a);
      if(action!=='inspect')await act(action,a,409);
    }
    assert.equal(a.reportDay,2);
    a=await act('sleep',a);
    a=await act('study',a);
    assert.equal(a.study,2);
    a=await act('giveBack',a);
    await act('giveBack',a,409);
    a=await act('borrow',a);
    assert.ok(a.book&&a.day>a.reportDay);
    const old=a;
    for(const action of ['visit','listen','order','eat','pay'])a=await act(action,a);
    await act('visit',old,409);
    await stop();
    await start();
    assert.deepEqual(await act('load',a),a);
    assert.equal(a.paid && a.rumor,true);
    assert.equal((await act('load',b)).rumor,false);
  }finally{if(child.exitCode===null && !child.killed)await stop();rmSync(dir,{recursive:true})}
});





