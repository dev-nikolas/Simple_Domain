import { FsRoot } from '../../services/fsApi';

export function normalizeRoot(root: FsRoot): { label: string; path: string } {
  if (typeof root === 'string') return { label: root, path: root };
  return { label: root.label || root.name || root.path, path: root.path };
}

export function buildBreadcrumbs(currentPath: string): Array<{ label: string; path: string }> {
  if (!currentPath) return [];
  const isPosix = currentPath.startsWith('/');
  const parts = currentPath.split(/[\\/]+/).filter(Boolean);
  const crumbs: Array<{ label: string; path: string }> = isPosix ? [{ label: '/', path: '/' }] : [];
  parts.forEach((part, idx) => {
    const joined = isPosix ? `/${parts.slice(0, idx + 1).join('/')}` : parts.slice(0, idx + 1).join('/');
    crumbs.push({ label: part, path: joined });
  });
  return crumbs;
}
