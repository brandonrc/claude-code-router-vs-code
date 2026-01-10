// Comprehensive VS Code API Mock for Testing
import { vi } from 'vitest';

// =============================================================================
// Event Emitter
// =============================================================================

export class EventEmitter<T = void> {
  private listeners: Array<(e: T) => any> = [];

  event = (listener: (e: T) => any) => {
    this.listeners.push(listener);
    return { dispose: () => this.removeListener(listener) };
  };

  fire = (data: T) => {
    this.listeners.forEach((listener) => listener(data));
  };

  dispose = () => {
    this.listeners = [];
  };

  private removeListener(listener: (e: T) => any) {
    const index = this.listeners.indexOf(listener);
    if (index > -1) {
      this.listeners.splice(index, 1);
    }
  }
}

// =============================================================================
// Disposable
// =============================================================================

export class Disposable {
  private callOnDispose: () => any;

  constructor(callOnDispose: () => any) {
    this.callOnDispose = callOnDispose;
  }

  dispose() {
    this.callOnDispose();
  }

  static from(...disposables: { dispose: () => any }[]): Disposable {
    return new Disposable(() => disposables.forEach((d) => d.dispose()));
  }
}

// =============================================================================
// URI
// =============================================================================

export class Uri {
  readonly scheme: string;
  readonly authority: string;
  readonly path: string;
  readonly query: string;
  readonly fragment: string;
  readonly fsPath: string;

  private constructor(
    scheme: string,
    authority: string,
    path: string,
    query: string,
    fragment: string
  ) {
    this.scheme = scheme;
    this.authority = authority;
    this.path = path;
    this.query = query;
    this.fragment = fragment;
    this.fsPath = path;
  }

  static file(path: string): Uri {
    return new Uri('file', '', path, '', '');
  }

  static parse(value: string): Uri {
    const url = new URL(value);
    return new Uri(
      url.protocol.slice(0, -1),
      url.host,
      url.pathname,
      url.search.slice(1),
      url.hash.slice(1)
    );
  }

  static joinPath(uri: Uri, ...pathSegments: string[]): Uri {
    const newPath = [uri.path, ...pathSegments].join('/');
    return new Uri(uri.scheme, uri.authority, newPath, uri.query, uri.fragment);
  }

  with(change: {
    scheme?: string;
    authority?: string;
    path?: string;
    query?: string;
    fragment?: string;
  }): Uri {
    return new Uri(
      change.scheme ?? this.scheme,
      change.authority ?? this.authority,
      change.path ?? this.path,
      change.query ?? this.query,
      change.fragment ?? this.fragment
    );
  }

  toString(): string {
    return `${this.scheme}://${this.authority}${this.path}${this.query ? '?' + this.query : ''}${this.fragment ? '#' + this.fragment : ''}`;
  }
}

// =============================================================================
// Position & Range
// =============================================================================

export class Position {
  constructor(
    readonly line: number,
    readonly character: number
  ) {}
}

export class Range {
  constructor(
    readonly start: Position,
    readonly end: Position
  ) {}
}

// =============================================================================
// Enums
// =============================================================================

export enum ViewColumn {
  Active = -1,
  Beside = -2,
  One = 1,
  Two = 2,
  Three = 3,
  Four = 4,
  Five = 5,
  Six = 6,
  Seven = 7,
  Eight = 8,
  Nine = 9,
}

export enum StatusBarAlignment {
  Left = 1,
  Right = 2,
}

export enum TreeItemCollapsibleState {
  None = 0,
  Collapsed = 1,
  Expanded = 2,
}

export enum ConfigurationTarget {
  Global = 1,
  Workspace = 2,
  WorkspaceFolder = 3,
}

export enum FileType {
  Unknown = 0,
  File = 1,
  Directory = 2,
  SymbolicLink = 64,
}

// =============================================================================
// RelativePattern
// =============================================================================

export class RelativePattern {
  readonly base: string;
  readonly pattern: string;

  constructor(base: string | Uri | { uri: Uri }, pattern: string) {
    this.base = typeof base === 'string' ? base : 'uri' in base ? base.uri.fsPath : base.fsPath;
    this.pattern = pattern;
  }
}

// =============================================================================
// TreeItem
// =============================================================================

export class TreeItem {
  label?: string;
  id?: string;
  iconPath?: Uri | { light: Uri; dark: Uri };
  description?: string;
  tooltip?: string;
  command?: {
    command: string;
    title: string;
    arguments?: any[];
  };
  collapsibleState?: TreeItemCollapsibleState;
  contextValue?: string;

