/**
 * URI 类 - 统一资源标识符
 * 参考 VSCode URI 设计，支持多种 scheme（file://, ssh://, vscode-userdata:// 等）
 */

const _schemePattern = /^\w[\w\d+.-]*$/;
const _singleSlashStart = /^\//;
const _doubleSlashStart = /^\/\//;

function _validateUri(ret: URI): void {
  // scheme, https://tools.ietf.org/html/rfc3986#section-3.1
  // ALPHA *( ALPHA / DIGIT / "+" / "-" / "." )
  if (ret.scheme && !_schemePattern.test(ret.scheme)) {
    throw new Error('[UriError]: Scheme contains illegal characters.');
  }

  // path, http://tools.ietf.org/html/rfc3986#section-3.3
  if (ret.path) {
    if (ret.scheme === 'file') {
      if (!_singleSlashStart.test(ret.path)) {
        throw new Error('[UriError]: File URI path must start with a slash.');
      }
    }
  }
}

export interface UriComponents {
  scheme: string;
  authority?: string;
  path?: string;
  query?: string;
  fragment?: string;
}

/**
 * Uniform Resource Identifier (URI)
 * 统一资源标识符
 */
export class URI {
  static isUri(thing: unknown): thing is URI {
    if (thing instanceof URI) {
      return true;
    }
    if (!thing) {
      return false;
    }
    return (
      typeof (thing as URI).scheme === 'string' &&
      typeof (thing as URI).path === 'string' &&
      typeof (thing as URI).fsPath === 'string' &&
      typeof (thing as URI).toString === 'function'
    );
  }

  /**
   * scheme is the 'http' part of 'http://www.example.com/some/path?query#fragment'.
   * The part before the first colon.
   */
  readonly scheme: string;

  /**
   * authority is the 'www.example.com' part of 'http://www.example.com/some/path?query#fragment'.
   * The part between the first double slashes and the next slash.
   */
  readonly authority: string;

  /**
   * path is the '/some/path' part of 'http://www.example.com/some/path?query#fragment'.
   */
  readonly path: string;

  /**
   * query is the 'query' part of 'http://www.example.com/some/path?query#fragment'.
   */
  readonly query: string;

  /**
   * fragment is the 'fragment' part of 'http://www.example.com/some/path?query#fragment'.
   */
  readonly fragment: string;

  /**
   * @internal
   */
  protected constructor(
    scheme: string,
    authority?: string,
    path?: string,
    query?: string,
    fragment?: string,
  ) {
    this.scheme = scheme || '';
    this.authority = authority || '';
    this.path = path || '';
    this.query = query || '';
    this.fragment = fragment || '';

    _validateUri(this);
  }

  /**
   * Returns a string representing the corresponding file system path of this URI.
   * 返回文件系统路径
   */
  get fsPath(): string {
    return uriToFsPath(this);
  }

  /**
   * Create a URI from a file system path.
   * 从文件系统路径创建 URI
   */
  static file(path: string): URI {
    let authority = '';

    // 将反斜杠统一转换为正斜杠（兼容 Windows 路径）
    // 参考 VSCode URI.file() 实现
    path = path.replace(/\\/g, '/');

    // 处理 UNC 路径（网络共享路径，如 //server/share）
    if (path[0] === '/' && path[1] === '/') {
      const idx = path.indexOf('/', 2);
      if (idx === -1) {
        authority = path.substring(2);
        path = '/';
      } else {
        authority = path.substring(2, idx);
        path = path.substring(idx) || '/';
      }
    }

    // 确保路径以 / 开头（绝对路径）
    if (path[0] !== '/') {
      path = `/${path}`;
    }

    return new URI('file', authority, path);
  }

  /**
   * Create a URI from its component parts
   * 从组件创建 URI
   */
  static from(components: UriComponents): URI {
    return new URI(
      components.scheme,
      components.authority,
      components.path,
      components.query,
      components.fragment,
    );
  }

