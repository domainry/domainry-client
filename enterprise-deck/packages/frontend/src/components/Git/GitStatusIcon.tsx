import { GitFileChange } from '@verdent/shared';

export const renderGitStatusIcon = (status: GitFileChange['status']) => {
  switch (status) {
    case 'added':
      return <span className='text-[#81b88b]'>A</span>;
    case 'modified':
      return <span className='text-[#E2C08D]'>M</span>;
    case 'deleted':
      return <span className='text-[#c74e39]'>D</span>;
    case 'renamed':
      return <span className='text-[#73C991]'>R</span>;
    case 'untracked':
      return <span className='text-[#73C991]'>U</span>;
    case 'conflicted':
      return <span className='text-[#e4676b]'>!</span>;
    default:
      return <span className='text-clear-500'>?</span>;
  }
};
