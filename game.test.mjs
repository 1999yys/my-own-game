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
