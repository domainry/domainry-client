import { t } from "@lingui/core/macro";
import { useLingui } from "@lingui/react";
import { Trans } from "@lingui/react/macro";
import {
	ArrowRightIcon,
	BalanceIcon,
	CheckIcon,
	EditPlanWindowIcon,
	SetUpFloatIcon,
	WarnFillingIcon,
} from "@verdent/design/icons";
import {
	Checkbox,
	cn,
	Modal,
	OverlayScroll,
	PopoverContent,
	Switch,
	Tooltip,
} from "@verdent/design/v2";
import type { AgentModel, AgentModelIcon } from "@verdent/main/types";
import type { AutoRoutingMode, CustomPreset } from "@verdent/shared";
import { observer } from "mobx-react-lite";
import type { OverlayScrollbarsComponentRef } from "overlayscrollbars-react";
import { type Ref, useCallback } from "react";
import { appController } from "@/models/AppController";
import { getByokProviderLabel } from "@/utils/byokProviderLabel";
import { getModelIcon, getModelIconByModelId } from "@/utils/modelIconMapping";
import {
	formatMultiplier,
	getPresetCostDisplay,
} from "@/utils/modelPresetUtils";
import { getTranslatedModelField } from "@/utils/modelTranslations";
import { getCliModelProviderLabel } from "./cliModelPresentation";
import { formatCliBadge } from "./modelDisplayName";
import {
	MAX_MULTI_MODEL_COUNT,
	type PresetOption,
	type SingleModelOption,
} from "./useModelSelector";

export interface PresetTooltipContentProps {
	preset: PresetOption;
	allModels: AgentModel[];
}

const ModelRow = ({
	modelKey,
	allModels,
}: {
	modelKey: string;
	allModels: AgentModel[];
}) => {
	const matchedModels = allModels.filter((m) => m.key === modelKey);
	const model =
		matchedModels.find((m) => m.isCustom !== true && m.isEcoModel !== true) ??
		matchedModels.find((m) => m.isEcoModel !== true) ??
		matchedModels[0];
	const Icon = model?.isCustom
		? getModelIconByModelId(model.key, model.icon)
		: getModelIcon(model?.icon || "default");
	const providerLabel = model?.isCustom
		? (getByokProviderLabel(model.providerType) ?? t`Custom`)
		: undefined;
	return (
		<div className="flex items-center gap-1 h-[18px] min-w-0">
			<Icon className="w-3.5 h-3.5 shrink-0" />
			<span className="text-[12px] text-black-clear-85-v2 leading-[18px] flex-1 min-w-0 truncate">
				{model?.label || modelKey}
			</span>
			{providerLabel && (
				<span className="inline-flex h-[15px] shrink-0 items-center justify-center rounded-[2px] bg-black-clear-4-v2 px-[4px] text-[10px] font-medium leading-[15px] text-black-clear-35-v2 whitespace-nowrap">
					{providerLabel}
				</span>
			)}
			{model?.contextWindow && (
				<span className="text-[11px] text-black-clear-45-v2 leading-4 shrink-0">
					{model.contextWindow}
				</span>
			)}
		</div>
	);
};

