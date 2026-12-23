/**
 * Simple Domain — helpers de ToolExecutionCard (extraídos sin cambio de comportamiento)
 */
export interface ToolExecutionProps {
  toolName: string;
  args?: Record<string, any>;
  result?: any;
  status?: 'preparing' | 'running' | 'completed' | 'done' | 'error' | 'approval_required';
  durationMs?: number;
  truncated?: boolean;
  approvalId?: string;
  onApprove?: (approvalId: string, approved: boolean) => void;
}
export function formatInputCommand(toolName: string, args?: Record<string, any>): { lang: string; cmd: string } {
  if (!args || typeof args !== 'object') return { lang: 'cmd', cmd: toolName };
  if (typeof args.command === 'string') return { lang: 'bash', cmd: args.command };
  if (toolName === 'ping' && args.host) return { lang: 'cmd', cmd: `ping ${args.count ? `-n ${args.count} ` : ''}${args.host}` };
  if (toolName === 'port_scan' && args.host) return { lang: 'tcp', cmd: `port_scan ${args.host}${args.ports ? ` --ports ${args.ports}` : ''}` };
  if (toolName === 'ssh' && args.host) return { lang: 'ssh', cmd: `ssh${args.port ? ` -p ${args.port}` : ''} ${args.user || 'user'}@${args.host} "${args.command || ''}"` };
  if (toolName === 'ls') return { lang: 'fs', cmd: `ls ${args.path || '.'}` };
  if (toolName === 'read_file' && args.path) return { lang: 'fs', cmd: `read_file ${args.path}` };
  if (toolName === 'find_path') return { lang: 'fs', cmd: `find_path "${args.name || args.query || ''}"` };
  if (toolName === 'run_code') return { lang: String(args.language || 'code'), cmd: String(args.code || '') };
  if (toolName === 'edit_file') return { lang: 'diff', cmd: `edit_file ${args.path || ''}` };
  if (toolName === 'write_file') return { lang: 'fs', cmd: `write_file ${args.path || ''}` };
  if (toolName === 'create_folder') return { lang: 'fs', cmd: `mkdir ${args.path || args.name || ''}` };
  if (toolName === 'doc_search') return { lang: 'docs', cmd: `doc_search "${args.query || ''}" en ${args.path || ''}` };
  if (toolName === 'doc_read_section') return { lang: 'doc', cmd: `doc_read_section ${args.path || ''} [${args.start_line ?? 1}-${args.end_line ?? ''}]` };
  if (toolName === 'doc_stats') return { lang: 'doc', cmd: `doc_stats ${args.path || ''}` };
  if (toolName === 'relic_web_search') return { lang: 'web', cmd: String(args.query || '') };
  return { lang: 'json', cmd: JSON.stringify(args, null, 2) };
}

export function getNaturalTitle(toolName: string, status: string, args?: Record<string, any>, isSimple = false): string {
  const isRun = status === 'running' || status === 'preparing';
  if (toolName === 'relic_web_search') {
    const q = args?.query ? String(args.query) : '';
    return isRun ? `Buscando en la web${q ? ` ${q}` : ''}…` : `Buscó en la web${q ? ` · ${q}` : ''}`;
  }
  if (toolName === 'doc_search' || toolName === 'doc_read_section' || toolName === 'doc_stats') {
    return isRun ? 'Consultando documentos…' : 'Consultó documentos';
  }
  if (toolName === 'port_scan') return isRun ? `Revisando puertos de ${args?.host || 'equipo'}…` : `Revisó puertos de ${args?.host || 'equipo'}`;
  if (toolName === 'write_file') return isRun ? `Guardando archivo…` : `Guardó un archivo`;
  if (toolName === 'create_folder') {
    const p = String(args?.path || args?.name || 'carpeta');
    return isRun ? (isSimple ? 'Creando carpeta…' : `Creando carpeta ${p}…`) : (isSimple ? 'Creó una carpeta' : `Creó carpeta ${p}`);
  }
  if (status === 'approval_required') return isSimple ? 'Requiere tu aprobación' : `Requiere aprobación · ${toolName}`;
  if (status === 'error') return isSimple ? 'No se pudo completar la acción' : `Falló ${toolName}`;
  return isRun ? (isSimple ? 'Ejecutando acción…' : `Ejecutando ${toolName}…`) : (isSimple ? 'Acción completada' : 'Ejecutó un comando');
}

export function getStatusBadge(status: NonNullable<ToolExecutionProps['status']>) {
  if (status === 'preparing' || status === 'running') {
    return { label: 'Ejecutando...', badgeClass: 'border-relic-border bg-relic-surface-2 text-relic-text', dotClass: 'bg-relic-muted animate-pulse' };
  }
  if (status === 'error') {
    return { label: 'Error', badgeClass: 'border-relic-danger/40 bg-relic-danger-subtle text-relic-danger', dotClass: 'bg-relic-danger' };
  }
  if (status === 'approval_required') {
    return { label: 'Aprobación', badgeClass: 'border-transparent bg-relic-warn-subtle text-relic-warn', dotClass: 'bg-relic-warn animate-pulse' };
  }
  return { label: 'Completado', badgeClass: 'border-transparent bg-relic-ok-subtle text-relic-ok', dotClass: 'bg-relic-ok' };
}

export function parseWebResults(outputStr: string): Array<{ title: string; domain: string; url: string }> {
  const items: Array<{ title: string; domain: string; url: string }> = [];
  const blocks = outputStr.split(/###\s+\d+\.\s+/);
  for (let i = 1; i < blocks.length; i++) {
    const lines = blocks[i].split('\n').map((l) => l.trim());
    const title = lines[0] || '';
    const urlLine = lines.find((l) => l.startsWith('- **URL:**')) || '';
    const url = urlLine.replace('- **URL:**', '').trim();
    let domain = url;
    try {
      domain = new URL(url.startsWith('http') ? url : `https://${url}`).hostname;
    } catch {
      domain = url.split('/')[0] || '';
    }
    if (title) items.push({ title, domain, url });
  }
  return items;
}

export function navigateToGlobalConfig() {
  const target = window.location.pathname.startsWith('/user')
    ? '/user/models?configure=global'
    : '/admin/models?configure=global';
  window.history.pushState({}, '', target);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

