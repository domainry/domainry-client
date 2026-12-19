import type { MessageDescriptor } from '@lingui/core';
import { msg } from '@lingui/core/macro';

import type { ShellCommandExplanationDescriptor, ShellCommandExplanationKey } from '../core/types';

const MESSAGE_DESCRIPTORS: Record<ShellCommandExplanationKey, MessageDescriptor> = {
  'archive.compress': msg({ id: 'shell.commandExplain.archive.compress', message: 'Compress {target}.' }),
  'archive.extract': msg({ id: 'shell.commandExplain.archive.extract', message: 'Extract {target}.' }),
  'chain.sequence': msg({ id: 'shell.commandExplain.chain.sequence', message: 'Run {commandCount} shell commands.' }),
  'command.runWithArgs': msg({ id: 'shell.commandExplain.command.runWithArgs', message: 'Run {command}.' }),
  'devCli.database': msg({ id: 'shell.commandExplain.devCli.database', message: 'Run a database command with {command}.' }),
  'devCli.docker': msg({ id: 'shell.commandExplain.devCli.docker', message: 'Run a Docker command.' }),
  'devCli.dockerPrune': msg({ id: 'shell.commandExplain.devCli.dockerPrune', message: 'Prune Docker system data.' }),
  'devCli.dockerRemove': msg({ id: 'shell.commandExplain.devCli.dockerRemove', message: 'Remove Docker resources.' }),
  'devCli.interpreter': msg({ id: 'shell.commandExplain.devCli.interpreter', message: 'Run a script with {command}.' }),
  'devCli.kubernetes': msg({ id: 'shell.commandExplain.devCli.kubernetes', message: 'Run a Kubernetes command.' }),
  'devCli.nodeRunner': msg({ id: 'shell.commandExplain.devCli.nodeRunner', message: 'Run a Node.js package command with {command}.' }),
  'devCli.run': msg({ id: 'shell.commandExplain.devCli.run', message: 'Run a development command with {command}.' }),
  'devCli.versionControlPlatform': msg({ id: 'shell.commandExplain.devCli.versionControlPlatform', message: 'Run a repository hosting command with {command}.' }),
  'filesystem.changeDirectory': msg({ id: 'shell.commandExplain.filesystem.changeDirectory', message: 'Change directory to {target}.' }),
  'filesystem.copy': msg({ id: 'shell.commandExplain.filesystem.copy', message: 'Copy {target}.' }),
  'filesystem.createDirectory': msg({ id: 'shell.commandExplain.filesystem.createDirectory', message: 'Create directory {target}.' }),
  'filesystem.list': msg({ id: 'shell.commandExplain.filesystem.list', message: 'View all files and directories inside {target}.' }),
  'filesystem.listDetailed': msg({ id: 'shell.commandExplain.filesystem.listDetailed', message: 'View all files and directories inside {target} and display detailed information.' }),
  'filesystem.listHidden': msg({ id: 'shell.commandExplain.filesystem.listHidden', message: 'View all files and directories inside {target}, including hidden files.' }),
  'filesystem.listHiddenDetailed': msg({ id: 'shell.commandExplain.filesystem.listHiddenDetailed', message: 'View all files inside {target}, including hidden files, and display detailed information.' }),
  'filesystem.move': msg({ id: 'shell.commandExplain.filesystem.move', message: 'Move {target}.' }),
  'filesystem.printWorkingDirectory': msg({ id: 'shell.commandExplain.filesystem.printWorkingDirectory', message: 'Show the current directory.' }),
  'filesystem.readFile': msg({ id: 'shell.commandExplain.filesystem.readFile', message: 'Read {target}.' }),
  'filesystem.remove': msg({ id: 'shell.commandExplain.filesystem.remove', message: 'Delete {target}.' }),
  'filesystem.touch': msg({ id: 'shell.commandExplain.filesystem.touch', message: 'Create or update {target}.' }),
  'generic.runCommand': msg({ id: 'shell.commandExplain.generic.runCommand', message: 'Run {command}.' }),
  'generic.runMultiLineScript': msg({ id: 'shell.commandExplain.generic.runMultiLineScript', message: 'Run a multi-line shell script.' }),
  'generic.runMultipleCommands': msg({ id: 'shell.commandExplain.generic.runMultipleCommands', message: 'Run {commandCount} shell commands.' }),
  'git.add': msg({ id: 'shell.commandExplain.git.add', message: 'Stage Git changes for {target}.' }),
  'git.branch': msg({ id: 'shell.commandExplain.git.branch', message: 'Show or manage Git branches.' }),
  'git.checkout': msg({ id: 'shell.commandExplain.git.checkout', message: 'Switch Git checkout target to {target}.' }),
  'git.cherryPick': msg({ id: 'shell.commandExplain.git.cherryPick', message: 'Cherry-pick Git commits.' }),
  'git.clean': msg({ id: 'shell.commandExplain.git.clean', message: 'Delete untracked Git files.' }),
  'git.commit': msg({ id: 'shell.commandExplain.git.commit', message: 'Create a Git commit.' }),
  'git.diff': msg({ id: 'shell.commandExplain.git.diff', message: 'Show Git changes.' }),
  'git.fetch': msg({ id: 'shell.commandExplain.git.fetch', message: 'Fetch remote Git changes.' }),
  'git.log': msg({ id: 'shell.commandExplain.git.log', message: 'Show Git commit history.' }),
  'git.merge': msg({ id: 'shell.commandExplain.git.merge', message: 'Merge Git branches.' }),
  'git.pull': msg({ id: 'shell.commandExplain.git.pull', message: 'Pull remote Git changes.' }),
  'git.push': msg({ id: 'shell.commandExplain.git.push', message: 'Push Git commits.' }),
  'git.rebase': msg({ id: 'shell.commandExplain.git.rebase', message: 'Rebase Git commits.' }),
  'git.reset': msg({ id: 'shell.commandExplain.git.reset', message: 'Reset Git state.' }),
  'git.restore': msg({ id: 'shell.commandExplain.git.restore', message: 'Restore files from Git.' }),
  'git.show': msg({ id: 'shell.commandExplain.git.show', message: 'Show Git object {target}.' }),
  'git.status': msg({ id: 'shell.commandExplain.git.status', message: 'Show the current Git status.' }),
  'network.download': msg({ id: 'shell.commandExplain.network.download', message: 'Download {url}.' }),
  'network.fetchHeaders': msg({ id: 'shell.commandExplain.network.fetchHeaders', message: 'Fetch headers from {url}.' }),
  'network.request': msg({ id: 'shell.commandExplain.network.request', message: 'Run curl request to {url}.' }),
  'network.sendRequest': msg({ id: 'shell.commandExplain.network.sendRequest', message: 'Send request to {url}.' }),
  'packageManager.addPackage': msg({ id: 'shell.commandExplain.packageManager.addPackage', message: 'Add package {packageName} with {manager}.' }),
  'packageManager.checkWhy': msg({ id: 'shell.commandExplain.packageManager.checkWhy', message: 'Explain why {packageName} is installed with {manager}.' }),
  'packageManager.exec': msg({ id: 'shell.commandExplain.packageManager.exec', message: 'Run {command} with {manager}.' }),
  'packageManager.install': msg({ id: 'shell.commandExplain.packageManager.install', message: 'Install dependencies with {manager}.' }),
  'packageManager.listPackages': msg({ id: 'shell.commandExplain.packageManager.listPackages', message: 'List packages with {manager}.' }),
  'packageManager.outdated': msg({ id: 'shell.commandExplain.packageManager.outdated', message: 'Check outdated dependencies with {manager}.' }),
  'packageManager.removePackage': msg({ id: 'shell.commandExplain.packageManager.removePackage', message: 'Remove package {packageName} with {manager}.' }),
  'packageManager.runScript': msg({ id: 'shell.commandExplain.packageManager.runScript', message: 'Run {manager} script {script}.' }),
  'packageManager.test': msg({ id: 'shell.commandExplain.packageManager.test', message: 'Run tests with {manager}.' }),
  'packageManager.updateDependencies': msg({ id: 'shell.commandExplain.packageManager.updateDependencies', message: 'Update dependencies with {manager}.' }),
  'pipeline.catGrepCountLines': msg({ id: 'shell.commandExplain.pipeline.catGrepCountLines', message: 'Count lines in {file} that contain {pattern}.' }),
  'pipeline.findXargs': msg({ id: 'shell.commandExplain.pipeline.findXargs', message: 'Find files under {root} matching {pattern} and pass them to {targetCommand}.' }),
  'pipeline.generic': msg({ id: 'shell.commandExplain.pipeline.generic', message: 'Run a {commandCount}-step pipeline starting with {firstCommand}.' }),
  'process.terminate': msg({ id: 'shell.commandExplain.process.terminate', message: 'Terminate processes with {command}.' }),
  'search.countLines': msg({ id: 'shell.commandExplain.search.countLines', message: 'Count lines in {target}.' }),
  'search.findByName': msg({ id: 'shell.commandExplain.search.findByName', message: 'Find files under {root} matching {pattern}.' }),
  'search.grep': msg({ id: 'shell.commandExplain.search.grep', message: 'Search files for {pattern}.' }),
  'search.grepInTarget': msg({ id: 'shell.commandExplain.search.grepInTarget', message: 'Search {target} for {pattern}.' }),
  'search.listFiles': msg({ id: 'shell.commandExplain.search.listFiles', message: 'Find files under {root}.' }),
  'search.listProjectFiles': msg({ id: 'shell.commandExplain.search.listProjectFiles', message: 'Find project files.' }),
  'search.showFileEnd': msg({ id: 'shell.commandExplain.search.showFileEnd', message: 'Show the end of {target}.' }),
  'search.showFileStart': msg({ id: 'shell.commandExplain.search.showFileStart', message: 'Show the start of {target}.' }),
  'verdentManager.messageControl': msg({ id: 'shell.commandExplain.verdentManager.messageControl', message: 'Send control action {action} to a Verdent task.' }),
  'verdentManager.messageSend': msg({ id: 'shell.commandExplain.verdentManager.messageSend', message: 'Send message to a Verdent task.' }),
  'verdentManager.projectList': msg({ id: 'shell.commandExplain.verdentManager.projectList', message: 'List Verdent projects.' }),
  'verdentManager.resourceAction': msg({ id: 'shell.commandExplain.verdentManager.resourceAction', message: 'Run Verdent manager action {resourceAction}.' }),
  'verdentManager.taskCreate': msg({ id: 'shell.commandExplain.verdentManager.taskCreate', message: 'Create Verdent task {name}.' }),
  'verdentManager.taskGet': msg({ id: 'shell.commandExplain.verdentManager.taskGet', message: 'Show Verdent task details.' }),
  'verdentManager.taskList': msg({ id: 'shell.commandExplain.verdentManager.taskList', message: 'List Verdent tasks using {action}.' }),
  'verdentManager.taskStop': msg({ id: 'shell.commandExplain.verdentManager.taskStop', message: 'Stop a Verdent task.' }),
  'verdentManager.workspaceList': msg({ id: 'shell.commandExplain.verdentManager.workspaceList', message: 'List Verdent workspaces.' }),
  'windows.command': msg({ id: 'shell.commandExplain.windows.command', message: 'Run a Windows shell command with {command}.' }),
  'windows.delete': msg({ id: 'shell.commandExplain.windows.delete', message: 'Delete {target} on Windows.' }),
  'windows.listDirectory': msg({ id: 'shell.commandExplain.windows.listDirectory', message: 'List files on Windows in {target}.' }),
  'windows.powershell': msg({ id: 'shell.commandExplain.windows.powershell', message: 'Run PowerShell command {command}.' }),
  'windows.printFile': msg({ id: 'shell.commandExplain.windows.printFile', message: 'Print file {target} on Windows.' }),
  'windows.where': msg({ id: 'shell.commandExplain.windows.where', message: 'Find executable {target} on Windows.' }),
};