export const PresetTooltipContent = ({
	preset,
	allModels,
}: PresetTooltipContentProps) => {
	useLingui();

	const displayDescription = preset.description;
	const displayCost =
		preset.costMultiplier !== undefined
			? formatMultiplier(preset.costMultiplier)
			: getPresetCostDisplay(preset, allModels);

	const planModelKeys = preset.planModelKey.split(",").filter(Boolean);

	return (
		<div className="flex flex-col gap-2 p-1.5 max-w-[240px]">
			<div className="flex flex-col gap-0.5">
				{displayDescription && (
					<div className="text-[11px] text-black-clear-65-v2 leading-4">
						{displayDescription}
					</div>
				)}
				{!preset.isAvailable && (
					<div className="text-[11px] text-[#f79e42] leading-4">
						<Trans>Unavailable models: </Trans>
						{preset.unavailableModelKeys.join(", ")}
					</div>
				)}
				{displayCost && (
					<div className="text-[11px] text-[#f79e42] leading-4">{`${displayCost} ${t`credit usage`}`}</div>
				)}
			</div>
			<div className="flex flex-col gap-1">
				<div className="flex items-start gap-1">
					<span className="text-[11px] text-black-clear-45-v2 leading-4 w-[44px] shrink-0 truncate">
						Model:
					</span>
					<div className="flex-1 min-w-0">
						<ModelRow modelKey={preset.agentModelKey} allModels={allModels} />
					</div>
				</div>

				<div className="flex items-start gap-1">
					<span className="text-[11px] text-black-clear-45-v2 leading-4 w-[44px] shrink-0 truncate">
						<Trans>Plan</Trans>:
					</span>
					<div className="flex flex-col gap-1 flex-1 min-w-0">
						{planModelKeys.map((key) => (
							<ModelRow key={key} modelKey={key} allModels={allModels} />
						))}
					</div>
				</div>
			</div>
		</div>
	);
};

export interface ModelTooltipContentProps {
	model: {
		/** modelKey (SingleModelOption) or key (AgentModel) — used for i18n lookup */
		modelKey?: string;
		key?: string;
		label?: string;
		icon: AgentModelIcon;
		isCustom?: boolean;
		providerLabel?: string;
		tagline?: string;
		builtinTagline?: string;
		creditsDescription?: string;
		costMultiplier?: number;
		isEcoModel?: boolean;
		isLimitFree?: boolean;
		cliAgentDisplayName?: string;
		teamApiKeySource?: {
			teamId: string;
			teamName: string;
			configName?: string;
		};
	};
}

const getCustomModelSourceLabel = (icon: SingleModelOption["icon"]) => {
	switch (icon) {
		case "openrouter":
			return t`From OpenRouter API configuration`;
		case "anthropic":
			return t`From Anthropic API configuration`;
		case "openai":
			return t`From OpenAI API configuration`;
		default:
			return t`From your API configuration`;
	}
};

const getByokBadgeLabel = (model: SingleModelOption) => {
	return model.providerLabel || t`Custom`;
};

export const ModelTooltipContent = ({ model }: ModelTooltipContentProps) => {
	useLingui();
	const resolvedKey = model.modelKey ?? model.key ?? "";
	const taglineSource = model.isEcoModel ? model.builtinTagline : model.tagline;
	const tagline = getTranslatedModelField(
		resolvedKey,
		"tagline",
		taglineSource,
	);
	const creditsDescription = getTranslatedModelField(
		resolvedKey,
		"creditsDescription",
		model.creditsDescription,
	);
	const isCliAgentModel = !!model.cliAgentDisplayName;
	const costDisplay = model.costMultiplier
		? formatMultiplier(model.costMultiplier)
		: undefined;
	const providerName = isCliAgentModel
		? getCliModelProviderLabel(model)
		: model.providerLabel;

	return (
		<div className="flex flex-col gap-1 p-1 max-w-[240px]">
			{isCliAgentModel && (
				<div className="flex items-center gap-1">
					<span className="text-[11px] text-black-clear-45-v2 leading-4">
						CLI:
					</span>
					<span className="text-[11px] text-black-clear-65-v2 leading-4">
						{model.cliAgentDisplayName}
					</span>
				</div>
			)}
			{isCliAgentModel && model.label && (
				<div className="flex items-center gap-1">
					<span className="text-[11px] text-black-clear-45-v2 leading-4">
						Model:
					</span>
					<span className="text-[11px] text-black-clear-65-v2 leading-4 break-all">
						{model.label}
					</span>
				</div>
			)}
			{isCliAgentModel && providerName && (
				<div className="flex items-center gap-1">
					<span className="text-[11px] text-black-clear-45-v2 leading-4">
						Provider:
					</span>
					<span className="text-[11px] text-black-clear-65-v2 leading-4">
						{providerName}
					</span>
				</div>
			)}
			{model.teamApiKeySource && (
				<div className="text-[11px] text-black-clear-45-v2 leading-4">
					{t`From your ${model.teamApiKeySource.teamName} API configuration`}
				</div>
			)}
			{model.isCustom && !providerName && (
				<div className="text-[11px] text-black-clear-45-v2 leading-4">
					{getCustomModelSourceLabel(model.icon)}
				</div>
			)}
			{!isCliAgentModel && tagline && (
				<div className="text-[11px] text-black-clear-45-v2 leading-4">
					{tagline}
				</div>
			)}
			{!isCliAgentModel && !model.isEcoModel && costDisplay && (
				<div className="text-[11px] text-[#f79e42] leading-4">{t`${costDisplay} credit usage`}</div>
			)}
			{!isCliAgentModel && model.isEcoModel && (
				<div className="text-[11px] text-[#f79e42] leading-4">{t`Doesn’t use credits`}</div>
			)}
			{!isCliAgentModel && !model.isEcoModel && creditsDescription && (
				<div className="text-[11px] text-[#f79e42] leading-4">
					{creditsDescription}
				</div>
			)}
		</div>
	);
};

