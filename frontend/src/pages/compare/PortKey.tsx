import { LegendKey, portLook } from '../../components/charts/common';

/** The line and marker of a port, as in the chart. */
export function PortKey({ slot }: { slot: number }) {
  return <LegendKey item={portLook(slot)} />;
}