  constructor(
    label: string,
    collapsibleState?: TreeItemCollapsibleState
  ) {
    this.label = label;
    this.collapsibleState = collapsibleState;
  }
}

// =============================================================================
// Window
// =============================================================================

export const window = {
  showInformationMessage: vi.fn().mockResolvedValue(undefined),
  showWarningMessage: vi.fn().mockResolvedValue(undefined),
  showErrorMessage: vi.fn().mockResolvedValue(undefined),
  showInputBox: vi.fn().mockResolvedValue(undefined),
  showQuickPick: vi.fn().mockResolvedValue(undefined),
  showOpenDialog: vi.fn().mockResolvedValue(undefined),
  showSaveDialog: vi.fn().mockResolvedValue(undefined),

  createOutputChannel: vi.fn().mockReturnValue({
    name: 'mock-channel',
    append: vi.fn(),
    appendLine: vi.fn(),
    clear: vi.fn(),
    show: vi.fn(),
    hide: vi.fn(),
    dispose: vi.fn(),
    replace: vi.fn(),
  }),

  createWebviewPanel: vi.fn().mockImplementation((viewType, title, column, options) => ({
    viewType,
    title,
    webview: {
      html: '',
      options: options || {},
      onDidReceiveMessage: new EventEmitter().event,
      postMessage: vi.fn().mockResolvedValue(true),
      asWebviewUri: vi.fn((uri) => uri),
      cspSource: 'mock-csp-source',
    },
    viewColumn: column,
    active: true,
    visible: true,
    onDidDispose: new EventEmitter().event,
    onDidChangeViewState: new EventEmitter().event,
    reveal: vi.fn(),
    dispose: vi.fn(),
  })),

  createStatusBarItem: vi.fn().mockImplementation((alignment, priority) => ({
    alignment: alignment || StatusBarAlignment.Left,
    priority: priority || 0,
    text: '',
    tooltip: '',
    color: undefined,
    backgroundColor: undefined,
    command: undefined,
    accessibilityInformation: undefined,
    name: undefined,
    show: vi.fn(),
    hide: vi.fn(),
    dispose: vi.fn(),
  })),

  createTreeView: vi.fn().mockImplementation((viewId, options) => ({
    viewId,
    selection: [],
    visible: true,
    message: undefined,
    title: undefined,
    description: undefined,
    badge: undefined,
    onDidExpandElement: new EventEmitter().event,
    onDidCollapseElement: new EventEmitter().event,
    onDidChangeSelection: new EventEmitter().event,
    onDidChangeVisibility: new EventEmitter().event,
    onDidChangeCheckboxState: new EventEmitter().event,
    reveal: vi.fn(),
    dispose: vi.fn(),
  })),

  registerTreeDataProvider: vi.fn().mockReturnValue({ dispose: vi.fn() }),
  registerWebviewViewProvider: vi.fn().mockReturnValue({ dispose: vi.fn() }),

  activeTextEditor: undefined,
  visibleTextEditors: [],
  onDidChangeActiveTextEditor: new EventEmitter().event,
  onDidChangeVisibleTextEditors: new EventEmitter().event,
  onDidChangeTextEditorSelection: new EventEmitter().event,

  showTextDocument: vi.fn().mockResolvedValue(undefined),
  createTextEditorDecorationType: vi.fn().mockReturnValue({ dispose: vi.fn() }),

  withProgress: vi.fn().mockImplementation(async (options, task) => {
    const progress = {
      report: vi.fn(),
    };
    const token = {
      isCancellationRequested: false,
      onCancellationRequested: new EventEmitter().event,
    };
    return task(progress, token);
  }),

  setStatusBarMessage: vi.fn().mockReturnValue({ dispose: vi.fn() }),
};

// =============================================================================
// Commands
// =============================================================================

export const commands = {
  registerCommand: vi.fn().mockReturnValue({ dispose: vi.fn() }),
  registerTextEditorCommand: vi.fn().mockReturnValue({ dispose: vi.fn() }),
  executeCommand: vi.fn().mockResolvedValue(undefined),
  getCommands: vi.fn().mockResolvedValue([]),
};

// =============================================================================
// Workspace
// =============================================================================

const mockConfiguration = new Map<string, any>();

