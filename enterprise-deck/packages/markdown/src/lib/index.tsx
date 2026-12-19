import ContainerInner, { ContainerProps } from '@components/Container';
import { VerdentDesignProvider } from '@verdent/design';

import '@styles/App.less';

export { insertToChatCtx } from '@plugins/toolbar';
export type { SelectionInfo } from '@plugins/toolbar';

const Container = (props: ContainerProps) => (
  <VerdentDesignProvider>
    <ContainerInner {...props} />
  </VerdentDesignProvider>
);

export { Container };
export type { ContainerProps };
export default Container;
