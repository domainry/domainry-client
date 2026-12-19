/** ClarificationController - MobX state management for clarification tool */
import { t } from '@lingui/core/macro';
import type {
  ClarificationToolQuestion,
  ClarifyAnswer,
  ClarifyInput,
  ClarifyResult,
} from '@verdent/shared';
import { makeAutoObservable, runInAction } from 'mobx';

import { appViewModel } from '@/components/AppViewModel';
import type { ProjectModel } from '@/models/ProjectModel';
import type { SessionModel } from '@/models/SessionModel';
import type { WorkspaceModel } from '@/models/WorkspaceModel';
import { ipcService } from '@/services/IPCService';
import type { ToolPropsForName } from '../../hooks/helpers';
import { deleteSessionAutomations } from '../../../../hooks/useCheckpointRestore';
import { logClarificationClick, type ClarificationLogContext } from './logClarification';

/** Partial version for streaming compatibility - question_type may not exist yet */
export type PartialClarificationToolQuestion = Partial<ClarificationToolQuestion>;

type SelectionState = Record<number, Set<number>>;
type ClarificationDraftState = {
  selections: SelectionState;
  editValues: Record<string, string>;
  additionalInfo: string;
  isAddingInfo: boolean;
  customOptions: Record<number, string>;
};

export class ClarificationController {
  // Observable state
  isExpanded = true;
  selections: SelectionState = {};
  isSubmitting = false;
  editValues: Record<string, string> = {};
  additionalInfo = '';
  isAddingInfo = false;
  customOptions: Record<number, string> = {};
  addingCustomForQuestion: number | null = null;
  showRestoreCard = false;

  // Dependencies
  private tool: ToolPropsForName<'clarification_tool'>['tool'];
  private session: SessionModel | null;
  private controlCheckpoint: { checkpointId: string; messageId: number } | undefined;
  private project: ProjectModel | undefined;
  private workspace: WorkspaceModel | undefined;
  private managerMode: boolean;

  constructor(
    tool: ToolPropsForName<'clarification_tool'>['tool'],
    session: SessionModel | null,
    controlCheckpoint: { checkpointId: string; messageId: number } | undefined,
    project?: ProjectModel,
    workspace?: WorkspaceModel,
    managerMode = false,
  ) {
    this.tool = tool;
    this.session = session;
    this.controlCheckpoint = controlCheckpoint;
    this.project = project;
    this.workspace = workspace;
    this.managerMode = managerMode;
    makeAutoObservable(this, {}, { autoBind: true });
  }

  // Update dependencies when they change
  updateDependencies(
    tool: ToolPropsForName<'clarification_tool'>['tool'],
    session: SessionModel | null,
    controlCheckpoint: { checkpointId: string; messageId: number } | undefined,
    project?: ProjectModel,
    workspace?: WorkspaceModel,
    managerMode = false,
  ) {
    this.tool = tool;
    this.session = session;
    this.controlCheckpoint = controlCheckpoint;
    this.project = project;
    this.workspace = workspace;
    this.managerMode = managerMode;
  }

  private getLogContext(): ClarificationLogContext {
    return {
      session: this.session,
      project: this.project,
      workspace: this.workspace,
    };
  }

  private getAnswerNum(): number {
    let count = 0;
    for (const selected of Object.values(this.selections)) {
      count += selected.size;
    }
    if (this.additionalInfo.trim()) {
      count += 1;
    }
    return count;
  }

  // Computed values
  get questions(): PartialClarificationToolQuestion[] {
    const inputQuestions = this.tool.toolInput?.questions;
    if (inputQuestions && Array.isArray(inputQuestions)) {
      return (inputQuestions as PartialClarificationToolQuestion[]).map(q => {
        if (!q.options || !Array.isArray(q.options)) return q;
        const normalized = q.options.map(opt =>
          typeof opt === 'string' ? opt : JSON.stringify(opt),
        );
        return { ...q, options: normalized };
      });
    }
    return [];
  }

  get isStreaming(): boolean {
    return this.tool.toolStatus === 'streaming';
  }

  /** Check if any question has complete data (with question_type) */
  get hasCompleteQuestions(): boolean {
    return this.questions.some(q => q.question && q.question_type);
  }

  /** Show the body as soon as the first question text arrives. */
  get hasVisibleQuestions(): boolean {
    return this.questions.some(q => Boolean(q.question));
  }

  get isPending(): boolean {
    return this.tool.userPendingStatus === 'pending';
  }

  get isResponded(): boolean {
    return this.tool.userPendingStatus === 'done' || this.tool.userPendingStatus === 'skip';
  }

