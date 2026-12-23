import { Icon } from "../icons";

/** Every "Add ..." of the page looks like this one, a relative of "Improve wording". */
export function AddButton({ children, onClick, open }: { children: string; onClick: () => void; /** It opens a list. */ open?: boolean }) {
  return (
    <button
      type="button"
      className="add"
      aria-expanded={open}
      // Keeps the line being typed focused, and with it this button, until the click arrives.
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => {
        // A field still being typed in is saved first. Safari does not focus a button on its own.
        event.currentTarget.focus();
        onClick();
      }}
    >
      <i aria-hidden="true"><Icon name="plus" size={14} /></i>
      {children}
    </button>
  );
}
