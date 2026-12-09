import React from 'react';

export interface TagProps {
  children: React.ReactNode;
  selected?: boolean;
  onToggle?: (selected: boolean) => void;
  disabled?: boolean;
}

export const Tag: React.FC<TagProps> = ({ children, selected = false, onToggle, disabled }) => {
  if (onToggle) {
    return (
      <button
        type="button"
        className={`bsh-tag bsh-tag--toggle label-sm ${selected ? 'is-selected' : ''}`}
        aria-pressed={selected}
        disabled={disabled}
        onClick={() => onToggle(!selected)}
      >
        {children}
      </button>
    );
  }
  return <span className="bsh-tag label-sm">{children}</span>;
};
