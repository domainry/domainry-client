import { telemetryService } from '@/services/TelemetryService';
import { LogEntry } from '@/services/LogEntry';

// ── 126 Template 列表页 ────────────────────────────────────────────────────

export const logTemplateListDisplay = () => {
  try {
    telemetryService.log(LogEntry.templateList, {
      from: 'cloud_agent',
      page: 'template',
      type: 'display',
    });
  } catch (error) {
    console.warn('Template list display telemetry error:', error);
  }
};

export const logTemplateListClick = (templateName: string) => {
  try {
    telemetryService.log(LogEntry.templateList, {
      from: 'cloud_agent',
      page: 'template',
      type: 'click',
      ext: { template_name: templateName },
    });
  } catch (error) {
    console.warn('Template list click telemetry error:', error);
  }
};

// ── 127 Template 单个模版预览 ──────────────────────────────────────────────

export type TemplateItemClickTarget = 'cancel' | 'use_template' | 'page_click' | 'preview';

export const logTemplateItemDisplay = (templateName: string) => {
  try {
    telemetryService.log(LogEntry.templateItem, {
      from: 'template',
      page: 'template_item',
      type: 'display',
      ext: { template_name: templateName },
    });
  } catch (error) {
    console.warn('Template item display telemetry error:', error);
  }
};

export const logTemplateItemClick = (
  target: TemplateItemClickTarget,
  templateName: string,
) => {
  try {
    telemetryService.log(LogEntry.templateItem, {
      from: 'template',
      page: 'template_item',
      type: 'click',
      target,
      ext: { template_name: templateName },
    });
  } catch (error) {
    console.warn('Template item click telemetry error:', error);
  }
};
