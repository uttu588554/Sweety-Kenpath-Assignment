import 'dotenv/config';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { makePool, setupSchema } from '../src/db.js';
import { createApp } from '../src/app.js';
import { todayInZone, dateRanges } from '../src/validation.js';

const dbUrl = process.env.TEST_DATABASE_URL;
test('API: authentication, reading validation, reports, concurrency and user isolation', async t => {
  assert.ok(dbUrl, 'Set TEST_DATABASE_URL to run integration tests.');
  const schema = 'sweety_test_' + randomBytes(8).toString('hex');
  const admin = makePool(dbUrl);
  let pool, server;
  try {
    await admin.query('CREATE SCHEMA '+schema); // schema name is generated internally
    pool = makePool(dbUrl, { options: '-c search_path='+schema });
    await setupSchema(pool);
    server = createApp({ pool, secret:'test-secret-not-for-production-12345' }).listen(0,'127.0.0.1');
    await once(server,'listening');
    const base = 'http://127.0.0.1:'+server.address().port+'/api';
    async function call(path,{method='GET',body,token}={}) {
      const res=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
      return {status:res.status,data:res.status===204?null:await res.json()};
    }
    async function register(email) {
      const body={name:'Test User',email,password:'TestPassword123'};
      assert.equal((await call('/auth/register',{method:'POST',body})).status,201);
      const login=await call('/auth/login',{method:'POST',body});
      assert.equal(login.status,200);
      return login.data.token;
    }
    const a=await register('a@example.com'), b=await register('b@example.com');
    const saved=await pool.query('SELECT password_hash FROM users WHERE email=$1',['a@example.com']);
    assert.match(saved.rows[0].password_hash,/^\$2[aby]\$/);
    assert.notEqual(saved.rows[0].password_hash,'TestPassword123');
    const date=todayInZone(), lastMonth=dateRanges(date,date).monthly.end;
    const add=(slot,value,day=date,token=a)=>call('/readings',{method:'POST',token,body:{date:day,slot,value}});
    await t.test('authentication and missing data',async()=>{
      assert.equal((await call('/readings')).status,401);
      assert.equal((await call('/auth/login',{method:'POST',body:{email:'a@example.com',password:'incorrect'}})).status,401);
      assert.equal((await add('morning',null)).status,400);
      assert.equal((await add('morning',601)).status,400);
      assert.equal((await add('morning',100,'9999-01-01')).status,400);
      const empty=await call('/reports?date='+date,{token:a});
      assert.deepEqual([empty.data.daily.count,empty.data.daily.average],[0,null]);
    });
    let morning;
    await t.test('unique slots, including concurrent inserts',async()=>{
      const entries=await Promise.all([add('morning',100),add('morning',100)]);
      assert.deepEqual(entries.map(r=>r.status).sort(),[201,409]);
      morning=entries.find(r=>r.status===201).data;
      assert.match((await add('morning',100)).data.message,/already have/);
      assert.equal((await add('breakfast',135)).status,201);
      assert.equal((await add('lunch',150)).status,201);
      assert.equal((await add('dinner',128)).status,201);
      assert.match((await add('dinner',128)).data.message,/only 4/);
      assert.equal((await add('morning',80,date,b)).status,201);
      assert.equal((await add('morning',90,lastMonth)).status,201);
    });
    await t.test('report calculations, previous month and pagination',async()=>{
      const {data}=await call('/reports?date='+date,{token:a});
      assert.deepEqual([data.daily.count,data.daily.highest,data.daily.lowest,data.daily.average],[4,150,100,128.3]);
      assert.deepEqual(data.daily.readings.map(r=>r.slot),['morning','breakfast','lunch','dinner']);
      assert.equal(data.monthly.average,90);
      assert.equal(data.monthToDate.count,4);
      const list=await call('/readings?page=1&limit=2',{token:a});
      assert.equal(list.data.total,5);
      assert.equal(list.data.readings.length,2);
      assert.equal((await call('/reports?date='+date,{token:b})).data.daily.average,80);
    });
    await t.test('only the owner can edit/delete; edits recalculate reports',async()=>{
      const path='/readings/'+morning.id;
      const body={date,slot:'morning',value:110};
      assert.equal((await call(path,{method:'PUT',token:b,body})).status,404);
      assert.equal((await call(path,{method:'DELETE',token:b})).status,404);
      assert.equal((await call(path,{method:'PUT',token:a,body:{...body,slot:'lunch'}})).status,409);
      assert.equal((await call(path,{method:'PUT',token:a,body})).status,200);
      assert.equal((await call('/reports?date='+date,{token:a})).data.daily.lowest,110);
      assert.equal((await call(path,{method:'DELETE',token:a})).status,204);
      assert.equal((await call('/reports?date='+date,{token:a})).data.daily.count,3);
    });
  } finally {
    if(server) await new Promise(resolve=>server.close(resolve));
    if(pool) await pool.end();
    await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');
    await admin.end();
  }
});
