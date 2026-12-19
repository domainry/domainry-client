import firstImage from '@/assets/manager-example-prompts/1.png';
import secondImage from '@/assets/manager-example-prompts/2.png';
import thirdImage from '@/assets/manager-example-prompts/3.png';

export const managerExamplePromptAssets = {
  'saas-app': firstImage,
  ecommerce: secondImage,
  'landing-page': thirdImage,
} as const;

export type ManagerExamplePromptImageKey = keyof typeof managerExamplePromptAssets;
