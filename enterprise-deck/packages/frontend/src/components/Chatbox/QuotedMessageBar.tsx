import { observer } from 'mobx-react-lite';
import { QuotedMessageBarView } from '@verdent/app-shared-ui';
import { topicStore } from '@/models/TopicStore';

interface QuotedMessageBarProps {
  useReplyPanel?: boolean;
}

export const QuotedMessageBar = observer(function QuotedMessageBar({ useReplyPanel }: QuotedMessageBarProps) {
  const quoted = useReplyPanel ? topicStore.replyPanelQuotedMessage : topicStore.quotedMessage;
  if (!quoted) return null;

  const handleClear = () => {
    if (useReplyPanel) {
      topicStore.clearReplyPanelQuotedMessage();
    } else {
      topicStore.clearQuotedMessage();
    }
  };

  return <QuotedMessageBarView quoted={quoted} onClear={handleClear} />;
});
