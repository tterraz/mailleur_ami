import type { Path } from './path.ts';

export interface Diagnostic {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  /** Chemin dans le patron (JSON), vers l'element en cause. */
  path: Path;
  piece?: string;
  /** Numero du rang tricote (1 = premier rang apres le montage), repetitions depliees. */
  row?: number;
  /** Ligne du texte lu (patron ecrit), a partir de 1. */
  line?: number;
  /** Phrase du patron en cause (patron publie), que l'utilisateur peut traduire. */
  phrase?: string;
}

export function formatDiagnostic(d: Diagnostic): string {
  const where = [d.line !== undefined ? `ligne ${d.line}` : undefined, d.piece,
    d.row !== undefined ? `rang ${d.row}` : undefined].filter(Boolean).join(', ');
  return `${d.severity === 'error' ? 'erreur' : 'avertissement'}${where ? ` (${where})` : ''} : ${d.message}`;
}
