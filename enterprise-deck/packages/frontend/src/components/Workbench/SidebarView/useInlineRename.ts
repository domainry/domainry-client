import { useCallback, useEffect, useRef, useState } from 'react';
import type { SessionModel } from '../../../models/SessionModel';

export function useInlineRename(session: SessionModel | undefined) {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(session?.name ?? '');
  const inputRef = useRef<HTMLInputElement>(null);

  // Sync editValue when session.name changes externally.
  useEffect(() => {
    setEditValue(session?.name ?? '');
  }, [session?.name]);

  // Auto-focus and select input content when entering edit mode.
  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleRename = useCallback(() => {
    const trimmedValue = editValue.trim();
    if (session && trimmedValue && trimmedValue !== session.name) {
      session.updateName(trimmedValue);
    }
    setIsEditing(false);
    setEditValue(session?.name ?? '');
  }, [editValue, session]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        handleRename();
      } else if (e.key === 'Escape') {
        setIsEditing(false);
        setEditValue(session?.name ?? '');
      }
    },
    [handleRename, session?.name],
  );

  const startEditing = useCallback(() => {
    if (session) setIsEditing(true);
  }, [session]);

  return {
    isEditing,
    editValue,
    setEditValue,
    inputRef,
    handleRename,
    handleKeyDown,
    startEditing,
  };
}
