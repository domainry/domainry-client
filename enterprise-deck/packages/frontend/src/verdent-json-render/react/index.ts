export {
  StateProvider,
  useStateBinding,
  useStateStore,
  useStateValue,
  type StateContextValue,
  type StateProviderProps,
} from './contexts/state';

export {
  VisibilityProvider,
  useIsVisible,
  useVisibility,
  type VisibilityContextValue,
  type VisibilityProviderProps,
} from './contexts/visibility';

export {
  ActionProvider,
  ConfirmDialog,
  useAction,
  useActions,
  type ActionContextValue,
  type ActionProviderProps,
  type ConfirmDialogProps,
  type PendingConfirmation,
} from './contexts/actions';

export {
  ValidationProvider,
  useFieldValidation,
  useOptionalValidation,
  useValidation,
  type FieldValidationState,
  type ValidationContextValue,
  type ValidationProviderProps,
} from './contexts/validation';

export {
  RepeatScopeProvider,
  useRepeatScope,
  type RepeatScopeValue,
} from './contexts/repeat-scope';

export type { Spec, StateStore } from '../core';
export { createStateStore } from '../core';

export type {
  ActionFn,
  BaseComponentProps,
  ComponentContext,
  ComponentFn,
  EventHandle,
  SetState,
  StateModel,
} from './catalog-types';

export {
  JSONUIProvider,
  Renderer,
  useSlotChildren,
  type ComponentRegistry,
  type ComponentRenderProps,
  type ComponentRenderer,
  type JSONUIProviderProps,
  type RendererProps,
} from './renderer';

export {
  buildSpecFromParts,
  flatToTree,
  getTextFromParts,
  useBoundProp,
  useChatUI,
  useJsonRenderMessage,
  useUIStream,
  type ChatMessage,
  type DataPart,
  type TokenUsage,
  type UseChatUIOptions,
  type UseChatUIReturn,
  type UseUIStreamOptions,
  type UseUIStreamReturn,
} from './hooks';