  get isInteractive(): boolean {
    return this.isPending && !this.isSubmitting;
  }

  get responseData(): ClarifyInput | null {
    if (!this.isResponded || !this.tool.userResponse) return null;
    return this.tool.userResponse as ClarifyInput;
  }

  get hasControlCheckpoint(): boolean {
    return !!this.controlCheckpoint;
  }

  // Methods
  getQuestionResponse(questionIndex: number): ClarifyResult | null {
    if (!this.responseData) return null;
    return this.responseData.result[questionIndex] ?? null;
  }

  getCustomAnswers(questionIndex: number): string[] {
    if (!this.responseData) return [];
    const questionResult = this.responseData.result[questionIndex];
    if (!questionResult) return [];
    return questionResult.answerList
      .filter((a): a is Extract<ClarifyAnswer, { type: 'custom' }> => a.type === 'custom')
      .map(a => {
        if (!a.content || !Array.isArray(a.content)) return '';
        return a.content
          .flatMap(block => {
            if (!block.content || !Array.isArray(block.content)) return [];
            return block.content.map(c => (c.type === 'text' ? c.text : ''));
          })
          .join('');
      })
      .filter(text => text.length > 0);
  }

  isOptionSelectedInResponse(questionIndex: number, optionIndex: number): boolean {
    const response = this.getQuestionResponse(questionIndex);
    if (!response) return false;
    return response.answerList.some(a => a.type === 'select' && a.index === optionIndex);
  }

  /** Get the text value for a selected option from the response */
  getOptionTextFromResponse(questionIndex: number, optionIndex: number): string | null {
    const response = this.getQuestionResponse(questionIndex);
    if (!response) return null;
    const answer = response.answerList.find(a => a.type === 'select' && a.index === optionIndex);
    if (!answer || answer.type !== 'select') return null;
    return answer.text;
  }

  getAdditionalInfoFromResponse(): string | null {
    if (!this.responseData) return null;
    const additionalResult = this.responseData.result.find(r => r.custom);
    if (!additionalResult) return null;
    const customAnswer = additionalResult.answerList.find(a => a.type === 'custom');
    if (!customAnswer || customAnswer.type !== 'custom') return null;
    if (!customAnswer.content || !Array.isArray(customAnswer.content)) return null;
    return customAnswer.content
      .flatMap(block => {
        if (!block.content || !Array.isArray(block.content)) return [];
        return block.content.map(c => (c.type === 'text' ? c.text : ''));
      })
      .join('');
  }

  private getCustomAnswerText(answer: Extract<ClarifyAnswer, { type: 'custom' }>): string {
    if (!answer.content || !Array.isArray(answer.content)) return '';
    return answer.content
      .flatMap(block => {
        if (!block.content || !Array.isArray(block.content)) return [];
        return block.content.map(c => (c.type === 'text' ? c.text : ''));
      })
      .join('');
  }

  private buildDraftStateFromResponse(response: ClarifyInput): ClarificationDraftState {
    const selections: SelectionState = {};
    const editValues: Record<string, string> = {};
    const customOptions: Record<number, string> = {};
    let additionalInfo = '';

    const questionIndexByText = new Map<string, number>();
    this.questions.forEach((question, index) => {
      if (question.question) {
        questionIndexByText.set(question.question, index);
      }
    });

    response.result.forEach(result => {
      const customTexts = result.answerList
        .filter((a): a is Extract<ClarifyAnswer, { type: 'custom' }> => a.type === 'custom')
        .map(a => this.getCustomAnswerText(a).trim())
        .filter(text => text.length > 0);

      if (result.custom) {
        if (customTexts.length > 0) {
          additionalInfo = customTexts.join('\n');
        }
        return;
      }

      const questionIndex = questionIndexByText.get(result.question);
      if (questionIndex === undefined) return;

      const selected = new Set<number>();
      result.answerList.forEach(answer => {
        if (answer.type === 'select') {
          selected.add(answer.index);
          const editKey = `${questionIndex}-${answer.index}`;
          editValues[editKey] = answer.text;
        }
      });

      if (customTexts.length > 0) {
        customOptions[questionIndex] = customTexts.join('\n');
        const optionsLength = this.questions[questionIndex]?.options?.length ?? 0;
        selected.add(optionsLength);
      }

      if (selected.size > 0) {
        selections[questionIndex] = selected;
      }
    });

    return {
      selections,
      editValues,
      customOptions,
      additionalInfo,
      isAddingInfo: additionalInfo.trim().length > 0,
    };
  }

