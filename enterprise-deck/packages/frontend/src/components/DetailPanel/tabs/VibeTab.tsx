import React from 'react';

interface VibeTabProps {
  sessionId: string;
}

export const VibeTab: React.FC<VibeTabProps> = ({ sessionId: _sessionId }) => {
  return (
    <div className='h-full flex flex-col items-center justify-center text-foreground-500'>
      {/* TODO: Add experimental features here */}
      {/* This tab is for internal testing and feature validation */}
    </div>
  );
};
