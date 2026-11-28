import test from 'node:test';
import assert from 'node:assert/strict';
import { NotificationAgentCore, routeForNotification } from '../src/notificationAgentCore.ts';

function setup({ platform = 'ios', enabled = true, permission = true, now = Date.parse('2026-01-01T00:00:00Z') } = {}) {
  const calls = { channel:0, permission:0, request:0, scheduled:[], canceled:[], cancelAll:0, stored:[], cleared:0, preference:enabled };
  const driver = {
    async createAndroidChannel() { calls.channel++; },
    async getPermission() { calls.permission++; return permission; },
    async requestPermission() { calls.request++; return permission; },
    async schedule(title, when, data) { calls.scheduled.push({title,when,data}); return `notification-${calls.scheduled.length}`; },
    async cancel(id) { calls.canceled.push(id); },
    async cancelAll() { calls.cancelAll++; },
    async listScheduledIds() { return calls.scheduled.map((_,i)=>`notification-${i+1}`); },
  };
  const store = {
    async getEnabled() { return calls.preference; },
    async setEnabled(value) { calls.preference=value; },
    list() { return calls.stored; },
    add(record) { calls.stored.push(record); },
    remove(id) { calls.stored=calls.stored.filter(r=>r.id!==id); },
    clear() { calls.stored=[]; calls.cleared++; },
  };
  return { agent:new NotificationAgentCore(platform,driver,store,()=>now), calls };
}

test('schedules a future reminder and records the native notification id', async () => {
  const {agent,calls}=setup();
  assert.equal(await agent.schedule('Exam',new Date('2026-01-02T09:00:00Z'),'task-1'),null);
  assert.equal(calls.scheduled.length,1);
  assert.equal(calls.stored[0].id,'notification-1');
});

test('rejects past reminders and reminders while notifications are disabled', async () => {
  const past=setup();
  assert.match(await past.agent.schedule('Exam',new Date('2025-12-31T23:00:00Z'),'task-1'),/future time/);
  const off=setup({enabled:false});
  assert.match(await off.agent.schedule('Exam',new Date('2026-01-02T09:00:00Z'),'task-1'),/turned off/);
  assert.equal(off.calls.scheduled.length,0);
});

test('deduplicates by reference and scheduled time', async () => {
  const {agent,calls}=setup();
  const at=new Date('2026-01-02T09:00:00Z');
  await agent.schedule('Exam',at,'task-1');
  await agent.schedule('Exam',at,'task-1');
  assert.equal(calls.scheduled.length,1);
});

test('asks for permission and does not schedule when denied', async () => {
  const {agent,calls}=setup({permission:false});
  assert.match(await agent.schedule('Exam',new Date('2026-01-02T09:00:00Z'),'task-1'),/not permitted/);
  assert.equal(calls.request,1);
  assert.equal(calls.scheduled.length,0);
});

test('android channel is created and disabling cancels scheduled notifications', async () => {
  const {agent,calls}=setup({platform:'android'});
  await agent.schedule('Exam',new Date('2026-01-02T09:00:00Z'),'task-1');
  await agent.setEnabled(false);
  assert.equal(calls.channel,1);
  assert.equal(calls.cancelAll,1);
  assert.equal(calls.cleared,1);
  assert.equal(calls.preference,false);
});

test('cancels a reminder by its reference', async () => {
  const {agent,calls}=setup();
  await agent.schedule('Exam',new Date('2026-01-02T09:00:00Z'),'task-1');
  await agent.cancelFor('task-1');
  assert.deepEqual(calls.canceled,['notification-1']);
  assert.equal(calls.stored.length,0);
});

test('reconcile removes stale reminders that are no longer scheduled by the OS', async () => {
  const {agent,calls}=setup();
  calls.stored.push({id:'already-fired',refType:'task',refId:'old-task',fireAt:'2026-01-01T01:00:00Z'});
  await agent.reconcile();
  assert.equal(calls.stored.length,0);
});

test('web clearly reports that local reminders are unsupported', async () => {
  const {agent,calls}=setup({platform:'web'});
  assert.match(await agent.schedule('Exam',new Date('2026-01-02T09:00:00Z'),'task-1'),/mobile app only/);
  assert.equal(calls.scheduled.length,0);
});

test('notification taps open tasks for task reminders and chat otherwise', () => {
  assert.equal(routeForNotification({reminderType:'task'}),'/(tabs)/tasks');
  assert.equal(routeForNotification({reminderType:'reminder'}),'/(tabs)/chat');
});