  private applyDraftState(state: ClarificationDraftState) {
    runInAction(() => {
      this.selections = state.selections;
      this.editValues = state.editValues;
      this.customOptions = state.customOptions;
      this.additionalInfo = state.additionalInfo;
      this.isAddingInfo = state.isAddingInfo;
      this.addingCustomForQuestion = null;
    });
  }

  isOptionSelected(questionIndex: number, optionIndex: number): boolean {
    return this.selections[questionIndex]?.has(optionIndex) ?? false;
  }

  hasAnswer(questionIndex: number): boolean {
    if (this.isResponded) {
      const questionResponse = this.getQuestionResponse(questionIndex);
      const customAnswers = this.getCustomAnswers(questionIndex);
      return (questionResponse?.answerList.length ?? 0) > 0 || customAnswers.length > 0;
    }
    return (this.selections[questionIndex]?.size ?? 0) > 0;
  }

  // Actions
  setIsExpanded(value: boolean) {
    this.isExpanded = value;
  }

  setExpanded(expanded: boolean) {
    this.isExpanded = expanded;
  }

  toggleExpanded() {
    this.isExpanded = !this.isExpanded;
  }

  handleOptionClick(
    questionIndex: number,
    optionIndex: number,
    multiSelect: boolean,
    checked?: boolean,
  ) {
    if (!this.isInteractive) return;

    logClarificationClick(this.getLogContext(), 'clarification_panel_modify');

    const current = this.selections[questionIndex] ?? new Set<number>();
    const updated = new Set(current);

    // Determine the target checked state
    const targetChecked = checked ?? !updated.has(optionIndex);

    if (multiSelect) {
      if (targetChecked) {
        updated.add(optionIndex);
      } else {
        updated.delete(optionIndex);
      }
    } else {
      updated.clear();
      if (targetChecked) {
        updated.add(optionIndex);
      }
    }

    this.selections = { ...this.selections, [questionIndex]: updated };
  }

  setEditValue(key: string, value: string) {
    this.editValues = { ...this.editValues, [key]: value };
  }

  getEditValue(questionIndex: number, optionIndex: number, defaultValue: string): string {
    const editKey = `${questionIndex}-${optionIndex}`;
    return this.editValues[editKey] ?? defaultValue;
  }

  setAdditionalInfo(value: string) {
    this.additionalInfo = value;
  }

  setIsAddingInfo(value: boolean) {
    this.isAddingInfo = value;
  }

  handleAddInfo() {
    logClarificationClick(this.getLogContext(), 'clarification_panel_add_info');
    this.isAddingInfo = true;
  }

  handleInfoBlur() {
    if (!this.additionalInfo.trim()) {
      this.isAddingInfo = false;
    }
  }

  setCustomOption(questionIndex: number, value: string) {
    this.customOptions = { ...this.customOptions, [questionIndex]: value };
  }

  setFormInput(questionIndex: number, value: string) {
    const customIndex = this.getCustomOptionIndex(questionIndex);
    const current = this.selections[questionIndex] ?? new Set<number>();

    if (value.trim()) {
      this.customOptions = { ...this.customOptions, [questionIndex]: value };
      if (!current.has(customIndex)) {
        const updated = new Set(current);
        updated.add(customIndex);
        this.selections = { ...this.selections, [questionIndex]: updated };
      }
    } else {
      const next = { ...this.customOptions };
      delete next[questionIndex];
      this.customOptions = next;
      if (current.has(customIndex)) {
        const updated = new Set(current);
        updated.delete(customIndex);
        this.selections = { ...this.selections, [questionIndex]: updated };
      }
    }
  }

  handleAddCustomOption(questionIndex: number) {
    logClarificationClick(this.getLogContext(), 'clarification_panel_add_more');
    this.addingCustomForQuestion = questionIndex;
  }

  getCustomOptionIndex(questionIndex: number): number {
    return this.questions[questionIndex]?.options?.length ?? 0;
  }

  handleCustomOptionBlur(questionIndex: number) {
    const value = this.customOptions[questionIndex]?.trim();
    const customIndex = this.getCustomOptionIndex(questionIndex);
    if (!value) {
      this.addingCustomForQuestion = null;
      const next = { ...this.customOptions };
      delete next[questionIndex];
      this.customOptions = next;
      const current = this.selections[questionIndex];
      if (current?.has(customIndex)) {
        const updated = new Set(current);
        updated.delete(customIndex);
        this.selections = { ...this.selections, [questionIndex]: updated };
      }
    } else {
      const current = this.selections[questionIndex] ?? new Set<number>();
      if (!current.has(customIndex)) {
        const updated = new Set(current);
        updated.add(customIndex);
        this.selections = { ...this.selections, [questionIndex]: updated };
      }
      this.addingCustomForQuestion = null;
    }
  }

