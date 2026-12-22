import { useId, useState, type ReactNode } from 'react';
import { Icon } from './Icon';

interface FoldProps {
  label: string;
  /** Rank of the label in the outline of the page. */
  level?: 2 | 3;
  children: ReactNode;
}

/** A row that opens in place. On a phone it holds what stands open on a wider page. */
export function Fold({ label, level = 2, children }: FoldProps) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const Tag = `h${level}` as const;
  return (
    <div className="fold">
      <Tag className="fold-heading">
        <button type="button" className="fold-toggle" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen(!open)}>
          {label}
          <Icon name="chevron-down" size={16} />
        </button>
      </Tag>
      <div id={bodyId} className="fold-body" hidden={!open}>
        {children}
      </div>
    </div>
  );
}