const CHAIN_CONNECTOR_MESSAGES = {
  then: msg({ id: 'shell.commandExplain.chain.then', message: '{previous}, then {next}.' }),
  pipe: msg({ id: 'shell.commandExplain.chain.pipe', message: '{previous}, then {next}.' }),
  fallback: msg({ id: 'shell.commandExplain.chain.fallback', message: '{previous}, or if that fails, {next}.' }),
  background: msg({ id: 'shell.commandExplain.chain.background', message: '{previous}, and run {next} in the background.' }),
};

type ChainConnector = keyof typeof CHAIN_CONNECTOR_MESSAGES;

export interface ShellCommandMessageFormatter {
  _(descriptor: MessageDescriptor): string;
}

function connectorForOperator(operator?: string): ChainConnector {
  if (operator === '|') return 'pipe';
  if (operator === '||') return 'fallback';
  if (operator === '&') return 'background';
  return 'then';
}

function trimFinalPunctuation(text: string): string {
  return text.trim().replace(/[.!?。！？]+$/u, '');
}

function lowerCaseFirst(text: string): string {
  if (!text) return text;
  return `${text.charAt(0).toLocaleLowerCase()}${text.slice(1)}`;
}

export function toShellCommandMessage(explanation: ShellCommandExplanationDescriptor): MessageDescriptor {
  return {
    ...MESSAGE_DESCRIPTORS[explanation.key],
    values: explanation.values,
  };
}

export function formatShellCommandExplanation(
  explanation: ShellCommandExplanationDescriptor,
  i18n: ShellCommandMessageFormatter,
): string {
  if (!explanation.steps?.length) {
    return i18n._(toShellCommandMessage(explanation));
  }

  const [firstStep, ...restSteps] = explanation.steps;
  let summary = trimFinalPunctuation(formatShellCommandExplanation(firstStep.explanation, i18n));

  for (const step of restSteps) {
    const next = lowerCaseFirst(trimFinalPunctuation(formatShellCommandExplanation(step.explanation, i18n)));
    const connector = connectorForOperator(step.operatorBefore);
    const connectorMessage = CHAIN_CONNECTOR_MESSAGES[connector];
    const connectorDescriptor: MessageDescriptor = {
      id: connectorMessage.id,
      message: connectorMessage.message,
      values: { previous: summary, next },
    };
    summary = trimFinalPunctuation(i18n._(connectorDescriptor));
  }

  return `${summary}.`;
}
