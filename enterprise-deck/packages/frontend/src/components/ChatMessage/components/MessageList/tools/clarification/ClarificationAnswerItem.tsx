import { css } from '@emotion/react';
import styled from '@emotion/styled';
import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { Input } from '@verdent/design';
import {
  EditPencilIcon,
  NotSelectedIcon,
  RadioCheckedIcon,
  RadioUncheckedIcon,
  SelectedOkIcon,
} from '@verdent/design/icons';
import { IconButton } from '@verdent/design/v2';
import React, { useEffect, useRef, useState } from 'react';
import {
  StreamingPlainText,
  StreamingTimelineReveal,
} from '../../assistant-message/StreamingTextSegments';
import { CLARIFICATION_CONTROL_REVEAL_MAX_DELAY_MS } from './clarificationPresentation';

interface ClarificationAnswerItemProps {
  checked: boolean;
  value: string;
  onChange: (value: string) => void;
  onCheckedChange: (checked: boolean) => void;
  type?: 'checkbox' | 'radio';
  disabled?: boolean;
  placeholder?: string;
  /** If true, automatically enter editing mode on mount */
  autoEdit?: boolean;
  /** Called when input loses focus */
  onBlur?: () => void;
  animatePresentation?: boolean;
}

export const ClarificationAnswerItem: React.FC<ClarificationAnswerItemProps> = ({
  checked,
  value,
  onChange,
  onCheckedChange,
  type = 'checkbox',
  disabled = false,
  placeholder,
  autoEdit = false,
  onBlur,
  animatePresentation = false,
}) => {
  useLingui();
  const [isEditing, setIsEditing] = useState(autoEdit);
  const inputRef = useRef<HTMLInputElement>(null);
  const isComposingRef = useRef(false);

  useEffect(() => {
    if (isEditing && !disabled && inputRef.current) {
      inputRef.current.focus();
    }
  }, [disabled, isEditing]);

  useEffect(() => {
    if (disabled && isEditing) {
      setIsEditing(false);
    }
  }, [disabled, isEditing]);

  const handleToggle = () => {
    if (disabled) return;
    onCheckedChange(!checked);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (isComposingRef.current) return;
    if (e.key === 'Enter' || e.key === 'Escape') {
      setIsEditing(false);
      onBlur?.();
    }
  };

  const content = (
    <Container
      $disabled={disabled}
      $isEditing={isEditing}
      onClick={handleToggle}
      onDoubleClick={() => {
        if (!disabled) setIsEditing(true);
      }}
    >
      <RadioWrapper>
        <SelectionIcon checked={checked} disabled={disabled} type={type} />
      </RadioWrapper>

      {isEditing && !disabled ? (
        <InputWrapper>
          <Input
            ref={inputRef}
            value={value}
            onValueChange={onChange}
            placeholder={placeholder}
            size='sm'
            autoFocus
            onBlur={() => {
              setIsEditing(false);
              onBlur?.();
            }}
            onKeyDown={handleKeyDown}
            onCompositionStart={() => {
              isComposingRef.current = true;
            }}
            onCompositionEnd={() => {
              isComposingRef.current = false;
            }}
            classNames={{
              inputWrapper:
                'h-[20px] min-h-[20px] rounded w-full !ring-0 !ring-offset-0 bg-transparent shadow-none border-none group-data-[hover]:bg-transparent group-data-[focus]:bg-transparent px-0',
              input: 'text-[14px] leading-5 !text-black-clear-85-v2 font-normal',
            }}
          />
        </InputWrapper>
      ) : (
        <TextWrapper>
          <Text>
            {animatePresentation ? <StreamingPlainText value={value || 'null'} /> : value || 'null'}
          </Text>
          <IconButton
            size={20}
            icon={<EditPencilIcon size={14} />}
            isDisabled={disabled}
            onPress={() => {
              if (disabled) return;
              setIsEditing(true);
              onCheckedChange(true);
            }}
            tooltip={t`Edit`}
            className={`edit-icon mr-1 flex-none text-clear-600 ${
              disabled ? 'edit-icon-disabled' : ''
            }`}
          />
        </TextWrapper>
      )}
    </Container>
  );

  return (
    <ClarificationAnswerReveal
      enabled={animatePresentation}
      preserveOrder
      animateLayout
      maxDelayMs={CLARIFICATION_CONTROL_REVEAL_MAX_DELAY_MS}
    >
      {content}
    </ClarificationAnswerReveal>
  );
};

// --- Styled Components ---

const ClarificationAnswerReveal = styled(StreamingTimelineReveal)`
  width: calc(100% + 8px);
  margin: 0 -4px;
`;

const Container = styled.div<{ $disabled?: boolean; $isEditing?: boolean }>`
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 28px;
  padding: 3px 4px;
  border: 1px solid transparent;
  border-radius: 8px;
  cursor: ${({ $disabled }) => ($disabled ? 'default' : 'pointer')};

  ${({ $isEditing }) =>
    $isEditing &&
    css`
      background-color: var(--color-black-clear-4-v2);
      border-color: var(--color-black-clear-6-v2);
    `}

  &:hover {
    background-color: ${({ $disabled }) =>
      $disabled ? 'transparent' : 'var(--color-black-clear-4-v2)'};
  }
`;

const RadioWrapper = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  cursor: inherit;
`;

const TextWrapper = styled.div`
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 0;
  gap: 8px;
  height: 100%;

  .edit-icon {
    visibility: hidden;
    pointer-events: none;
  }

  &:hover .edit-icon:not(.edit-icon-disabled) {
    visibility: visible;
    pointer-events: auto;
  }
`;

const Text = styled.span`
  flex: 1;
  font-size: 14px;
  line-height: 20px;
  color: var(--color-black-clear-65-v2);
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 200px;
  overflow-y: auto;
`;

const InputWrapper = styled.div`
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
`;

const SelectionIcon: React.FC<{
  checked: boolean;
  disabled: boolean;
  type: 'checkbox' | 'radio';
}> = ({ checked, disabled, type }) => {
  const className = checked ? 'text-black-clear-100-v2' : 'text-black-clear-25-v2';
  const iconClassName = `${className} ${disabled ? 'opacity-45' : ''}`;

  if (type === 'checkbox') {
    return checked ? (
      <SelectedOkIcon size={16} className={iconClassName} />
    ) : (
      <NotSelectedIcon size={16} className={iconClassName} />
    );
  }

  return checked ? (
    <RadioCheckedIcon size={16} className={iconClassName} />
  ) : (
    <RadioUncheckedIcon size={16} className={iconClassName} />
  );
};
