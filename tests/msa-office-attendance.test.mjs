import test from 'node:test';
import assert from 'node:assert/strict';
import {distanceM,OFFICE_POLICY} from '../backend/msa-office-attendance.mjs';

test('4D-1 haversine distance and approved policy values (K30 A2/A4)',()=>{
  const office={lat:-6.2,lng:106.8166};
  assert.equal(distanceM(office,office),0);
  assert.ok(Math.abs(distanceM(office,{lat:-6.201,lng:106.8166})-111.2)<1);
  assert.ok(Math.abs(distanceM({lat:0,lng:0},{lat:0,lng:1})-111195)<10);
  assert.deepEqual([OFFICE_POLICY.radiusM,OFFICE_POLICY.maxAccuracyM,OFFICE_POLICY.rawRetentionDays,OFFICE_POLICY.distanceStepM],[150,100,30,10]);
  assert.deepEqual([OFFICE_POLICY.mockAccuracyM,OFFICE_POLICY.maxSpeedMps],[1,70]);
});