  /**
   * Parse a URI from a string
   * 从字符串解析 URI
   */
  static parse(value: string): URI {
    const match = /^(([^:/?#]+?):)?(\/\/([^/?#]*))?([^?#]*)(\?([^#]*))?(#(.*))?/.exec(value);
    if (!match) {
      return new URI('', '', '');
    }
    return new URI(
      match[2] || '',
      percentDecode(match[4] || ''),
      percentDecode(match[5] || ''),
      percentDecode(match[7] || ''),
      percentDecode(match[9] || ''),
    );
  }

  /**
   * Create a new URI which differs in one component
   * 创建一个新的 URI，仅改变某些组件
   */
  with(change: {
    scheme?: string;
    authority?: string;
    path?: string;
    query?: string;
    fragment?: string;
  }): URI {
    if (!change) {
      return this;
    }

    let { scheme, authority, path, query, fragment } = change;
    if (scheme === undefined) {
      scheme = this.scheme;
    }
    if (authority === undefined) {
      authority = this.authority;
    }
    if (path === undefined) {
      path = this.path;
    }
    if (query === undefined) {
      query = this.query;
    }
    if (fragment === undefined) {
      fragment = this.fragment;
    }

    if (
      scheme === this.scheme &&
      authority === this.authority &&
      path === this.path &&
      query === this.query &&
      fragment === this.fragment
    ) {
      return this;
    }

    return new URI(scheme, authority, path, query, fragment);
  }

  /**
   * Returns a string representation of this URI
   * 返回字符串表示
   */
  toString(): string {
    return encodeUri(this);
  }

  /**
   * Returns a JSON representation of this URI
   */
  toJSON(): UriComponents {
    return {
      scheme: this.scheme,
      authority: this.authority,
      path: this.path,
      query: this.query,
      fragment: this.fragment,
    };
  }
}

// --- Helper functions ---

function percentDecode(str: string): string {
  try {
    return decodeURIComponent(str);
  } catch {
    return str;
  }
}

function encodeUri(uri: URI): string {
  let result = '';

  const { scheme, path, query, fragment } = uri;
  let authority = uri.authority;

  if (scheme) {
    result += scheme;
    result += ':';
  }

  if (authority || scheme === 'file') {
    result += '//';
  }

  if (authority) {
    let idx = authority.indexOf('@');
    if (idx !== -1) {
      // <user>@<auth>
      const userinfo = authority.substr(0, idx);
      authority = authority.substr(idx + 1);
      idx = userinfo.indexOf(':');
      if (idx === -1) {
        result += encodeURIComponent(userinfo);
      } else {
        // <user>:<pass>@<auth>
        result += encodeURIComponent(userinfo.substr(0, idx));
        result += ':';
        result += encodeURIComponent(userinfo.substr(idx + 1));
      }
      result += '@';
    }

    authority = authority.toLowerCase();
    idx = authority.indexOf(':');
    if (idx === -1) {
      result += encodeURIComponent(authority);
    } else {
      // <auth>:<port>
      result += encodeURIComponent(authority.substr(0, idx));
      result += authority.substr(idx);
    }
  }

  if (path) {
    // encode every segment of the path
    const segments = path.split('/');
    for (let i = 0; i < segments.length; i++) {
      if (i > 0) {
        result += '/';
      }
      result += encodeURIComponent(segments[i]);
    }
  }

  if (query) {
    result += '?';
    result += encodeURIComponent(query);
  }

  if (fragment) {
    result += '#';
    result += encodeURIComponent(fragment);
  }

  return result;
}

function uriToFsPath(uri: URI): string {
  let value: string;

  if (uri.authority && uri.path.length > 1 && uri.scheme === 'file') {
    // Check if authority looks like a Unix path component (not a UNC server name)
    // UNC paths typically have server names like "server", "192.168.1.1", etc.
    // Unix path components misinterpreted as authority are like "opt", "usr", "home", etc.
    // Heuristic: if authority doesn't contain dots or is a common Unix root, treat as path
    const isLikelyUnixPath =
      !uri.authority.includes('.') &&
      !uri.authority.includes(':') &&
      /^[a-z][a-z0-9_-]*$/i.test(uri.authority);

    if (isLikelyUnixPath) {
      // Malformed URI: file://opt/homebrew/... should be file:///opt/homebrew/...
      // Reconstruct the correct path: /authority + path
      value = `/${uri.authority}${uri.path}`;
    } else {
      // Genuine UNC path: file://server/share/...
      value = `//${uri.authority}${uri.path}`;
    }
  } else if (
    uri.path.charCodeAt(0) === 47 /* slash */ &&
    ((uri.path.charCodeAt(1) >= 65 /* A */ && uri.path.charCodeAt(1) <= 90) /* Z */ ||
      (uri.path.charCodeAt(1) >= 97 /* a */ && uri.path.charCodeAt(1) <= 122)) /* z */ &&
    uri.path.charCodeAt(2) === 58 /* colon */
  ) {
    // Windows drive letter: file:///C:/far/boo
    value = uri.path.substr(1);
  } else {
    // Other path
    value = uri.path;
  }

  return value;
}

/**
 * Compare two URIs
 * 比较两个 URI
 */
export function isEqual(a: URI, b: URI, ignoreCase = false): boolean {
  if (a === b) {
    return true;
  }

  if (!a || !b) {
    return false;
  }

  if (a.scheme !== b.scheme) {
    return false;
  }

  if (ignoreCase) {
    return (
      a.authority.toLowerCase() === b.authority.toLowerCase() &&
      a.path.toLowerCase() === b.path.toLowerCase() &&
      a.query.toLowerCase() === b.query.toLowerCase() &&
      a.fragment.toLowerCase() === b.fragment.toLowerCase()
    );
  }

  return (
    a.authority === b.authority &&
    a.path === b.path &&
    a.query === b.query &&
    a.fragment === b.fragment
  );
}

/**
 * Get the directory name of a URI
 * 获取目录名
 */
export function dirname(uri: URI): URI {
  const path = uri.path;
  if (path.length === 0) {
    return uri;
  }

  const idx = path.lastIndexOf('/');
  if (idx === -1) {
    return uri.with({ path: '' });
  }

  if (idx === 0) {
    return uri.with({ path: '/' });
  }

  return uri.with({ path: path.substring(0, idx) });
}

/**
 * Get the base name of a URI
 * 获取文件名
 */
export function basename(uri: URI): string {
  const path = uri.path;
  const idx = path.lastIndexOf('/');
  return path.substring(idx + 1);
}

/**
 * Join paths
 * 连接路径
 */
export function joinPath(uri: URI, ...paths: string[]): URI {
  if (!uri.path) {
    throw new Error('[UriError]: cannot call joinPath on URI without path');
  }

  let newPath = uri.path;
  for (const path of paths) {
    if (!newPath.endsWith('/')) {
      newPath += '/';
    }
    newPath += path;
  }

  return uri.with({ path: newPath });
}
