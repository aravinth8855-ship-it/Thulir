import assert from 'node:assert/strict';
import {defaults,storefrontInput} from '../backend/services/storefront.js';
const cats=['Ethnic Wear','Jewellery','Western Wear'].map(name=>({name}));
const cfg=storefrontInput({...defaults,heroSettings:[{source:'manual',title:'Special collection',badge:'Special deal',description:'New arrivals'}]},cats);
assert.equal(cfg.heroSettings[0].source,'manual');assert.equal(cfg.heroSettings[0].title,'Special collection');assert.equal(cfg.heroSettings[1].source,'premium');assert.throws(()=>storefrontInput({...defaults,heroSettings:[{title:'x'.repeat(101)}]},cats));assert.throws(()=>storefrontInput({...defaults,offerSettings:[{start:'2027-01-01T00:00:00Z',end:'2026-01-01T00:00:00Z'}]},cats));console.log('Round 3 promotion configuration validation passed');
