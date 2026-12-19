import { Trans } from '@lingui/react/macro';
import { observer } from 'mobx-react-lite';
import { CatalogTabs } from '../Sidebar/CatalogTabs';

export type JsonFormMode = 'form' | 'json';

interface JsonFormModeToggleProps {
  mode: JsonFormMode;
  onChange: (mode: JsonFormMode) => void;
}

export const JsonFormModeToggle = observer(({ mode, onChange }: JsonFormModeToggleProps) => (
  <CatalogTabs
    tabs={['form', 'json'] as const}
    active={mode}
    onChange={onChange}
    labels={{
      form: <Trans>Form</Trans>,
      json: <Trans>JSON</Trans>,
    }}
    className='w-[136px] min-w-[136px]'
  />
));
