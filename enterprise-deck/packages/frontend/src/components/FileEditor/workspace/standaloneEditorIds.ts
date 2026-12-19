// Standalone editor identifiers used by both editor pane components and
// non-UI callers (e.g. plugin/integration settings, markdown previews).
// Kept in a neutral leaf module so importing the identifiers does not pull in
// Workbench or monaco-editor via a pane component.

export const STANDALONE_WORKSPACE_ID = 'manager-standalone';
export const STANDALONE_PROJECT_ID = 0;
export const STANDALONE_WORKING_DIR = '/';