  async handleSkip() {
    if (!this.session || this.isSubmitting) return;

    logClarificationClick(this.getLogContext(), 'clarification_skip', {
      questionNum: this.questions.length,
      answerNum: 0,
    });

    this.isSubmitting = true;
    try {
      await this.session.sendControlMessage('skip_clarify', this.tool.id, undefined);
    } catch (error) {
      console.error('Failed to send skip_clarify:', error);
    } finally {
      runInAction(() => {
        this.isSubmitting = false;
      });
    }
  }

  async handleSubmit() {
    if (!this.session || this.isSubmitting) return;

    logClarificationClick(this.getLogContext(), 'clarification_submit', {
      questionNum: this.questions.length,
      answerNum: this.getAnswerNum(),
    });

    this.isSubmitting = true;
    try {
      const result: ClarifyResult[] = [];
      this.questions.forEach((q, qIndex) => {
        if (!q.question || !q.question_type) {
          return;
        }

        const selectedIndices = Array.from(this.selections[qIndex] ?? []).sort((a, b) => a - b);
        const optionsLength = q.options?.length ?? 0;
        const customOption = this.customOptions[qIndex]?.trim();
        const answerList: ClarifyAnswer[] = [];

        selectedIndices.forEach(optIndex => {
          if (optIndex < optionsLength) {
            const editKey = `${qIndex}-${optIndex}`;
            const text = this.editValues[editKey] ?? q.options?.[optIndex] ?? '';
            answerList.push({
              type: 'select',
              index: optIndex,
              text,
            });
          } else if (customOption) {
            answerList.push({
              type: 'custom',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: customOption }],
                },
              ],
            });
          }
        });

        result.push({
          question: q.question,
          answerList,
        });
      });

      // Add additional info as separate ClarifyResult with its own question
      if (this.additionalInfo.trim()) {
        result.push({
          question: 'Additional Information',
          answerList: [
            {
              type: 'custom',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: this.additionalInfo.trim() }],
                },
              ],
            },
          ],
          custom: true,
        });
      }

      const clarifyInput: ClarifyInput = { result };
      await this.session.sendControlMessage('submit_clarify', this.tool.id, clarifyInput);
    } catch (error) {
      console.error('Failed to send submit_clarify:', error);
    } finally {
      runInAction(() => {
        this.isSubmitting = false;
      });
    }
  }

  setShowRestoreCard(value: boolean) {
    this.showRestoreCard = value;
  }

  handleRollback() {
    if (!this.controlCheckpoint || !this.session) return;
    logClarificationClick(this.getLogContext(), 'clarification_resubmit');
    this.showRestoreCard = true;
  }

  async confirmRollback() {
    if (!this.controlCheckpoint || !this.session) return;
    const session = this.session;
    const checkpoint = this.controlCheckpoint;
    const checkpointId = checkpoint.checkpointId;
    const messageId = checkpoint.messageId;

    logClarificationClick(this.getLogContext(), 'clarification_resubmit_click');
    const submittedResponse = this.responseData;
    try {
      if (this.managerMode) {
        const rollbackTurn = session.chatTurns.find(t => t.userMessageId === messageId);
        await deleteSessionAutomations(session.id, rollbackTurn?.userMessageTimestamp);
      }
      await session.reloadHistoryFromBaseline(async () => {
        const checkpoints = this.project?.transport.checkpoints ?? ipcService.checkpoints;
        await checkpoints.restoreCheckpoint(session.id, checkpointId, messageId, {
          skipWorkspaceRestore: this.managerMode,
        });
      });
      if (submittedResponse) {
        const draftState = this.buildDraftStateFromResponse(submittedResponse);
        this.applyDraftState(draftState);
      }
      this.isExpanded = true;
    } catch (error) {
      appViewModel.showErrorToast(t`Failed to rollback checkpoint`, error);
    } finally {
      runInAction(() => {
        this.showRestoreCard = false;
      });
    }
  }

  cancelRollback() {
    logClarificationClick(this.getLogContext(), 'clarification_resubmit_cancel');
    this.showRestoreCard = false;
  }

  // Called when isResponded changes to auto-collapse
  handleRespondedChange() {
    if (this.isResponded) {
      this.isExpanded = false;
    }
  }
}
