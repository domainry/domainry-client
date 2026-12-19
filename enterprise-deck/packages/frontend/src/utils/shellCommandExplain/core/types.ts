export type ShellCommandExplanationKey =
  | 'archive.compress'
  | 'archive.extract'
  | 'chain.sequence'
  | 'command.runWithArgs'
  | 'devCli.database'
  | 'devCli.docker'
  | 'devCli.dockerPrune'
  | 'devCli.dockerRemove'
  | 'devCli.interpreter'
  | 'devCli.kubernetes'
  | 'devCli.nodeRunner'
  | 'devCli.run'
  | 'devCli.versionControlPlatform'
  | 'filesystem.changeDirectory'
  | 'filesystem.copy'
  | 'filesystem.createDirectory'
  | 'filesystem.list'
  | 'filesystem.listDetailed'
  | 'filesystem.listHidden'
  | 'filesystem.listHiddenDetailed'
  | 'filesystem.move'
  | 'filesystem.printWorkingDirectory'
  | 'filesystem.readFile'
  | 'filesystem.remove'
  | 'filesystem.touch'
  | 'generic.runCommand'
  | 'generic.runMultiLineScript'
  | 'generic.runMultipleCommands'
  | 'git.add'
  | 'git.branch'
  | 'git.checkout'
  | 'git.commit'
  | 'git.diff'
  | 'git.log'
  | 'git.show'
  | 'git.status'
  | 'git.cherryPick'
  | 'git.clean'
  | 'git.fetch'
  | 'git.merge'
  | 'git.pull'
  | 'git.push'
  | 'git.rebase'
  | 'git.reset'
  | 'git.restore'
  | 'network.download'
  | 'network.fetchHeaders'
  | 'network.request'
  | 'network.sendRequest'
  | 'packageManager.addPackage'
  | 'packageManager.checkWhy'
  | 'packageManager.exec'
  | 'packageManager.install'
  | 'packageManager.listPackages'
  | 'packageManager.outdated'
  | 'packageManager.removePackage'
  | 'packageManager.updateDependencies'
  | 'process.terminate'
  | 'verdentManager.messageControl'
  | 'verdentManager.messageSend'
  | 'verdentManager.projectList'
  | 'verdentManager.resourceAction'
  | 'verdentManager.taskCreate'
  | 'verdentManager.taskGet'
  | 'verdentManager.taskList'
  | 'verdentManager.taskStop'
  | 'verdentManager.workspaceList'
  | 'packageManager.runScript'
  | 'packageManager.test'
  | 'pipeline.catGrepCountLines'
  | 'pipeline.findXargs'
  | 'pipeline.generic'
  | 'search.countLines'
  | 'search.findByName'
  | 'search.grep'
  | 'search.grepInTarget'
  | 'search.listFiles'
  | 'search.listProjectFiles'
  | 'search.showFileEnd'
  | 'search.showFileStart'
  | 'windows.command'
  | 'windows.delete'
  | 'windows.listDirectory'
  | 'windows.powershell'
  | 'windows.printFile'
  | 'windows.where';

export interface ShellCommandExplanationStep {
  operatorBefore?: string;
  explanation: ShellCommandExplanationDescriptor;
}

export interface ShellCommandExplanationDescriptor {
  key: ShellCommandExplanationKey;
  values: Record<string, string | number>;
  confidence: number;
  fallbackCommand: string;
  steps?: ShellCommandExplanationStep[];
}

export interface ShellToken {
  value: string;
  quoted: boolean;
}

export interface ShellRedirection {
  operator: string;
  target?: string;
}

export interface SimpleCommand {
  name: string;
  args: string[];
  raw: string;
  redirects: ShellRedirection[];
  hasEnvAssignments?: boolean;
}

export interface PipelineCommand {
  commands: SimpleCommand[];
  raw: string;
}

export interface ShellCommandAst {
  type: 'script';
  pipelines: Array<{
    type: 'pipeline';
    operatorBefore?: string;
    commands: SimpleCommand[];
  }>;
}
