import { msg } from '@lingui/core/macro';

export const enterpriseCreditMessages = {
  providerBillingUnavailable: msg`The model service cannot process this request because of a billing issue. Contact your administrator to check its balance or billing status.`,
  insufficient: msg`Your Enterprise Credits are insufficient for this model request. Submit a Credits request for approval, then retry after it is approved.`,
  request: msg`Request Credits`,
};
