// Patrons d'exemple embarques dans la page (ceux des tests).

import { writePattern } from '../model/index.ts';
import type { Pattern } from '../model/index.ts';
import bonnet from '../../tests/patrons/justes/bonnet.json' with { type: 'json' };
import chale from '../../tests/patrons/justes/chale_triangle.json' with { type: 'json' };
import chaussette from '../../tests/patrons/justes/chaussette_talon_rapporte.json' with { type: 'json' };
import cotes from '../../tests/patrons/justes/cotes_2_2.json' with { type: 'json' };
import empiecement from '../../tests/patrons/justes/empiecement_allemand.json' with { type: 'json' };
import gilet from '../../tests/patrons/justes/gilet_steek.json' with { type: 'json' };
import jacquard from '../../tests/patrons/justes/jacquard_mosaique.json' with { type: 'json' };
import plumes from '../../tests/patrons/justes/plumes_eventail.json' with { type: 'json' };
import talon from '../../tests/patrons/justes/tournant_talon.json' with { type: 'json' };
import torsade from '../../tests/patrons/justes/torsade.json' with { type: 'json' };

export interface Example {
  title: string;
  /** Patron au format natif, comme un fichier ouvert. */
  source: string;
}

export const EXAMPLES: Example[] = [plumes, torsade, bonnet, chale, cotes, jacquard, empiecement, talon, chaussette, gilet]
  .map((p) => ({ title: p.title, source: writePattern(p as unknown as Pattern) }));
