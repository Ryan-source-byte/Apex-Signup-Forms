import assert from 'node:assert/strict';
import { calendar, hours, parseForm, parseResponse } from '../lib/forms.ts';

const sites = ['Mandurah', 'Cockburn Central'];
const form = parseForm({ kind:'availability', fields:[], schedule:{
  from:'2026-12-24', to:'2027-01-10', sites, teamCHours:true,
}});
const schedule = form.schedule;
const day = { date:schedule.from, start:'07:00', end:'17:00', sites };
const total = (data) => hours(parseResponse(form,{days:[{...day,...data}]}).days,schedule);
assert.equal(total({}),9);
assert.equal(total({lunch:false}),9);
assert.equal(total({sites:['Mandurah'],start:'08:00'}),9);
assert.equal(total({sites:['Cockburn Central'],start:'08:00'}),8);
assert.equal(total({end:'12:00'}),5);
assert.equal(total({start:'13:00'}),4);
assert.equal(total({end:'14:00',lunch:true}),6);
assert.equal(total({end:'14:00',lunch:false}),7);
assert.equal(total({end:'07:30',lunch:true}),0.5);
assert.equal(hours([day],{...schedule,teamCHours:false}),10);
const days = calendar(schedule.from,schedule.to).map(date=>({...day,date}));
assert.equal(hours(parseResponse(form,{days}).days,schedule),162);
assert.equal(hours(parseResponse(form,{unavailable:true}).days,schedule),0);
console.log('Team C hours, lunch, short shifts, location choices and 18-day total passed.');
