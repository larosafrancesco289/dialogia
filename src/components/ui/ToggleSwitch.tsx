import { useId } from 'react';

export type ToggleSwitchProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: string;
  description?: string;
  size?: 'sm' | 'md';
};

export function ToggleSwitch({
  checked,
  onChange,
  disabled = false,
  label,
  description,
  size = 'md',
}: ToggleSwitchProps) {
  const id = useId();
  const isSmall = size === 'sm';

  const trackWidth = isSmall ? 36 : 44;
  const trackHeight = isSmall ? 20 : 26;
  const thumbSize = isSmall ? 16 : 22;
  const thumbOffset = 2;
  const thumbTravel = trackWidth - thumbSize - thumbOffset * 2;

  const handleClick = () => {
    if (!disabled) {
      onChange(!checked);
    }
  };

  const toggle = (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-disabled={disabled}
      disabled={disabled}
      onClick={handleClick}
      className="toggle-switch"
      data-checked={checked}
      data-size={size}
      style={{
        width: trackWidth,
        height: trackHeight,
      }}
    >
      <span
        className="toggle-switch-thumb"
        style={{
          width: thumbSize,
          height: thumbSize,
          top: thumbOffset,
          left: thumbOffset,
          transform: checked ? `translateX(${thumbTravel}px)` : undefined,
        }}
      />
    </button>
  );

  if (!label) {
    return toggle;
  }

  return (
    <div className="toggle-switch-wrapper">
      <div className="toggle-switch-content">
        <label htmlFor={id} className="toggle-switch-label">
          {label}
        </label>
        {description && <p className="toggle-switch-description">{description}</p>}
      </div>
      {toggle}
    </div>
  );
}
