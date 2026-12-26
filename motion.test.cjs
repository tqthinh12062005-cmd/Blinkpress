'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {LivingMotion} = require('./motion.js');
const empty = {breath:null, glow:null, drift:null, pulse:null, rate:null};
const event = (kind, at, value) => ({type:'rhythm', kind, at, value});
test('a blank page has no default rates or automatic pulse', () => {
  const m = new LivingMotion();
  for (const v of [null, {}, {type:'sample',at:1,closed:true},event('pulse',1,NaN),event('rate',2,0),
     event('breath',-1,17),event('rate',2,Infinity),event('constructor',3,4),event('pulse',1,'72')])
    assert.equal(m.push(v,0),false);
  assert.deepEqual(m.frame(500),empty);
});
test('tempo follows the two independent rates with no instantaneous phase jump', () => {
  const m = new LivingMotion();
  m.push(event('pulse',100,60),0);
  assert.equal(m.frame(500).glow,1);
  assert.equal(m.frame(500).drift,null);
  m.push(event('rate',101,15),500);
  m.push(event('pulse',600,120),500);
  assert.equal(m.frame(500).glow,1);
  assert.equal(m.frame(750).glow,0);
  assert.equal(m.frame(1500).drift,1);
  assert.equal(m.frame(1500).breath,null);
});
test('stale and reordered samples cannot keep a rate alive', () => {
  const m = new LivingMotion();
  m.push(event('pulse',100,68),5);
  m.push(event('rate',200,16),3000);
  assert.equal(m.push(event('pulse',99,90),5900),false);
  assert.equal(m.frame(6005).glow,null);
  assert.equal(m.frame(6005).rate,16);
  assert.deepEqual(m.frame(9000),empty);
});
test('chest trace warms up, follows changes, and resets after an interruption', () => {
  const m = new LivingMotion();
  for(let i=0;i<7;i++) m.push(event('breath',i*100,1),i*100);
  assert.equal(m.frame(600).breath,null);
  for(let i=7;i<20;i++) m.push(event('breath',i*100,1),i*100);
  assert.equal(m.frame(1900).breath,0);
  for(let i=20;i<34;i++) m.push(event('breath',i*100,i),i*100);
  assert.ok(m.frame(3300).breath>.9);
  for(let i=34;i<=65;i++) m.push(event('breath',i*100,65-i),i*100);
  assert.ok(m.frame(6500).breath<-.85);
  assert.deepEqual(m.frame(8000),empty);
  m.push(event('breath',8900,9),8900);
  assert.deepEqual(m.frame(8900),empty);
});
test('batches use source timing, history is bounded, reset drops all signal state', () => {
  const m = new LivingMotion();
  for(let i=0;i<720;i++) m.push(event('breath',i*10,2+Math.sin(i*.1)),Math.ceil(i/10)*100);
  assert.ok(Math.abs(m.frame(7200).breath)<=1);
  assert.ok(m.history.length<=480);
  m.push(event('rate',7200,12),7200);
  m.push(event('pulse',7200,85),7200);
  m.reset();
  assert.deepEqual(m.frame(7200),empty);
  assert.equal(m.history.length,0);
  assert.equal(m.push(event('rate',10,13),7300),true);
});
