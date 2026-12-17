import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const source = 'unity-client/Assets/Scripts/VFX/SpellCastVFX.cs';
const shader = 'unity-client/Assets/Resources/SpellCast.shader';
const old = (path: string) => execFileSync('git',['show','d4b9fe5:'+path],{encoding:'utf8'}).replace(/\r\n/g,'\n');
const now = (path: string) => readFileSync(path,'utf8').replace(/\r\n/g,'\n');
const section = (text: string, start: string, end: string) => text.split(start,2)[1].split(end,1)[0];

describe('Cinematic spell upgrade',()=>{
 it('keeps Doom and eruption/meteor shader branches byte-identical',()=>{
  for(const [start,end] of [
   ['  if(_Kind>3.5){','  if(_Kind>2.5){'],
   ['  if(_Kind<.5){',' ENDCG'],
  ]) expect(section(now(shader),start,end)).toEqual(section(old(shader),start,end));
  expect(section(now(source),'            if (style == "void")','            if (!eruption)'))
   .toEqual(section(old(source),'            if (style == "void")','            if (!eruption)'));
 });
 it('excludes meteor scheduling, volcanic field, eruption and Doom from the cinematic path',()=>{
  const condition=section(now(source),'            bool preserve = ',';');
  for(const id of ['meteor_cataclysm','volcanic_burst','volcanic_caldera_field','red-rework-meteor','dec13-ember-019','glo-ctl-red-13','meteor ||']) expect(condition).toContain(id);
  expect(now(source)).toContain('cinematic = !preserve && style != "void"');
  expect(now(shader)).toContain('aftermath(p,t,seed');
 });
});
