import test from 'node:test';
import assert from 'node:assert/strict';
import { validateReading, checkDate, dateRanges, validateCredentials } from '../src/validation.js';
const today = '2026-10-15';
const valid = { date: today, slot:'morning', value:100 };
test('accepts valid integers and both inclusive bounds', () => {
  for (const value of [40, 600, '125']) assert.equal(validateReading({...valid,value},today).value, Number(value));
});
test('rejects missing, fractional, out-of-range and non-numeric inputs', () => {
  for (const value of ['', ' ', null, undefined]) assert.throws(()=>validateReading({...valid,value},today), /Please enter a glucose value/);
  for (const value of [39,601,100.5,'1e2','abc',true,[],{}]) assert.throws(()=>validateReading({...valid,value},today), /whole number/);
});
test('rejects future dates, invalid dates and invalid slots', () => {
  assert.throws(()=>checkDate('2026-10-16',today), /future/);
  assert.throws(()=>checkDate('2026-02-30',today), /valid date/);
  assert.throws(()=>checkDate('10/15/2026',today), /valid date/);
  assert.throws(()=>validateReading({...valid,slot:'snack'},today), /time slot/);
});
test('calculates the three report periods from selected date', () => {
  assert.deepEqual(dateRanges(today,today),{
    daily:{start:'2026-10-15',end:'2026-10-15'},
    monthToDate:{start:'2026-10-01',end:'2026-10-15'},
    monthly:{start:'2026-09-01',end:'2026-09-30'}
  });
});
test('handles January year rollover and leap-day February', () => {
  assert.deepEqual(dateRanges('2026-01-01',today).monthly,{start:'2025-12-01',end:'2025-12-31'});
  assert.deepEqual(dateRanges('2024-03-01',today).monthly,{start:'2024-02-01',end:'2024-02-29'});
});
test('normalizes email without changing the password',()=>{
  assert.deepEqual(validateCredentials({name:'  Demo User ',email:' DEMO@EXAMPLE.COM ',password:' Password1 '},true),
    {name:'Demo User',email:'demo@example.com',password:' Password1 '});
  assert.throws(()=>validateCredentials({email:'not-email',password:'password'},true),/valid email/);
  assert.throws(()=>validateCredentials({name:'Demo',email:'demo@example.com',password:'short'},true),/at least 8/);
});
