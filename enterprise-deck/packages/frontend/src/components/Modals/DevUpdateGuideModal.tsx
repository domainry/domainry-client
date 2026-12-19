import { observer } from 'mobx-react-lite';
import { appViewModel } from '../AppViewModel';
import { UpdateGuideModal } from '../UserGuide/UpdateGuideModal';

export const DevUpdateGuideModal = observer(() => {
  return (
    <UpdateGuideModal
      isOpen={appViewModel.updateGuideModalOpen}
      onClose={() => appViewModel.hideUpdateGuideModal()}
    />
  );
});
