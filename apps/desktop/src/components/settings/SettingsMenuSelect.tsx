/**
 * A menu select for a Settings row.
 *
 * Settings cards clip their overflow (`.settings-panel` draws the frame with
 * `overflow: hidden`), so the option list opens through `AnchoredMenu`. A
 * native `<select>` draws its popup at the OS level instead: it ignores the
 * menu surface tokens, shows the platform highlight, and has no current-value
 * marker. The closed trigger sizes to the current label (capped by its parent)
 * so a short value does not stretch the settings control column. Rows whose
 * list is short still use this control so one Settings window does not mix two
 * popup implementations.
 *
 * Unlike the Appearance pickers this list is not searchable — the longest
 * catalog here is the host command-shell list — so the menu opens on the
 * current option and keyboard users move with arrows alone.
 */
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type ButtonHTMLAttributes,
} from "react";
import { cx } from "../../lib/cx";
import { IconCheck, IconChevronDown } from "../icons";
import { AnchoredMenu } from "./AnchoredMenu";

export type MenuSelectOption = {
  id: string;
  label: string;
  /** Listed but not selectable; the host may report an unavailable shell. */
  disabled?: boolean;
};

export function SettingsMenuSelect({
  value,
  options,
  onChange,
  label,
  disabled = false,
  busy = false,
  fullWidth = false,
  className,
  triggerClassName,
  leading,
  formField = false,
  triggerProps,
}: {
  value: string;
  options: MenuSelectOption[];
  onChange: (id: string) => void;
  /** Accessible name for the trigger and the menu. */
  label: string;
  disabled?: boolean;
  /** Keeps the trigger non-interactive while a write is in flight. */
  busy?: boolean;
  /** Stretch across a form field. Compact settings rows leave this off. */
  fullWidth?: boolean;
  className?: string;
  /** Optional surface-specific styling while retaining the shared menu behavior. */
  triggerClassName?: string;
  /** Optional icon or marker shown before the selected value. */
  leading?: ReactNode;
  /** Form variant: matching-width popup below the field with an inset chevron. */
  formField?: boolean;
  triggerProps?: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange" | "value" | "defaultValue">;
}) {
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState(value);
  const anchor = useRef<HTMLButtonElement | null>(null), returnFocus = useRef(true);
  const optionRefs = useRef(new Map<string, HTMLButtonElement>());

  const current = options.find((option) => option.id === value);
  const selectable = options.filter((option) => !option.disabled);

  const close = () => setOpen(false);
  const search = useRef({ value: "", at: 0 });
  const disabledState = disabled || busy;
  useEffect(() => { if (disabledState) setOpen(false); }, [disabledState]);

  const choose = (option: MenuSelectOption) => {
    close();
    if (disabledState || option.disabled || option.id === value) return;
    onChange(option.id);
  };

  const moveActive = (from: string, delta: number) => {
    if (selectable.length === 0) return;
    const index = selectable.findIndex((option) => option.id === from);
    const next =
      index === -1
        ? delta > 0
          ? 0
          : selectable.length - 1
        : (index + delta + selectable.length) % selectable.length;
    const target = selectable[next];
    if (!target) return;
    setActiveId(target.id);
    optionRefs.current.get(target.id)?.focus();
  };

  /* Arrow keys wrap over the selectable rows for parity with the Appearance
     pickers; Home/End and Enter stay with the focused option button. */
  const onMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault(); moveActive(activeId, event.key === "ArrowDown" ? 1 : -1); return;
    }
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      const target = event.key === "Home" ? selectable[0] : selectable.at(-1);
      if (target) { setActiveId(target.id); optionRefs.current.get(target.id)?.focus(); }
    } else if (event.key === "Tab") {
      event.preventDefault();
      const scope = anchor.current?.closest('[role="dialog"]') ?? document;
      const stops = [...scope.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]')]
        .filter((node) => node.tabIndex >= 0 && node.getClientRects().length && !node.closest('[role="listbox"]'));
      const index = anchor.current ? stops.indexOf(anchor.current) : -1;
      const target = stops[index + (event.shiftKey ? -1 : 1)];
      returnFocus.current = !target; close();
      if (target) window.requestAnimationFrame(() => target.focus());
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && event.key !== " ") {
      const now = Date.now(), prior = now - search.current.at < 700 ? search.current.value : "";
      search.current = { value: prior + event.key.toLocaleLowerCase(), at: now };
      const target = selectable.find((option) => option.label.toLocaleLowerCase().startsWith(search.current.value));
      if (target) { event.preventDefault(); setActiveId(target.id); optionRefs.current.get(target.id)?.focus(); }
    }
  };

  return (
    <div className={cx("settings-menu-select-anchor", fullWidth && "is-full", formField && "form-select-menu-anchor", className)}>
      <AnchoredMenu
        open={open && !disabledState}
        onClose={close}
        menuClassName={cx("settings-menu-select-menu", formField && "form-select-menu")}
        label={label}
        align={formField ? "start" : "end"}
        matchAnchorWidth={formField}
        keepBelow={formField}
        restoreFocus={returnFocus.current}
        onMenuKeyDown={onMenuKeyDown}
        trigger={(ref) => (
          <button
            {...triggerProps}
            ref={(node) => { ref.current = node; anchor.current = node; }}
            type="button"
            className={cx("settings-menu-select-trigger", formField && "form-select-trigger", triggerClassName, triggerProps?.className)}
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-label={label}
            disabled={disabled || busy}
            onKeyDown={(event) => {
              triggerProps?.onKeyDown?.(event);
              if (!event.defaultPrevented && ["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
                event.preventDefault(); returnFocus.current = true; setActiveId(value); setOpen(true);
              }
            }}
            onClick={(event) => {
              triggerProps?.onClick?.(event);
              if (event.defaultPrevented) return;
              returnFocus.current = true; search.current = { value: "", at: 0 };
              setActiveId(value);
              setOpen((current) => !current);
            }}
          >
            {leading ? (
              <span className="settings-menu-select-trigger-leading" aria-hidden="true">
                {leading}
              </span>
            ) : null}
            <span className="settings-menu-select-trigger-label">
              {current?.label ?? value}
            </span>
            <IconChevronDown size={14} aria-hidden />
          </button>
        )}
      >
        <div className="settings-menu-select-results">
          <ul className="settings-menu-select-list">
            {options.map((option) => {
              const isCurrent = option.id === value;
              return (
                <li key={option.id}>
                  <button
                    ref={(node) => {
                      if (node) optionRefs.current.set(option.id, node);
                      else optionRefs.current.delete(option.id);
                    }}
                    type="button"
                    role="option"
                    data-menu-value={option.id}
                    tabIndex={-1}
                    aria-selected={isCurrent}
                    disabled={option.disabled}
                    className={cx(
                      "settings-menu-select-option",
                      isCurrent && "is-current",
                      option.id === activeId && "is-active",
                    )}
                    onMouseEnter={() => setActiveId(option.id)}
                    onFocus={() => setActiveId(option.id)}
                    onClick={() => choose(option)}
                  >
                    <span className="settings-menu-select-option-label">
                      {option.label}
                    </span>
                    {isCurrent ? (
                      <IconCheck
                        size={14}
                        className="settings-menu-select-check"
                        aria-hidden
                      />
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </AnchoredMenu>
    </div>
  );
}
