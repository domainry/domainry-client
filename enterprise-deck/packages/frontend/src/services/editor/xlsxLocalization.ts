import { t } from '@lingui/core/macro';
import type { XlsxLossyReason } from './xlsxCodec';

export function translateXlsxLossyReason(reason: XlsxLossyReason): string {
  switch (reason) {
    case 'Charts or images':
      return t`Charts or images`;
    case 'Legacy XLS format':
      return t`Legacy XLS format`;
    case 'Pivot tables':
      return t`Pivot tables`;
    case 'Excel tables':
      return t`Excel tables`;
    case 'External links':
      return t`External links`;
    case 'Comments':
      return t`Comments`;
    case 'Slicers':
      return t`Slicers`;
    case 'Embedded objects':
      return t`Embedded objects`;
    case 'Macros':
      return t`Macros`;
    case 'Conditional formatting':
      return t`Conditional formatting`;
    case 'Data validation':
      return t`Data validation`;
    case 'Hyperlinks':
      return t`Hyperlinks`;
    case 'Sheet protection':
      return t`Sheet protection`;
    case 'Filters':
      return t`Filters`;
    case 'Named ranges':
      return t`Named ranges`;
    case 'Hidden sheets':
      return t`Hidden sheets`;
    case 'Workbook metadata':
      return t`Workbook metadata`;
  }
}