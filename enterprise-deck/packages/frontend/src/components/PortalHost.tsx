import { observer } from 'mobx-react-lite';
import { Fragment } from 'react';
import { createPortal } from 'react-dom';
import { portalHostService } from './portalHostService';

export const PortalHost = observer(function PortalHost() {
  return (
    <>
      {Array.from(portalHostService.entries.entries()).map(([id, entry]) => {
        if (!entry.shouldRender || !entry.props) return null;
        const Comp = entry.Component;
        return (
          <Fragment key={id}>
            {createPortal(
              <Comp {...entry.props} isOpen={entry.isOpen} onClose={() => entry.close()} />,
              document.body,
            )}
          </Fragment>
        );
      })}
    </>
  );
});