export interface ModelSelectorDropdownProps {
	presetOptions: PresetOption[];
	singleModelOptions: SingleModelOption[];
	modelsByVendor: Record<string, SingleModelOption[]>;
	currentSelection: { type: "preset" | "single"; id: string };
	selectedIndex: number;
	setSelectedIndex: (index: number) => void;
	handlePresetSelect: (option: PresetOption) => void;
	handleSingleModelSelect: (option: SingleModelOption) => void;
	mouseLockRef: React.MutableRefObject<boolean>;
	itemRefs: React.MutableRefObject<(HTMLElement | null)[]>;
	containerRef: Ref<OverlayScrollbarsComponentRef<"div">>;
	setIsOpen: (open: boolean) => void;
	headerContent?: React.ReactNode;
	allModels: AgentModel[];
	multiModel?: boolean;
	onMultiModelChange?: (value: boolean) => void;
	selectedMultiModels?: string[];
	onToggleMultiModel?: (modelKey: string) => void;
	showMultiModelToggle?: boolean;
	/**
	 * 'popover'（默认）: 渲染 HeroUI `PopoverContent`，依赖外层 `<Popover>` 上下文，
	 *   并使用桌面端固定 246px 宽度。
	 * 'plain': 渲染普通 `<div>`，宽度跟随父容器（用于 BottomSheet 等非 popover 宿主）。
	 */
	containerVariant?: "popover" | "plain";
}

interface PresetRowProps {
	preset: PresetOption;
	currentIndex: number;
	isSelected: boolean;
	isHighlighted: boolean;
	allModels: AgentModel[];
	itemRefs: React.MutableRefObject<(HTMLElement | null)[]>;
	mouseLockRef: React.MutableRefObject<boolean>;
	setSelectedIndex: (index: number) => void;
	handlePresetSelect: (option: PresetOption) => void;
	onEditPreset: (preset: CustomPreset) => void;
}

