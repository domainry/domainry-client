export interface GuideItem {
  title: string;
  description: string;
  imageName: string;
}

export const guideItems: GuideItem[] = [
  {
    title: 'Fast Project Switching',
    description: 'Quickly open and switch between different projects.',
    imageName: 'open-project',
  },
  {
    title: 'Isolated Parallel Workspaces',
    description:
      'Workspaces let you run tasks in parallel without interference. Each workspace is an isolated folder created from your branch.',
    imageName: 'workspace',
  },
  {
    title: 'In-workspace Multitasking',
    description:
      'Smoothly create multiple tasks in the current workspace to tackle specific goals or features.',
    imageName: 'newtask',
  },
];
