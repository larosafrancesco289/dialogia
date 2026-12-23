import { EllipsisHorizontalIcon } from '@heroicons/react/24/outline';

/** The one button at the end of a row, for everything that can be done with it. */
export function MoreButton({
  label,
  open,
  onPress,
}: {
  label: string;
  open: boolean;
  onPress: (button: HTMLElement) => void;
}) {
  return (
    <div className={`chat-item__actions${open ? ' is-open' : ''}`}>
      <button
        type="button"
        className="icon-button icon-button--sm"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          onPress(event.currentTarget);
        }}
        // A quick second press is not the row's double click, which renames.
        onDoubleClick={(event) => event.stopPropagation()}
      >
        <EllipsisHorizontalIcon />
      </button>
    </div>
  );
}
