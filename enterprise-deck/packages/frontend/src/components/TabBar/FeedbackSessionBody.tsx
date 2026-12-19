import { observer } from 'mobx-react-lite';
import { useEffect, useState, type ComponentProps } from 'react';

import { FeedbackBody } from './FeedbackBody';
import { useProductCapabilities } from '../../contexts/ProductCapabilitiesContext';
import {
  buildFeedbackSessionContext,
  getFeedbackScopeKey,
} from './feedbackSessionContext';

type FeedbackSessionBodyProps = Omit<ComponentProps<typeof FeedbackBody>, 'sessionContext'>;

/** Captures one immutable feedback context for this mounted open cycle. */
export const FeedbackSessionBody = observer(function FeedbackSessionBody(
  props: FeedbackSessionBodyProps,
) {
  const { hostedProductServices } = useProductCapabilities();
  const [sessionContext, setSessionContext] = useState(buildFeedbackSessionContext);
  const liveSessionContext = sessionContext.isContextReady
    ? sessionContext
    : buildFeedbackSessionContext();
  const scopeChanged = getFeedbackScopeKey() !== sessionContext.scopeKey;

  useEffect(() => {
    if (scopeChanged) props.onClose();
  }, [props.onClose, scopeChanged]);

  useEffect(() => {
    if (
      !sessionContext.isContextReady &&
      liveSessionContext.isContextReady &&
      liveSessionContext.scopeKey === sessionContext.scopeKey
    ) {
      setSessionContext(liveSessionContext);
    }
  }, [liveSessionContext, sessionContext]);

  if (scopeChanged) return null;
  if (!hostedProductServices) return null;
  return <FeedbackBody {...props} sessionContext={sessionContext} />;
});