export const workspace = {
  workspaceFolders: undefined as { uri: Uri; name: string; index: number }[] | undefined,
  name: undefined as string | undefined,
  rootPath: undefined as string | undefined,

  getConfiguration: vi.fn().mockImplementation((section?: string) => ({
    get: vi.fn((key: string, defaultValue?: any) => {
      const fullKey = section ? `${section}.${key}` : key;
      return mockConfiguration.has(fullKey)
        ? mockConfiguration.get(fullKey)
        : defaultValue;
    }),
    has: vi.fn((key: string) => {
      const fullKey = section ? `${section}.${key}` : key;
      return mockConfiguration.has(fullKey);
    }),
    inspect: vi.fn((key: string) => ({
      key,
      defaultValue: undefined,
      globalValue: undefined,
      workspaceValue: undefined,
      workspaceFolderValue: undefined,
    })),
    update: vi.fn().mockResolvedValue(undefined),
  })),

  onDidChangeConfiguration: new EventEmitter().event,
  onDidChangeWorkspaceFolders: new EventEmitter().event,

  fs: {
    readFile: vi.fn().mockResolvedValue(new Uint8Array()),
    writeFile: vi.fn().mockResolvedValue(undefined),
    stat: vi.fn().mockResolvedValue({
      type: 1, // FileType.File
      ctime: Date.now(),
      mtime: Date.now(),
      size: 0,
    }),
    readDirectory: vi.fn().mockResolvedValue([]),
    createDirectory: vi.fn().mockResolvedValue(undefined),
    delete: vi.fn().mockResolvedValue(undefined),
    rename: vi.fn().mockResolvedValue(undefined),
    copy: vi.fn().mockResolvedValue(undefined),
    isWritableFileSystem: vi.fn().mockReturnValue(true),
  },

  openTextDocument: vi.fn().mockResolvedValue({
    uri: Uri.file('/mock/document.txt'),
    fileName: '/mock/document.txt',
    isUntitled: false,
    languageId: 'plaintext',
    version: 1,
    isDirty: false,
    isClosed: false,
    save: vi.fn().mockResolvedValue(true),
    eol: 1,
    lineCount: 1,
    lineAt: vi.fn().mockReturnValue({
      lineNumber: 0,
      text: '',
      range: new Range(new Position(0, 0), new Position(0, 0)),
      rangeIncludingLineBreak: new Range(new Position(0, 0), new Position(0, 0)),
      firstNonWhitespaceCharacterIndex: 0,
      isEmptyOrWhitespace: true,
    }),
    offsetAt: vi.fn().mockReturnValue(0),
    positionAt: vi.fn().mockReturnValue(new Position(0, 0)),
    getText: vi.fn().mockReturnValue(''),
    getWordRangeAtPosition: vi.fn().mockReturnValue(undefined),
    validateRange: vi.fn((range) => range),
    validatePosition: vi.fn((position) => position),
  }),

  findFiles: vi.fn().mockResolvedValue([]),
  saveAll: vi.fn().mockResolvedValue(true),
  applyEdit: vi.fn().mockResolvedValue(true),

  createFileSystemWatcher: vi.fn().mockImplementation(() => ({
    onDidCreate: new EventEmitter<Uri>().event,
    onDidChange: new EventEmitter<Uri>().event,
    onDidDelete: new EventEmitter<Uri>().event,
    dispose: vi.fn(),
  })),

  registerTextDocumentContentProvider: vi.fn().mockReturnValue({ dispose: vi.fn() }),
  registerFileSystemProvider: vi.fn().mockReturnValue({ dispose: vi.fn() }),
};

// =============================================================================
// Extension Context
// =============================================================================

export class ExtensionContext {
  subscriptions: { dispose: () => any }[] = [];
  workspaceState = {
    get: vi.fn(),
    update: vi.fn().mockResolvedValue(undefined),
    keys: vi.fn().mockReturnValue([]),
  };
  globalState = {
    get: vi.fn(),
    update: vi.fn().mockResolvedValue(undefined),
    keys: vi.fn().mockReturnValue([]),
    setKeysForSync: vi.fn(),
  };
  secrets = {
    get: vi.fn().mockResolvedValue(undefined),
    store: vi.fn().mockResolvedValue(undefined),
    delete: vi.fn().mockResolvedValue(undefined),
    onDidChange: new EventEmitter().event,
  };
  extensionUri = Uri.file('/mock/extension');
  extensionPath = '/mock/extension';
  globalStorageUri = Uri.file('/mock/global-storage');
  storageUri = Uri.file('/mock/storage');
  logUri = Uri.file('/mock/logs');
  extensionMode = 3; // ExtensionMode.Production
  environmentVariableCollection = {
    persistent: true,
    description: undefined,
    replace: vi.fn(),
    append: vi.fn(),
    prepend: vi.fn(),
    get: vi.fn(),
    forEach: vi.fn(),
    delete: vi.fn(),
    clear: vi.fn(),
    getScoped: vi.fn(),
  };
  extension = {
    id: 'mock.extension',
    extensionUri: Uri.file('/mock/extension'),
    extensionPath: '/mock/extension',
    isActive: true,
    packageJSON: {},
    extensionKind: 1,
    exports: undefined,
    activate: vi.fn().mockResolvedValue(undefined),
  };

