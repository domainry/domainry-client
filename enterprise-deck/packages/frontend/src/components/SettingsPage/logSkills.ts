import type { SkillData, SkillDetail, SkillSearchResult, StoreSkillSearchResult } from '@verdent/main/types';
import { telemetryService } from '@/services/TelemetryService';
import { LogEntry } from '@/services/LogEntry';
import { getSimpleTelemetryExt } from '@/utils/telemetryUtils';

type SkillsDisplayPage = 'skills' | 'skills_market';
type SkillActionTarget = 'refresh' | 'edit' | 'delete' | 'swith' | 'install';
type SkillLike = Pick<SkillData | SkillSearchResult | SkillDetail, 'name' | 'isBuiltin'>;
type StoreSkillLike = Pick<StoreSkillSearchResult, 'name'>;

interface SkillTelemetryInfo {
  name: string;
  is_enabled: 1;
  system_self: 0 | 1;
}

function buildSkillInfo(skill: SkillLike | StoreSkillLike): SkillTelemetryInfo {
  return {
    name: skill.name,
    is_enabled: 1,
    system_self: 'isBuiltin' in skill && skill.isBuiltin ? 1 : 0,
  };
}

export function logSkillsDisplay(page: SkillsDisplayPage, skills: Array<SkillLike | StoreSkillLike>) {
  try {
    telemetryService.log(LogEntry.skillsDisplay, {
      page,
      type: 'display',
      ext: {
        ...getSimpleTelemetryExt(),
        skills_list: skills.map(buildSkillInfo),
      },
    });
  } catch (error) {
    console.warn('Skills display telemetry error:', error);
  }
}

export function logCreateSkillClick() {
  try {
    telemetryService.log(LogEntry.skillsCreate, {
      page: 'skills',
      type: 'click',
      target: 'add_new_skills',
      ext: getSimpleTelemetryExt(),
    });
  } catch (error) {
    console.warn('Create skill telemetry error:', error);
  }
}

export function logSkillAction(target: SkillActionTarget, skill: SkillLike | StoreSkillLike) {
  try {
    telemetryService.log(LogEntry.skillsAction, {
      page: 'skills',
      type: 'click',
      target,
      ext: {
        ...getSimpleTelemetryExt(),
        skills_info: buildSkillInfo(skill),
      },
    });
  } catch (error) {
    console.warn('Skill action telemetry error:', error);
  }
}
