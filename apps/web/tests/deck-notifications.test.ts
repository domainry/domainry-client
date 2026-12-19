import test from 'node:test';
import assert from 'node:assert/strict';
import {allowNotifications,localTaskStatus} from '../src/enterprise/localNotifications.ts';

test('only explicit enabling requests permission, denial is visible', async()=>{
  await assert.rejects(allowNotifications(undefined),/不支持/);
  const api={permission:'default',requestPermission:async()=>'denied'} as unknown as typeof Notification;
  await assert.rejects(allowNotifications(api),/允许/);
  await allowNotifications({...api,permission:'granted'} as typeof Notification);
});

test('local completion, failure and approval signal the original Deck and gate lock screen alerts',()=>{
  const events:unknown[][]=[];
  const alerts:string[]=[];
  class Platform {
    static permission='granted';
    constructor(title:string,options:NotificationOptions){assert.equal(title,'Verdent');alerts.push(options.body!);}
  }
  const send=(state:'completed'|'pending'|'error',enabled=true,focused=false)=>
    localTaskStatus((...args)=>events.push(args),2,'local',state,enabled,focused,Platform as unknown as typeof Notification);
  send('completed',true,true);
  send('pending',false);
  assert.deepEqual(events[0],['session:status-changed',2,'local','completed','success']);
  assert.equal(alerts.length,0);
  send('pending');
  send('completed');
  send('error');
  Platform.permission='denied';
  send('completed');
  assert.deepEqual(alerts,['本机任务等待审批','本机任务已完成','本机任务执行失败']);
  assert.equal(events.length,6);
});
