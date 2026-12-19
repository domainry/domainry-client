import type React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function formatMessage(
	strings: TemplateStringsArray,
	values: unknown[],
): string {
	return strings.reduce(
		(result, part, index) =>
			result + part + (index < values.length ? String(values[index]) : ""),
		"",
	);
}

vi.mock("@/models/AppController", () => ({
	appController: {
		isModelRestrictedForCurrentUser: () => false,
		user: {
			showEcoModeToggle: false,
			canUseEcoMode: true,
			ecoModeUnavailableReason: undefined,
		},
		openSettings: vi.fn(),
	},
}));

vi.mock("@/components/EcoModeInfoLabel", () => ({
	EcoModeInfoLabel: () => null,
}));

vi.mock("@/utils/byokProviderLabel", () => ({
	getByokProviderLabel: () => undefined,
}));

vi.mock("@/utils/modelIconMapping", () => ({
	getModelIcon: () => () => null,
	getModelIconByModelId: () => () => null,
}));

vi.mock("@/utils/modelPresetUtils", () => ({
	formatMultiplier: (value: number) => `${value}x`,
	getPresetCostDisplay: () => undefined,
}));

vi.mock("@/utils/modelTranslations", () => ({
	getTranslatedModelField: (
		_modelKey: string,
		_field: string,
		remoteValue?: string,
	) => remoteValue ?? "",
}));

vi.mock("@/utils/modelLookup", () => ({
	findPreferredModelByKey: (
		models: Array<{ key: string; isEcoModel?: boolean }>,
		modelKey: string,
		preferEco: boolean,
	) => {
		const matchedModels = models.filter((model) => model.key === modelKey);
		if (preferEco) {
			return (
				matchedModels.find((model) => model.isEcoModel === true) ??
				matchedModels[0]
			);
		}
		return (
			matchedModels.find((model) => model.isEcoModel !== true) ??
			matchedModels[0]
		);
	},
	getContextScopedAgentModels: (models: unknown[]) => models,
	getDisplayAgentModels: (models: unknown[]) => models,
	getMergedAgentModels: (runtimeModels: unknown[]) => runtimeModels,
}));

vi.mock("@lingui/react", () => ({
	useLingui: () => ({}),
	Trans: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@lingui/core/macro", () => ({
	t: (strings: TemplateStringsArray, ...values: unknown[]) =>
		formatMessage(strings, values),
}));

vi.mock("@lingui/react/macro", () => ({
	Trans: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@verdent/design/icons", () => ({
	BackIcon: () => null,
	ArrowRightIcon: () => null,
	BalanceIcon: () => null,
	CheckIcon: () => null,
	EditPlanWindowIcon: () => null,
	SetUpFloatIcon: () => null,
	WarnFillingIcon: () => null,
}));

vi.mock("@verdent/design/v2", () => {
	const React = require("react") as typeof import("react");
	return {
		Checkbox: () => null,
		cn: (...classes: Array<string | false | null | undefined>) =>
			classes.filter(Boolean).join(" "),
		Modal: ({ children }: { children?: React.ReactNode }) => (
			<div>{children}</div>
		),
		OverlayScroll: React.forwardRef(function OverlayScroll(
			{ children }: { children?: React.ReactNode },
			ref: React.ForwardedRef<{ getElement: () => HTMLDivElement | null }>,
		) {
			const elementRef = React.useRef<HTMLDivElement>(null);
			React.useImperativeHandle(ref, () => ({
				getElement: () => elementRef.current,
			}));
			return <div ref={elementRef}>{children}</div>;
		}),
		PopoverContent: ({ children }: { children?: React.ReactNode }) => (
			<div>{children}</div>
		),
		Switch: ({
			isSelected,
			onValueChange,
		}: {
			isSelected?: boolean;
			onValueChange?: (value: boolean) => void;
		}) => (
			<button type="button" onClick={() => onValueChange?.(!isSelected)}>
				switch
			</button>
		),
		Tooltip: ({ children }: { children?: React.ReactNode }) => (
			<div>{children}</div>
		),
	};
});

vi.mock("../SettingsPage/ModelsSection/PresetFormModal", () => ({
	PresetFormModal: () => null,
}));

vi.mock("./modelDisplayName", () => ({
	formatCliBadge: (label: string) => label,
}));

vi.mock("./modelOptionState", () => ({
	isSingleModelOptionDisabledInEcoMode: () => false,
}));

import {
	ModelSelectorDropdown,
	ModelTooltipContent,
} from "./ModelSelectorDropdown";

describe("ModelSelectorDropdown", () => {
	let container: HTMLDivElement;
	let root: Root;

	beforeEach(() => {
		container = document.createElement("div");
		document.body.appendChild(container);
		root = createRoot(container);
	});

	afterEach(async () => {
		await act(async () => {
			root.unmount();
		});
		container.remove();
	});

	it("does not render retired preset rows", async () => {
		await act(async () => {
			root.render(
				<ModelSelectorDropdown
					presetOptions={[
						{
							type: "preset",
							id: "performance",
							name: "Performance",
							agentModelKey: "gpt-5.6-sol",
							planModelKey: "gpt-5.6-sol",
							agentModelIcon: "openai",
							supportsImages: true,
							isSystem: true,
							isAvailable: true,
							unavailableModelKeys: [],
						},
					]}
					singleModelOptions={[]}
					modelsByVendor={{}}
					currentSelection={{ type: "preset", id: "performance" }}
					selectedIndex={0}
					setSelectedIndex={vi.fn()}
					handlePresetSelect={vi.fn()}
					handleSingleModelSelect={vi.fn()}
					mouseLockRef={{ current: false }}
					itemRefs={{ current: [] }}
					containerRef={{ current: null }}
					setIsOpen={vi.fn()}
					allModels={[]}
					containerVariant="plain"
				/>,
			);
		});

		const presetButton = container.querySelector(
			'button[aria-label="Select preset: Performance"]',
		);
		expect(presetButton).toBeNull();
	});
});

