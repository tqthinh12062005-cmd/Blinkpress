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
const {SignalCheck} = require('./motion.js');
const full = {breath:0, glow:0, drift:0, rate:16, pulse:75};
test('guided start requires two seconds together and an enabled view', () => {
  const check = new SignalCheck();
  for(const t of [0,500,1000,1500,1999]) assert.equal(check.observe(t,full,true),false);
  assert.equal(check.observe(2000,full,true),true);
  assert.equal(check.observe(2001,full,false),false);
  assert.equal(check.observe(3000,full,true),false);
  assert.equal(check.observe(4800,full,true),false); // delayed callbacks
  assert.equal(check.observe(5700,full,true),false);
  check.lostView();
  assert.equal(check.observe(6900,full,true),false);
  assert.equal(check.interruptions,1);
});
test('missing channels and disjoint availability never start the guided recording', () => {
  const check = new SignalCheck();
  for (let i=0;i<50;i++) {
    const key=Object.keys(full)[i%5];
    assert.equal(check.observe(500*i,{...full,[key]:null},true),false);
  }
  for (const kind of ['pulse','breath','rate']) check.note({kind,state:'accepted'});
  assert.equal(check.observe(25200,empty,true),false);
  assert.equal(check.observe(26100,{...full,glow:NaN},true),false);
});
test('only fixed labels appear in the timeout summary, no measurements or external text', () => {
  const c = new SignalCheck();
  c.note({kind:'pulse',state:'weak'});
  c.note({kind:'pulse',state:'secret'});
  c.note({kind:'breath',state:'clock'});
  c.note({kind:'rate',state:'constructor'});
  c.note({kind:'__proto__',state:'accepted'});
  const msg=c.report(empty,true,false);
  assert.match(msg,/Clock mismatch.*No sample yet.*Low confidence/);
  assert.doesNotMatch(msg,/secret|constructor|__proto__|75|16/);
  assert.doesNotMatch(c.report(full,true,false),/75|16|bpm/);
  assert.equal(c.label('breath',full),'Ready');
});
test('a new bad reading takes a channel out immediately, including while recording', () => {
  const m=new LivingMotion();
  m.push(event('pulse',100,75),100);
  m.push(event('rate',100,16),100);
  assert.equal(m.reject({kind:'pulse',state:'accepted'}),false);
  assert.equal(m.reject({kind:'pulse',state:'untrusted'}),false);
  assert.notEqual(m.frame(102).glow,null);
  assert.equal(m.reject({kind:'pulse',state:'weak'}),true);
  assert.equal(m.frame(103).glow,null);
  assert.equal(m.frame(103).rate,16);
  assert.equal(m.push(event('pulse',100,75),104),false);
  assert.equal(m.frame(104).glow,null);
  assert.equal(m.push(event('pulse',200,75),201),true);
  assert.notEqual(m.frame(201).glow,null);
  for(let i=0;i<15;i++) m.push(event('breath',i*100,i),i*100);
  assert.notEqual(m.frame(1400).breath,null);
  assert.equal(m.reject({kind:'breath',state:'unstable'}),true);
  assert.equal(m.frame(1400).breath,null);
  m.push(event('breath',1500,2),1500);
  assert.equal(m.frame(1501).breath,null);
});

test('signal timeout gives a fixed troubleshooting code without disclosing any numeric rates',()=>{
  const c=new SignalCheck();
  assert.match(c.report(empty,false,false),/^\[SIGNAL-VIEW\]/);
  assert.match(c.report(empty,true,true),/^\[SIGNAL-PAUSED\]/);
  assert.match(c.report(empty,true,false),/^\[SIGNAL-MISSING\]/);
  c.note({kind:'pulse',state:'late'});
  assert.match(c.report(empty,true,false),/^\[SIGNAL-STALE\]/);
  c.note({kind:'pulse',state:'clock'});
  assert.match(c.report(empty,true,false),/^\[SIGNAL-CLOCK\]/);
  c.note({kind:'pulse',state:'weak'});
  assert.match(c.report({...full,pulse:null},true,false),/^\[SIGNAL-QUALITY\]/);
  assert.match(c.report(full,true,false),/^\[SIGNAL-HOLD\]/);
  assert.doesNotMatch(c.report(full,true,false),/75|16|bpm|breaths\/min/);
});

test('trio requires fresh breathing rate, pulse, and blink stream for the full two seconds', () => {
  const m = new SignalCheck(3);
  const frame = {...full,breath:null};
  assert.equal(m.label('breath',full),'Off');
  assert.equal(m.observe(0,frame,true),false);
  assert.equal(m.observe(900,frame,true),false);
  assert.equal(m.observe(1800,{...frame,drift:null},true),false);
  assert.equal(m.observe(2100,frame,true),false);
  assert.equal(m.observe(3200,frame,true),false);
  assert.equal(m.observe(4100,frame,true),true);
  assert.equal(m.observe(4200,frame,false),false);
  assert.match(m.report(frame,true,false),/^\[SIGNAL-HOLD\].*Chest: Off/);
  assert.doesNotMatch(m.report(frame,true,false),/75|16|bpm/);
});

test('two inputs keep pulse and blink mandatory, ignoring unwanted receipt of any other signal', () => {
  const m = new SignalCheck(2);
  assert.throws(()=>new SignalCheck(1),RangeError);
  assert.throws(()=>new SignalCheck('2'),RangeError);
  for (const kind of ['rate','breath']) {
    m.note({kind,state:'accepted'});
    assert.equal(m.label(kind,full),'Off');
    assert.equal(m.notes[kind],undefined);
  }
  const frame = {...empty,glow:0,pulse:70};
  for (let i=0;i<=3;i++) assert.equal(m.observe(i*1000,{...full,glow:null},true),false);
  for (let i=4;i<=6;i++) assert.equal(m.observe(i*1000,frame,true),i===6);
  assert.equal(m.observe(6050,{...frame,pulse:null},true),false);
  assert.match(m.report(frame,true,false),/Chest: Off.*Breathing rate: Off.*Pulse: Ready/);
});