const PresetRow = observer(function PresetRow({
	preset,
	currentIndex,
	isSelected,
	isHighlighted,
	allModels,
	itemRefs,
	mouseLockRef,
	setSelectedIndex,
	handlePresetSelect,
	onEditPreset,
}: PresetRowProps) {
	const isCustomPreset = !preset.isSystem;
	const PresetIcon = BalanceIcon;

	const isDisabled = !preset.isAvailable;
	const isRestricted = false;
	const canEdit = isCustomPreset && !isDisabled;

	return (
		<Tooltip
			content={
				(
					<PresetTooltipContent preset={preset} allModels={allModels} />
				)
			}
			placement="right"
			delay={200}
			closeDelay={0}
			isDismissable={false}
			className="border border-black-clear-6-v2 shadow-md rounded-md"
		>
			<button
				ref={(el) => {
					itemRefs.current[currentIndex] = el;
				}}
				type="button"
				disabled={isDisabled}
				aria-disabled={isRestricted || isDisabled}
				aria-label={`Select preset: ${preset.name}`}
				className={cn(
					"group flex items-center justify-between w-full h-[30px] px-[6px] py-[3px] rounded-[8px] text-left transition-colors shrink-0",
					isDisabled
						? "opacity-50 cursor-not-allowed text-black-clear-35-v2"
						: isHighlighted
							? "bg-black-clear-4-v2"
							: "hover:bg-black-clear-4-v2",
					isRestricted && "opacity-40 cursor-not-allowed",
				)}
				onClick={() => {
					if (isDisabled) {
						return;
					}
					handlePresetSelect(preset);
				}}
				onMouseEnter={() => {
					if (!mouseLockRef.current) {
						setSelectedIndex(currentIndex);
					}
				}}
				onMouseMove={() => {
					mouseLockRef.current = false;
				}}
			>
				<div className="flex items-center gap-[4px] min-w-0 flex-1">
					<div className="flex items-center gap-[4px] w-[120px]">
						<div className="w-3.5 h-3.5 flex items-center justify-center flex-shrink-0">
							<PresetIcon
								className={cn(
									"w-3.5 h-3.5",
									isDisabled
										? "text-black-clear-35-v2"
										: isCustomPreset
											? "text-primary"
											: "text-black-clear-100-v2",
								)}
							/>
						</div>
						<span
							className={cn(
								"text-xs truncate pr-1",
								isDisabled
									? "text-black-clear-35-v2"
									: "text-black-clear-100-v2",
							)}
						>
							{preset.name}
						</span>
						{isCustomPreset && (
							<span
								className={cn(
									"text-xs",
									isDisabled
										? "text-black-clear-25-v2"
										: "text-black-clear-45-v2",
								)}
							>
								<Trans>User</Trans>
							</span>
						)}
					</div>
				</div>
				<div className="flex items-center justify-end gap-[4px] flex-shrink-0">
					{canEdit && (
						<button
							type="button"
							aria-label={`Edit preset: ${preset.name}`}
							className="hidden group-hover:flex w-3.5 h-3.5 items-center justify-center cursor-pointer"
							onClick={(e) => {
								e.stopPropagation();
								onEditPreset({
									id: preset.id,
									name: preset.name,
									type: "custom",
									agentModel: preset.agentModelKey,
									planModel: preset.planModelKey,
								});
							}}
						>
							<EditPlanWindowIcon className="w-3.5 h-3.5 text-black-clear-100-v2" />
						</button>
					)}
					{isSelected && (
						<div className="w-3.5 h-3.5 flex items-center justify-center">
							<CheckIcon className="w-3.5 h-3.5 text-black-clear-100-v2" />
						</div>
					)}
				</div>
			</button>
		</Tooltip>
	);
});