describe("ModelTooltipContent", () => {
	let container: HTMLDivElement;
	let root: Root;

	beforeEach(() => {
		container = document.createElement("div");
		document.body.appendChild(container);
		root = createRoot(container);
	});

	afterEach(async () => {
		await act(async () => {
			root.unmount();
		});
		container.remove();
	});

	it("shows tagline without provider for builtin models", async () => {
		await act(async () => {
			root.render(
				<ModelTooltipContent
					model={{
						modelKey: "gpt-5.4",
						icon: "openai",
						tagline: "Efficient frontier model",
					}}
				/>,
			);
		});

		expect(container.textContent).not.toContain("Provider:");
		expect(container.textContent).toContain("Efficient frontier model");
	});

	it("shows provider for CLI models with providerLabel and keeps tagline hidden", async () => {
		await act(async () => {
			root.render(
				<ModelTooltipContent
					model={{
						modelKey: "claude-code/openrouter/sonnet",
						label: "Claude Sonnet",
						icon: "claude",
						tagline: "OpenRouter provider via local Claude Agent SDK runtime",
						cliAgentDisplayName: "Claude Code",
						providerLabel: "OpenRouter",
					}}
				/>,
			);
		});

		expect(container.textContent).toContain("CLI:");
		expect(container.textContent).toContain("Claude Code");
		expect(container.textContent).toContain("Provider:");
		expect(container.textContent).toContain("OpenRouter");
		expect(container.textContent).not.toContain(
			"OpenRouter provider via local Claude Agent SDK runtime",
		);
	});

	it("infers provider for CLI models without providerLabel", async () => {
		await act(async () => {
			root.render(
				<ModelTooltipContent
					model={{
						modelKey: "codex/gpt-5.4",
						label: "GPT-5.4",
						icon: "codex",
						tagline: "Codex transport with GPT-5.4",
						cliAgentDisplayName: "Codex",
					}}
				/>,
			);
		});

		expect(container.textContent).toContain("CLI:");
		expect(container.textContent).toContain("Codex");
		expect(container.textContent).toContain("Provider:");
		expect(container.textContent).toContain("OpenAI");
		expect(container.textContent).not.toContain("Codex transport with GPT-5.4");
	});

	it("infers provider for CLI models from model keys before falling back to icons", async () => {
		await act(async () => {
			root.render(
				<ModelTooltipContent
					model={{
						modelKey: "opencode/groq/openai/gpt-oss-120b",
						label: "groq/openai/gpt-oss-120b",
						icon: "opencode",
						cliAgentDisplayName: "OpenCode",
					}}
				/>,
			);
		});

		expect(container.textContent).toContain("CLI:");
		expect(container.textContent).toContain("OpenCode");
		expect(container.textContent).toContain("Provider:");
		expect(container.textContent).toContain("Groq");
	});

	it("infers provider for CLI models from expanded provider icon mappings", async () => {
		await act(async () => {
			root.render(
				<ModelTooltipContent
					model={{
						modelKey: "pi/minimax:MiniMax-M2.7",
						label: "MiniMax-M2.7",
						icon: "minimax",
						cliAgentDisplayName: "PI",
					}}
				/>,
			);
		});

		expect(container.textContent).toContain("CLI:");
		expect(container.textContent).toContain("PI");
		expect(container.textContent).toContain("Provider:");
		expect(container.textContent).toContain("MiniMax");
	});

	it("shows builtin tagline and no credit usage for eco models", async () => {
		await act(async () => {
			root.render(
				<ModelTooltipContent
					model={{
						modelKey: "MiniMax-M2.7",
						icon: "minimax",
						tagline: "Eco model metadata should not be shown",
						builtinTagline: "Reliable multi-skill agent workflows",
						isEcoModel: true,
					}}
				/>,
			);
		});

		expect(container.textContent).toContain(
			"Reliable multi-skill agent workflows",
		);
		expect(container.textContent).toContain("Doesn’t use credits");
		expect(container.textContent).not.toContain(
			"Eco model metadata should not be shown",
		);
	});

	it("shows the team api configuration source for team byok models", async () => {
		await act(async () => {
			root.render(
				<ModelTooltipContent
					model={{
						modelKey: "team:team-1:claude-opus-4-7",
						label: "Opus 4.7",
						icon: "claude",
						isCustom: true,
						providerLabel: "AdvisorAPI",
						teamApiKeySource: {
							teamId: "team-1",
							teamName: "codeck-team",
						},
					}}
				/>,
			);
		});

		expect(container.textContent).toContain(
			"From your codeck-team API configuration",
		);
		expect(container.textContent).not.toContain("Provider:");
		expect(container.textContent).not.toContain("(codeck-team)");
	});
});