  asAbsolutePath(relativePath: string): string {
    return `/mock/extension/${relativePath}`;
  }
}

// =============================================================================
// Languages
// =============================================================================

export const languages = {
  registerCompletionItemProvider: vi.fn().mockReturnValue({ dispose: vi.fn() }),
  registerHoverProvider: vi.fn().mockReturnValue({ dispose: vi.fn() }),
  registerDefinitionProvider: vi.fn().mockReturnValue({ dispose: vi.fn() }),
  registerDocumentFormattingEditProvider: vi.fn().mockReturnValue({ dispose: vi.fn() }),
  createDiagnosticCollection: vi.fn().mockReturnValue({
    name: 'mock-diagnostics',
    set: vi.fn(),
    delete: vi.fn(),
    clear: vi.fn(),
    forEach: vi.fn(),
    get: vi.fn(),
    has: vi.fn(),
    dispose: vi.fn(),
  }),
  getDiagnostics: vi.fn().mockReturnValue([]),
  getLanguages: vi.fn().mockResolvedValue(['plaintext', 'javascript', 'typescript']),
  setLanguageConfiguration: vi.fn().mockReturnValue({ dispose: vi.fn() }),
};

// =============================================================================
// Env
// =============================================================================

export const env = {
  appName: 'Visual Studio Code',
  appRoot: '/mock/vscode',
  appHost: 'desktop',
  uriScheme: 'vscode',
  language: 'en',
  clipboard: {
    readText: vi.fn().mockResolvedValue(''),
    writeText: vi.fn().mockResolvedValue(undefined),
  },
  machineId: 'mock-machine-id',
  sessionId: 'mock-session-id',
  isNewAppInstall: false,
  isTelemetryEnabled: false,
  onDidChangeTelemetryEnabled: new EventEmitter().event,
  remoteName: undefined,
  shell: '/bin/bash',
  uiKind: 1, // UIKind.Desktop
  openExternal: vi.fn().mockResolvedValue(true),
  asExternalUri: vi.fn((uri) => Promise.resolve(uri)),
  createTelemetryLogger: vi.fn().mockReturnValue({
    logUsage: vi.fn(),
    logError: vi.fn(),
    dispose: vi.fn(),
  }),
};

// =============================================================================
// Debug
// =============================================================================

export const debug = {
  activeDebugSession: undefined,
  activeDebugConsole: undefined,
  breakpoints: [],
  onDidChangeActiveDebugSession: new EventEmitter().event,
  onDidStartDebugSession: new EventEmitter().event,
  onDidReceiveDebugSessionCustomEvent: new EventEmitter().event,
  onDidTerminateDebugSession: new EventEmitter().event,
  onDidChangeBreakpoints: new EventEmitter().event,
  registerDebugConfigurationProvider: vi.fn().mockReturnValue({ dispose: vi.fn() }),
  registerDebugAdapterDescriptorFactory: vi.fn().mockReturnValue({ dispose: vi.fn() }),
  startDebugging: vi.fn().mockResolvedValue(true),
  stopDebugging: vi.fn().mockResolvedValue(undefined),
  addBreakpoints: vi.fn(),
  removeBreakpoints: vi.fn(),
};

// =============================================================================
// Extensions
// =============================================================================

export const extensions = {
  all: [],
  getExtension: vi.fn().mockReturnValue(undefined),
  onDidChange: new EventEmitter().event,
};

// =============================================================================
// Progress Location
// =============================================================================

export enum ProgressLocation {
  SourceControl = 1,
  Window = 10,
  Notification = 15,
}

// =============================================================================
// Test Utilities
// =============================================================================

// Helper to set mock configuration values
export function setMockConfig(key: string, value: any): void {
  mockConfiguration.set(key, value);
}

// Helper to clear all mock configuration
export function clearMockConfig(): void {
  mockConfiguration.clear();
}

// Helper to reset all mocks
export function resetAllMocks(): void {
  vi.clearAllMocks();
  mockConfiguration.clear();
}