export function ModelSelectorDropdown({
	presetOptions,
	singleModelOptions,
	currentSelection,
	selectedIndex,
	setSelectedIndex,
	handlePresetSelect,
	handleSingleModelSelect,
	mouseLockRef,
	itemRefs,
	containerRef,
	setIsOpen,
	headerContent,
	allModels,
	multiModel,
	onMultiModelChange,
	selectedMultiModels = [],
	onToggleMultiModel,
	showMultiModelToggle = false,





	containerVariant = "popover",
}: ModelSelectorDropdownProps) {
	let itemIndex = 0;

	const showMultipleModelsToggle = false;
	const showTopSectionDivider = showMultipleModelsToggle;
	const shouldShowPresets = false;
	const shouldShowModels = true;

	const openApiErrorDialog = useCallback(() => {
		Modal.confirm({
			icon: <WarnFillingIcon className="w-6 h-6 text-[#F79E42]" />,
			title: t`The current model configuration is unavailable`,
			description: t`Check the Provider, Base URL, API key, and model name, then try again.`,
			confirmText: t`Configure models`,
			cancelText: t`Cancel`,
			className: "max-w-[320px]",
			onConfirm: () => {
				appController.openSettings({
					target: "models",
						modelsTab: "api-keys",
				});
			},
			classNames: {
				wrapper: "z-[100001]",
				backdrop: "z-[100001] bg-black/20 backdrop-blur-sm",
			},
		});
	}, []);

	const isPlain = containerVariant === "plain";
	// Popover variant 保留桌面固定 246px 宽 + 380px 高度上限；plain variant
	// 跟随宿主容器（BottomSheet 已自带 max-height + 内部滚动），不再 hardcode 尺寸。
	// Mobile spacing per Figma 3589:10097 / 3589:10002:
	//   - row height 32px (vs desktop 24px)
	//   - label text 14/22 (vs desktop 12/18)
	//   - icon stays 14px
	// Achieved via arbitrary descendant utilities so we don't have to thread
	// a density flag through every nested row component.
	const ContainerTag: React.ElementType = isPlain ? "div" : PopoverContent;
	const plainDensityClass = isPlain
		? '[&_button[aria-label^="Select"]]:!h-[32px] [&_button[aria-label^="Select"]_span:first-of-type]:!text-[14px] [&_button[aria-label^="Select"]_span:first-of-type]:!leading-[22px] [&_button[aria-label^="Select"]:hover]:!bg-transparent'
		: "";
	const containerExtraProps = isPlain
		? {
				className: cn(
					"flex flex-col items-start gap-[2px] py-[6px] px-[20px]",
					plainDensityClass,
				),
			}
		: {
				className: "popover-dropdown p-[6px]",
				"aria-label": t`Model selection`,
				style: { maxHeight: 380 },
			};
	const scrollClassName = isPlain
		? "flex flex-col w-full"
		: cn(
				"max-h-[380px] flex flex-col mx-[-6px] px-[6px]",
				"w-[246px]",
			);

	const renderSelectorBody = () => (
		<>
			<OverlayScroll
				ref={containerRef}
				mode="thin"
				options={{ overflow: { y: "scroll", x: "hidden" } }}
				className={scrollClassName}
			>
				{/* Presets Header */}
				<div>
					{showMultipleModelsToggle && (
						<div className="flex items-center justify-between px-[6px] h-[24px] shrink-0 cursor-pointer">
							<span className="text-[12px] text-black-clear-85-v2">
								<Trans>Multiple Models</Trans>
								<span className="text-[11px] text-black-clear-45-v2">
									{multiModel &&
										`(${selectedMultiModels.length}/${MAX_MULTI_MODEL_COUNT})`}
								</span>
							</span>
							<Switch
								size="xs"
								isSelected={multiModel}
								onValueChange={onMultiModelChange}
							/>
						</div>
					)}
					{showTopSectionDivider && (
						<div className="border-t-[0.5px] border-black-clear-6-v2 mx-[-6px] my-[8px]" />
					)}
					{shouldShowPresets && (
						<div
							className={cn(
								"flex items-center justify-between px-[6px] shrink-0",
								isPlain ? "py-[8px]" : "h-[24px]",
							)}
						>
							<span
								className={cn(
									"text-[11px] leading-[16px]",
									isPlain ? "text-black-clear-45-v2" : "text-black-clear-35-v2",
								)}
							>
								{headerContent ?? <Trans>Preset Models</Trans>}
							</span>
							{!isPlain && (
								<Tooltip content={t`Open model settings`} placement="top">
									<button
										type="button"
										aria-label={t`Open model settings`}
										className="flex items-center justify-center w-3.5 h-3.5 rounded hover:bg-black-clear-6-v2 text-black-clear-25-v2 hover:text-black-clear-45-v2 transition-colors"
										onClick={() => {
											appController.openSettings("models");
											setIsOpen(false);
										}}
									>
										<SetUpFloatIcon className="w-3.5 h-3.5" />
									</button>
								</Tooltip>
							)}
						</div>
					)}
				</div>

				{shouldShowPresets && (
					<>
						<div className="flex flex-col gap-[2px]">
							{presetOptions.map((preset) => {
								const currentIndex = itemIndex++;
								const isSelected =
									currentSelection.type === "preset" &&
									currentSelection.id === preset.id;
								const isHighlighted = currentIndex === selectedIndex;

								return (
									<PresetRow
										key={preset.id}
										preset={preset}
										currentIndex={currentIndex}
										isSelected={isSelected}
										isHighlighted={isHighlighted}
										allModels={allModels}
										itemRefs={itemRefs}
										mouseLockRef={mouseLockRef}
										setSelectedIndex={setSelectedIndex}
										handlePresetSelect={handlePresetSelect}
									onEditPreset={() => {}}
									/>
								);
							})}
						</div>

						{!isPlain && (
							<div className="border-t-[0.5px] border-black-clear-6-v2 w-full my-1 shrink-0" />
						)}
					</>
				)}

				{shouldShowModels && (
				<>
				<div
					className={cn(
						"px-[6px] flex items-center shrink-0",
						isPlain ? "py-[8px] border-t border-black-clear-6-v2" : "h-[24px]",
					)}
				>
					<span
						className={cn(
							"text-[11px] leading-[16px]",
							isPlain ? "text-black-clear-45-v2" : "text-black-clear-35-v2",
						)}
					>
						<Trans>All Models</Trans>
					</span>
				</div>

				<div
					className={cn("flex flex-col", isPlain ? "gap-[2px]" : "gap-[4px]")}
				>
					{singleModelOptions.map((model) => {
						const currentIndex = itemIndex++;
						const isSelected = multiModel
							? selectedMultiModels.includes(model.modelKey)
							: currentSelection.type === "single" &&
								currentSelection.id === model.modelKey;
						const isHighlighted = currentIndex === selectedIndex;
						const ModelIcon = model.isCustom
							? getModelIconByModelId(model.modelKey, model.icon)
							: getModelIcon(model.icon);
						const isMultiModelFull =
							multiModel &&
							selectedMultiModels.length >= MAX_MULTI_MODEL_COUNT &&
							!isSelected;
						const isDisabledInEcoMode = false;
						const isDisabled = isMultiModelFull || isDisabledInEcoMode;
						const isRestricted = false;
						const tooltipContent = isDisabledInEcoMode ? (
							<div className="max-w-[220px] p-1 text-[11px] leading-4 text-black-clear-65-v2">
								<Trans>
									Eco Mode only supports Eco models. Turn it off to use other built-in or
									custom models.
								</Trans>
							</div>
						) : (
							<ModelTooltipContent model={model} />
						);

						return (
							<Tooltip
								key={model.optionKey}
								content={tooltipContent}
								placement="right"
								delay={200}
								closeDelay={0}
								isDismissable={false}
								className="border border-black-clear-6-v2 shadow-md rounded-md"
							>
								<button
									ref={(el) => {
										itemRefs.current[currentIndex] = el;
									}}
									type="button"
									disabled={isDisabled}
									aria-disabled={isRestricted || isDisabled}
									aria-label={`Select model: ${model.label}`}
									className={cn(
										"flex items-center justify-between w-full h-[30px] px-[6px] py-[3px] rounded-[8px] text-left transition-colors shrink-0",
										isDisabled
											? "opacity-50 cursor-not-allowed"
											: isHighlighted
												? "bg-black-clear-4-v2"
												: "hover:bg-black-clear-4-v2",
										model.isCustom &&
											model.status === "invalid" &&
											"opacity-40",
										isRestricted && "opacity-40 cursor-not-allowed",
									)}
									onClick={() => {
										if (model.isCustom && model.status === "invalid") {
											setIsOpen(false);
											requestAnimationFrame(() => {
												openApiErrorDialog();
											});
											return;
										}
										if (isDisabledInEcoMode && !isSelected) {
											return;
										}
										if (multiModel) {
											onToggleMultiModel?.(model.modelKey);
										} else {
											handleSingleModelSelect(model);
										}
									}}
									onMouseEnter={() => {
										if (!mouseLockRef.current) {
											setSelectedIndex(currentIndex);
										}
									}}
									onMouseMove={() => {
										mouseLockRef.current = false;
									}}
									onMouseLeave={() => {
										setSelectedIndex(-1);
									}}
								>
									<div className="flex items-center gap-[4px] min-w-0 flex-1">
										<div className="w-3.5 h-3.5 flex items-center justify-center flex-shrink-0">
											<ModelIcon className="w-3.5 h-3.5 text-black-clear-100-v2" />
										</div>
										<span className="text-xs text-black-clear-100-v2 truncate pr-1">
											{model.label}
										</span>
										{model.beta && (
											<span className="inline-flex h-[15px] shrink-0 items-center justify-center rounded-[2px] bg-black-clear-4-v2 px-[4px] text-[10px] font-medium leading-[15px] text-black-clear-35-v2 whitespace-nowrap mr-1">
												<Trans>Beta</Trans>
											</span>
										)}
										{model.isEcoModel && (
											<span className="inline-flex h-[15px] shrink-0 items-center justify-center rounded-[2px] bg-black-clear-4-v2 px-[4px] text-[10px] font-medium leading-[15px] text-black-clear-35-v2 whitespace-nowrap">
												<Trans>Eco</Trans>
											</span>
										)}
										{model.isLimitFree && (
											<span className="inline-flex h-[15px] shrink-0 items-center justify-center rounded-[2px] bg-black-clear-4-v2 px-[4px] text-[10px] font-medium leading-[15px] text-black-clear-35-v2 whitespace-nowrap">
												<Trans>Free</Trans>
											</span>
										)}
										{model.isCustom && (
											<span className="inline-flex h-[15px] shrink-0 items-center justify-center rounded-[2px] bg-black-clear-4-v2 px-[4px] text-[10px] font-medium leading-[15px] text-black-clear-35-v2 whitespace-nowrap">
												{getByokBadgeLabel(model)}
											</span>
										)}
										{model.teamApiKeySource && (
											<span className="inline-flex h-[15px] shrink-0 items-center justify-center rounded-[2px] bg-black-clear-4-v2 px-[4px] text-[10px] font-medium leading-[15px] text-black-clear-35-v2 whitespace-nowrap">
												{model.teamApiKeySource.configName ??
													model.teamApiKeySource.teamName}
											</span>
										)}
										{!model.isCustom && model.cliAgentDisplayName && (
											<span className="inline-flex h-[15px] shrink-0 items-center justify-center rounded-[2px] bg-black-clear-4-v2 px-[4px] text-[10px] font-medium leading-[15px] text-black-clear-35-v2 whitespace-nowrap">
												{formatCliBadge(model.cliAgentDisplayName)}
											</span>
										)}
									</div>
									<div className="flex items-center gap-[8px] flex-shrink-0">
										{multiModel ? (
											<Checkbox
												size="sm"
												isSelected={isSelected}
												className="pointer-events-none"
											/>
										) : (
											isSelected && (
												<div className="w-3.5 h-3.5 flex items-center justify-center">
													<CheckIcon className="w-3.5 h-3.5 text-black-clear-100-v2" />
												</div>
											)
										)}
									</div>
								</button>
							</Tooltip>
						);
					})}
				</div>
				</>
				)}
			</OverlayScroll>

			{!isPlain && shouldShowModels && (
				<button
					type="button"
					aria-label={t`Manage models and providers`}
					className="w-full  border-t-[0.5px] border-black-clear-6-v2 text-left mb-[-2px]"
					onClick={() => {
						appController.openSettings({
							target: "models",
								modelsTab: "built-in",
						});
						setIsOpen(false);
					}}
				>
					<div className="hover:bg-black-clear-4-v2 rounded-[8px] h-[30px] text-xs text-black-clear-85-v2 leading-[18px] px-[6px] py-[3px] mt-[3px] w-full flex items-center justify-between">
						<span>
							<Trans>Manage models and providers</Trans>
						</span>
						<ArrowRightIcon className="w-3.5 h-3.5 text-black-clear-85-v2" />
					</div>
				</button>
			)}
		</>
	);

	return <ContainerTag {...containerExtraProps}>{renderSelectorBody()}</ContainerTag>;
}
