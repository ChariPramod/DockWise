/** Plain words for the reasons the API gives when it has no figure. */
import { sentence } from './display';
import { METHOD_SECTIONS } from './site';

const SUBJECT = { forecast: 'The forecast', estimate: 'The estimate' } as const;

/**
 * Why there is no output for a port. The API's own words are kept when they are not on this
 * list, so that a new reason is never lost.
 */
export function plainReason(reason: string | null | undefined, of: keyof typeof SUBJECT = 'forecast'): string {
  if (reason?.startsWith('the models cover the ports that were busy enough')) {
    return `${SUBJECT[of]} covers only ports with enough waiting ships in the year it was built on. This port had too few.`;
  }
  return sentence(reason);
}

/** What the note of a missing "Against normal" says, where there is no room for the reason. */
export const NO_NORMAL = {
  title: 'No figure',
  text: 'The normal level of this port is under 0.5 ships. That is too low for a percentage to mean much.',
  to: `/methods#${METHOD_SECTIONS.waiting}`,
} as const;
