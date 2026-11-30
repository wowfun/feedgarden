import { homedir } from 'node:os';
import { dirname, isAbsolute, join, posix, resolve, win32 } from 'node:path';
import { FdgError } from '../contracts/errors.js';

export interface InstancePaths {
  configDir: string;
  configFile: string;
  dataDir: string;
  stateDir: string;
  cacheDir: string;
  workspace?: string;
}
export interface Selection {
  workspace?: string;
  config?: string;
  dataDir?: string;
}
export function userPaths(
  options: {
    platform?: string;
    env?: NodeJS.ProcessEnv;
    home?: string;
  } = {},
): InstancePaths {
  const platform = options.platform ?? process.platform,
    env = options.env ?? process.env,
    home = options.home ?? homedir();
  const path = platform === 'win32' ? win32 : posix;
  // Windows rooted paths (\foo, /foo) depend on the current drive.
  const absolute = (value: string) => platform === 'win32'
    ? /^(?:[a-z]:[\\/]|[\\/]{2}[^\\/]+[\\/][^\\/]+(?:[\\/]|$))/i.test(value) && !/^[\\/]{2}[?.][\\/]/.test(value)
    : posix.isAbsolute(value);
  const xdg = (key: string, fallback: string) => path.join(
    env[key] && absolute(env[key]!) ? env[key]! : path.join(home, fallback), 'feedgarden');
  const configDir = xdg('XDG_CONFIG_HOME', '.config');
  return {
    configDir,
    configFile: path.join(configDir, 'feedgarden.jsonc'),
    dataDir: xdg('XDG_DATA_HOME', '.local/share'),
    stateDir: xdg('XDG_STATE_HOME', '.local/state'),
    cacheDir: xdg('XDG_CACHE_HOME', '.cache'),
  };
}
export function instancePaths(selection: Selection = {}, storage?: { dataDir?: string }): InstancePaths {
  if (selection.workspace && selection.config)
    throw new FdgError('BAD_INPUT', '--workspace and --config are mutually exclusive');
  let paths: InstancePaths;
  if (selection.workspace || selection.config) {
    const configFile = selection.config
      ? resolve(selection.config)
      : join(resolve(selection.workspace!), 'feedgarden.jsonc');
    const standard = selection.config ? userPaths() : undefined;
    if (standard && resolve(standard.configFile) === configFile) paths = standard;
    else {
      const configDir = dirname(configFile),
        root = join(configDir, '.local', 'feedgarden');
      paths = {
        configDir,
        configFile,
        workspace: configDir,
        dataDir: join(root, 'data'),
        stateDir: join(root, 'state'),
        cacheDir: join(root, 'cache'),
      };
    }
  } else paths = userPaths();
  const override = selection.dataDir ?? storage?.dataDir;
  if (override) paths.dataDir = isAbsolute(override) ? resolve(override) : resolve(paths.configDir, override);
  return paths;
}
